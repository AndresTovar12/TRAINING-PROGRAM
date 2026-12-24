/* CON «TELÉFONO Y RELOJ» EL ENTRENO NUNCA SE TRABA (24 dic 2026): `node scripts/prueba-telefono-y-reloj.mjs`.
   La parte sin pantalla de los dos aparatos coordinados: pausar en uno y seguir en el otro, los dos tocando casi a la vez, y el mismo entreno terminado en los dos.
   Lo del reloj (Swift) está en `prueba-reloj-sigue-solo.mjs`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { entrenoEnPausa, leeAvance, marcaListo, pasosDeLaSesion, pausaEntreno, reanudaEntreno, siguesEnElPaso, terminaEntreno, vistaDelEntreno } from '../src/lib/entreno.js';
import { aplicaLoDelReloj, leeToqueDelReloj } from '../src/lib/relojGuiado.js';
import { aplicaSesionDelReloj, enCursoDelReloj, leeResultado } from '../src/lib/relojSinTelefono.js';
import { pantallaDelTramo } from '../src/lib/caraDelPaso.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const s = (x) => 1_797_000_000_000 + x * 1000;
const gym = pasosDeLaSesion({ day: 'Lun', name: 'Fuerza', cat: 'gym', exercises: [
  { name: 'Back Squat', sets: '3', reps: '8', intensity: '80 kg', descanso: '90 seg', descansoSet: '2 min' },
  { name: 'Press militar', sets: '2', reps: '10', intensity: '30 kg', descanso: '60 seg' },
  { name: 'Dominadas', sets: '2', reps: '6', descanso: '60 seg' },
] });
const actual = (r, t) => vistaDelEntreno(gym, r.entreno, t);
const toque = (accion, clave, t, mas = {}) => leeToqueDelReloj({ id: `${accion}-${clave}-${t}`, accion, clave, t: s(t), ...mas });
const aplica = (r, toques, t) => aplicaLoDelReloj(gym, r, toques, s(t));

console.log('1. Una serie en el teléfono y otra en el reloj');
const trasUna = { entreno: marcaListo(gym, { v: 1, inicio: s(0) }, s(60)) };
prueba('la serie 1 en el teléfono y la 2 en el reloj: quedan las dos, una vez cada una', () => {
  const { registro } = aplica(trasUna, [toque('listo', 'd.0.1.0', 100), toque('listo', '0.2.0', 140)], 145);
  const { hechos } = leeAvance(registro.entreno);
  assert.deepEqual([hechos['0.1.0'].t, hechos['0.2.0'].t], [s(60), s(140)]);
  assert.equal(actual(registro, s(145)).actual.clave, 'd.0.2.0');
});
prueba('los dos tocan casi a la vez: cuenta una sola vez y no se salta la que sigue', () => {
  const enSerie2 = aplica(trasUna, [toque('listo', 'd.0.1.0', 100)], 101).registro;
  const reloj = aplica(enSerie2, [toque('listo', '0.2.0', 140)], 140).registro;
  // El dedo del teléfono ya iba: se veía la serie 2, y el avance ya va en su descanso.
  assert.equal(siguesEnElPaso(gym, reloj.entreno, '0.2.0'), false);
  assert.equal(siguesEnElPaso(gym, reloj.entreno, 'd.0.2.0'), true);
  // Y al revés: el del reloj llega cuando el teléfono ya la marcó.
  const telefono = { entreno: marcaListo(gym, enSerie2.entreno, s(140)) };
  const { registro, aplicadas } = aplica(telefono, [toque('listo', '0.2.0', 140.3)], 141);
  assert.equal(aplicadas, 0);
  assert.deepEqual(registro.entreno, telefono.entreno);
});

console.log('2. Pausar en uno y seguir en el otro');
prueba('pausa en el teléfono, «Seguir» en el reloj: el descanso queda con lo que le faltaba', () => {
  const pausado = { entreno: pausaEntreno(gym, trasUna.entreno, s(80)) };
  assert.equal(entrenoEnPausa(pausado.entreno), true);
  const { registro } = aplica(pausado, [toque('seguir', 'd.0.1.0', 380)], 381);
  assert.equal(entrenoEnPausa(registro.entreno), false);
  const v = actual(registro, s(380));
  assert.equal(v.actual.clave, 'd.0.1.0');
  assert.equal(Math.round(v.descanso.restan), 70);
  assert.equal(leeAvance(registro.entreno).msEnPausa, 300_000);
});
prueba('pausa en el reloj en medio de una serie de reps, «Reanudar» en el teléfono', () => {
  const enSerie2 = aplica(trasUna, [toque('listo', 'd.0.1.0', 100)], 101).registro;
  const pausado = aplica(enSerie2, [toque('pausa', '0.2.0', 120)], 121).registro;
  assert.equal(entrenoEnPausa(pausado.entreno), true);
  assert.equal(actual(pausado, s(500)).transcurrido, 120_000);
  const sigue = reanudaEntreno(gym, pausado.entreno, s(420));
  assert.equal(entrenoEnPausa(sigue), false);
  assert.equal(leeAvance(sigue).msEnPausa, 300_000);
});
prueba('manda lo último que se tocó: una pausa vieja del reloj no vuelve a pausar lo que ya se siguió aquí', () => {
  const pausado = pausaEntreno(gym, trasUna.entreno, s(80));
  const siguio = { entreno: reanudaEntreno(gym, pausado, s(90)) };
  const { registro, aplicadas } = aplica(siguio, [toque('pausa', 'd.0.1.0', 85)], 95);
  assert.equal(aplicadas, 0);
  assert.equal(entrenoEnPausa(registro.entreno), false);
});
prueba('el mismo toque dos veces (el aviso y el del disco) cuenta una', () => {
  const p = toque('pausa', 'd.0.1.0', 80);
  const una = aplica(trasUna, [p], 85).registro;
  const dos = aplica(una, [p], 90);
  assert.equal(dos.aplicadas, 0);
  assert.deepEqual(dos.registro.entreno, una.entreno);
});
prueba('en pausa y lejos: en el reloj se sigue, se marcan dos series y al volver el teléfono está al día', () => {
  const pausado = { entreno: pausaEntreno(gym, trasUna.entreno, s(80)) };
  const { registro } = aplica(pausado, [
    toque('seguir', 'd.0.1.0', 380), toque('listo', '0.2.0', 480, { reps: '6' }), toque('listo', 'd.0.2.0', 500), toque('listo', '0.3.0', 540),
  ], 545);
  const av = leeAvance(registro.entreno);
  assert.equal(av.enPausaDesde, null);
  assert.deepEqual(['0.1.0', '0.2.0', '0.3.0'].map((c) => av.hechos[c]?.t), [s(60), s(480), s(540)]);
  assert.equal(actual(registro, s(545)).actual.clave, 'd.0.3.0');
});

console.log('3. El mismo entreno terminado en los dos');
const UUID = 'A1B2C3D4-0000-4000-8000-000000000001';
const delReloj = (hechos, { inicio, fin, mas = {} }) => leeResultado({
  v: 1, id: UUID, modo: 'sesion', deporte: 'fuerza', inicio, fin, duracion: (fin - inicio) / 1000, pulso: [],
  sesion: { almacen: 'wr:sessions', llave: 'f1-w1-d1', nombre: 'Fuerza', otraVez: false, delGuiado: true, entreno: { v: 1, inicio, fin, hechos, saltados: {}, extra: {} }, pasos: [], formatos: {}, ...mas },
});
prueba('lejos, se terminó en el teléfono y después en el reloj: queda UN entreno con las series de los dos', () => {
  const enElTelefono = { completed: true, completedAt: new Date(s(600)).toISOString(), entreno: { ...terminaEntreno(marcaListo(gym, trasUna.entreno, s(150)), s(600)) } };
  const r = delReloj({ '0.2.0': { t: s(300), n: 'Back Squat' } }, { inicio: s(0), fin: s(900) });
  const reg = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w1-d1': enElTelefono } }, r)['wr:sessions']['f1-w1-d1'];
  assert.equal(reg.anteriores, undefined);
  assert.equal(reg.completed, true);
  assert.ok(reg.entreno.hechos['0.1.0'] && reg.entreno.hechos['0.2.0']);
  assert.equal(reg.entreno.fin, s(900));
});
prueba('otro entreno del reloj, empezado después de terminar el del teléfono: ese sí es aparte', () => {
  const enElTelefono = { completed: true, completedAt: new Date(s(600)).toISOString(), entreno: terminaEntreno(trasUna.entreno, s(600)) };
  const r = delReloj({ '0.1.0': { t: s(5000), n: 'Back Squat' } }, { inicio: s(4900), fin: s(5200) });
  const reg = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w1-d1': enElTelefono } }, r)['wr:sessions']['f1-w1-d1'];
  assert.equal(reg.anteriores?.length, 1);
});
prueba('el reloj que acompaña no bloquea el entreno del teléfono; el que empezó solo en el reloj, como antes', () => {
  const base = { id: 'wr:sessions|f1-w1-d1', titulo: 'Fuerza', modo: 'sesion', sesion: 'wr:sessions|f1-w1-d1', desde: s(0) };
  assert.equal(enCursoDelReloj({ enCurso: { ...base, acompana: true } }, s(100)), null);
  assert.ok(enCursoDelReloj({ enCurso: base }, s(100)));
});

console.log('4. Un tramo de 200 m o más');
prueba('si el reloj deja de responder y el teléfono no puede medir, el tramo sigue en su pantalla, con «Llegué»', () => {
  const paso = { tipo: 'ejercicio', termina: { por: 'distancia', min: 400 }, deporteDeLaParte: 'carrera' };
  assert.equal(pantallaDelTramo({ paso, aparato: 'ambos' }), 'interactiva');
  assert.equal(pantallaDelTramo({ paso, aparato: 'ambos', relojApagado: true, gpsDelTelefono: true }), 'negra');
  assert.equal(pantallaDelTramo({ paso, aparato: 'ambos', relojApagado: true, gpsDelTelefono: false }), 'interactiva');
  assert.equal(pantallaDelTramo({ paso, aparato: 'telefono', gpsDelTelefono: false }), null);
});
prueba('en Automático, si nadie manda metros, «Llegué» sale en la pantalla desde el inicio (no solo en el reloj)', () => {
  const codigo = readFileSync(new URL('../src/features/training/PasoConGps.jsx', import.meta.url), 'utf8');
  assert.match(codigo, /const nadieMide = interactiva && metrosDelReloj === null && distancia < 10;/);
  assert.match(codigo, /botonesDelTramo\(\{ fase, fin, atorado: atorado \|\| nadieMide,/);
});
prueba('una pantalla que se cerró deja de oír al reloj en ese instante: un toque cuenta una sola vez', () => {
  const codigo = readFileSync(new URL('../src/lib/relojApple.js', import.meta.url), 'utf8');
  const escucha = codigo.slice(codigo.indexOf('export function escuchaReloj('), codigo.indexOf('export async function estadoDelReloj('));
  assert.match(escucha, /if \(oye\) hace\(e\)/);
  assert.match(escucha, /if \(oye\) manejadores\.push\(h\); else h\?\.remove\?\.\(\)/);
  assert.match(escucha, /return \(\) => \{ oye = false;/);
});
prueba('la hoja de pausa se quita al seguir desde el reloj: pausar nunca la abre por su cuenta', () => {
  for (const [archivo, prohibido] of [['PasoConGps.jsx', /alternaPausa\(\); (if \(conHoja\) )?setHojaPausa\(true\)/], ['PasoPorTiempo.jsx', /onPausa\(\); setHoja\(true\)/]]) {
    const codigo = readFileSync(new URL(`../src/features/training/${archivo}`, import.meta.url), 'utf8');
    assert.doesNotMatch(codigo, prohibido, archivo);
  }
});
console.log(`\nprueba-telefono-y-reloj: ${n} casos, todo bien.`);
