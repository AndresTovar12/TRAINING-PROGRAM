/* Pruebas de la TRAZA DEL GPS QUE SUBE SOLA (8 dic 2026, `src/lib/trazaGpsApi.js`): `node scripts/prueba-traza-sube.mjs`.
   Sin red: un Supabase falso (sesión + storage) y la cola de verdad (`creaCola`) con un almacén y un reloj falsos. Con una traza sintética
   (`scripts/trazas-sinteticas.mjs`). Las reglas del servidor (quién sube, quién lee, el borrado de 90 días) se probaron en la base: ver la migración
   `trazas_del_gps` y `supabase/functions/limpia-trazas`. */
import assert from 'node:assert/strict';
import { creaCola } from '../src/lib/colaDeSubida.js';
import { TodaviaNo } from '../src/lib/senal.js';
import { cosaDeTraza, desempacaTraza, empacaTraza, guardaTraza, rutaDeTraza, subeTraza, TIPO_TRAZA_GPS } from '../src/lib/trazaGpsApi.js';
import { telefonoFirme } from './trazas-sinteticas.mjs';

const vuelta = () => new Promise((r) => { setImmediate(r); });
const USUARIO = '4f24dbdf-9fa3-4923-89b5-e39bdf1d245b';
const { nombre: _n, ...traza } = telefonoFirme({ segundos: 601 }); // 10 min corriendo: 600 puntos y 600 avisos de rebote

// 1. Empacar: gzip + base64, y de regreso igual. Pesa mucho menos.
const gz = empacaTraza(traza);
assert.deepEqual(desempacaTraza(gz), traza, 'la traza regresa igual');
const crudo = JSON.stringify(traza).length;
assert.ok(gz.length < crudo / 3, `comprimida ${gz.length} B de ${crudo} B`);
console.log(`  empacar: 10 min de carrera, ${Math.round(crudo / 1024)} KB → ${Math.round(gz.length / 1024)} KB en la cola (gzip + base64)`);

/** Supabase falso: la sesión de `quien` y un bucket que guarda por ruta. `falla`: lo que contesta el próximo upload ('sin-senal' | 'rechazo' | null). */
function clienteFalso(quien = USUARIO) {
  const c = {
    archivos: new Map(), falla: null, quien,
    auth: { getSession: async () => ({ data: { session: c.quien ? { user: { id: c.quien } } : null } }) },
    storage: {
      from: (bucket) => ({
        upload: async (ruta, bytes, opciones) => {
          await vuelta();
          const falla = c.falla; c.falla = null;
          if (falla === 'sin-senal') throw Object.assign(new TypeError('Load failed'), { status: 0 });
          if (falla === 'rechazo') return { error: Object.assign(new Error('new row violates row-level security policy'), { statusCode: '403', status: 403 }) };
          if (c.archivos.has(`${bucket}/${ruta}`)) return { error: Object.assign(new Error('The resource already exists'), { statusCode: '409', status: 409 }) };
          assert.equal(opciones.contentType, 'application/gzip');
          assert.equal(opciones.upsert, false);
          c.archivos.set(`${bucket}/${ruta}`, bytes);
          return { error: null };
        },
      }),
    },
  };
  return c;
}

// 2. Subir: a «trazas/<cuenta>/<entreno>.json.gz», gzip de verdad; dos veces = una (409 cuenta como subida).
{
  const cliente = clienteFalso();
  const cosa = cosaDeTraza({ usuario: USUARIO, entrenoId: 'e-1', traza });
  assert.equal(cosa.id, 'traza:e-1');
  assert.equal(cosa.tipo, TIPO_TRAZA_GPS);
  assert.deepEqual(await subeTraza(cosa, { cliente }), { subida: true });
  const ruta = `trazas/${rutaDeTraza(USUARIO, 'e-1')}`;
  assert.equal(ruta, `trazas/${USUARIO}/e-1.json.gz`);
  const bytes = cliente.archivos.get(ruta);
  assert.ok(bytes[0] === 0x1f && bytes[1] === 0x8b, 'es un gzip');
  assert.deepEqual(await subeTraza(cosa, { cliente }), { subida: true }, 'ya estaba: cuenta como subida');
  assert.equal(cliente.archivos.size, 1);
  // Sin señal: lanza (la cola reintenta). Rechazo: no lanza, se tira. Sesión de otra cuenta: espera (TodaviaNo).
  cliente.falla = 'sin-senal';
  await assert.rejects(subeTraza(cosaDeTraza({ usuario: USUARIO, entrenoId: 'e-2', traza }), { cliente }));
  cliente.falla = 'rechazo';
  const avisos = console.warn; console.warn = () => {};
  assert.deepEqual(await subeTraza(cosaDeTraza({ usuario: USUARIO, entrenoId: 'e-3', traza }), { cliente }), { subida: false });
  console.warn = avisos;
  await assert.rejects(subeTraza(cosaDeTraza({ usuario: USUARIO, entrenoId: 'e-4', traza }), { cliente: clienteFalso('otra-cuenta') }), (e) => e instanceof TodaviaNo);
}

// 3. Con la COLA de verdad: entreno y traza en orden; sin señal se quedan en el teléfono y suben al volver; un rechazo de la traza no la deja «rechazada»
//    ni detiene al entreno de atrás. Al subir, la cola la quita.
{
  const almacen = { datos: new Map(), lee: async (k) => (almacen.datos.has(k) ? JSON.parse(almacen.datos.get(k)) : null), guarda: async (k, v) => { almacen.datos.set(k, JSON.stringify(v)); return true; } };
  const reloj = { vivas: [], pon: (f, ms) => { reloj.vivas.push({ f, ms }); return reloj.vivas.length; }, quita: () => {} };
  const cliente = clienteFalso();
  const entrenos = [];
  let senal = true;
  const cola = creaCola({ almacen, sesion: async () => ({ usuario: USUARIO }), temporizador: reloj });
  cola.registraTipo('entreno-libre', { sube: async (c) => { await vuelta(); if (!senal) throw Object.assign(new TypeError('Load failed'), { status: 0 }); entrenos.push(c.id); return { id: c.id }; } });
  cola.registraTipo(TIPO_TRAZA_GPS, { sube: (c) => { if (!senal) cliente.falla = 'sin-senal'; return subeTraza(c, { cliente }); } });
  await cola.usa(USUARIO);
  senal = false;
  let borrada = 0;
  await cola.agrega({ id: 'e-10', tipo: 'entreno-libre', usuario: USUARIO, datos: {} });
  assert.equal(await guardaTraza({ usuario: USUARIO, entrenoId: 'e-10', traza, enLaCola: (c) => cola.agrega(c), cliente, borra: () => { borrada += 1; } }), true);
  assert.equal(borrada, 1, 'al quedar en la cola, la copia del teléfono se borra');
  for (let i = 0; i < 5; i += 1) await vuelta();
  const guardadas = JSON.parse([...almacen.datos.values()][0]).cosas.map((c) => c.id);
  assert.deepEqual(guardadas, ['e-10', 'traza:e-10'], `sin señal se quedan en el teléfono, en orden: ${guardadas}`);
  senal = true;
  await cola.vacia();
  for (let i = 0; i < 10; i += 1) await vuelta();
  assert.deepEqual(entrenos, ['e-10']);
  assert.ok(cliente.archivos.has(`trazas/${USUARIO}/e-10.json.gz`), 'la traza subió al volver la señal');
  assert.equal(JSON.parse([...almacen.datos.values()][0]).cosas.length, 0, 'y la cola la quitó del teléfono');
  // Una traza que el servidor rechaza: se tira sin quedar «rechazada», y el entreno de atrás sube.
  const avisos = console.warn; console.warn = () => {};
  await cola.agrega(cosaDeTraza({ usuario: USUARIO, entrenoId: 'e-11', traza }));
  await cola.agrega({ id: 'e-12', tipo: 'entreno-libre', usuario: USUARIO, datos: {} });
  cliente.falla = 'rechazo';
  await cola.vacia();
  for (let i = 0; i < 10; i += 1) await vuelta();
  console.warn = avisos;
  assert.deepEqual(entrenos, ['e-10', 'e-12'], 'el entreno de atrás subió');
  assert.equal(JSON.parse([...almacen.datos.values()][0]).cosas.length, 0, 'la traza rechazada no se queda «rechazada»');
  cola.detiene?.();
}

// 4. Sin cola (la web): sube directo y nunca lanza, aunque falle.
{
  const cliente = clienteFalso();
  cliente.falla = 'sin-senal';
  assert.equal(await guardaTraza({ usuario: USUARIO, entrenoId: 'e-20', traza, enLaCola: null, cliente }), true);
  assert.equal(await guardaTraza({ usuario: USUARIO, entrenoId: 'e-21', traza: { filas: [] }, enLaCola: null, cliente }), false, 'sin puntos no hay traza');
  for (let i = 0; i < 5; i += 1) await vuelta();
}

console.log('prueba-traza-sube: todo bien');
