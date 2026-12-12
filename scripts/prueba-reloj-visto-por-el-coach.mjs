/* La fila «Apple Watch» de la ficha del coach (12 dic 2026): `node scripts/prueba-reloj-visto-por-el-coach.mjs`.
   Nunca dice «No conectado» de quien sí entrena con su reloj, ni dice nada si no se pudo leer. */
import assert from 'node:assert/strict';
import { SIN_LEER, filaDelReloj, leeRelojDelAtleta } from '../src/lib/relojVistoPorElCoach.js';

let n = 0;
const prueba = async (nombre, f) => { await f(); n += 1; console.log(`  ✓ ${nombre}`); };
// Una base falsa: cada tabla contesta lo suyo, un error de la base (`error`) o se cae la red (`red`).
const base = (tablas) => ({
  from: (t) => {
    const r = tablas[t] ?? { data: null, count: 0 };
    const q = new Proxy({}, { get: (_, k) => (k === 'then' ? (si, no) => (r.red ? Promise.reject(new TypeError('Load failed')) : Promise.resolve({ error: null, ...r })).then(si, no) : () => q) });
    return q;
  },
});
const ahora = new Date(2026, 11, 12, 12);
const FILA = { data: { conectado_en: '2026-11-18T12:00:00Z', reloj: { emparejado: true } } };
const dia9 = new Date(2026, 11, 9, 20, 25).toISOString();
const DEL_RELOJ = { data: [{ inicio: dia9, pulso_de: 'apple_watch' }] };
const NADA = { data: [] };
const dice = async (tablas, o = { puedePedir: true }) => filaDelReloj(await leeRelojDelAtleta(base(tablas), 'a', 'c'), { ahora, ...o });

await prueba('con fila de conexión y entrenos: conectado, con su último entreno', async () => {
  assert.deepEqual(await dice({ dispositivos_conectados: FILA, actividades: DEL_RELOJ }), { texto: 'Apple Watch', detalle: 'Conectado · último entreno el 9 de dic', pide: false });
});
await prueba('con fila y sin entrenos: esperando el primero; solo con Salud (sin reloj visto), «Apple Salud»', async () => {
  assert.deepEqual(await dice({ dispositivos_conectados: { data: { conectado_en: dia9, reloj: null } }, actividades: NADA }), { texto: 'Apple Salud', detalle: 'Conectado · esperando su primer entreno', pide: false });
});
await prueba('SIN fila y con entrenos del reloj (Mariane): conectado, y no se le puede pedir', async () => {
  const r = await dice({ dispositivos_conectados: { data: null }, actividades: DEL_RELOJ });
  assert.deepEqual(r, { texto: 'Apple Watch', detalle: 'Conectado · último entreno el 9 de dic', pide: false });
  assert.equal((await dice({ actividades: DEL_RELOJ, mensajes: { count: 1 } })).detalle, r.detalle, 'aunque ya se le haya pedido hoy');
});
await prueba('sin fila y sin entrenos: «No conectado», y tocarla lo pide (una vez al día)', async () => {
  const sin = { dispositivos_conectados: { data: null }, actividades: NADA };
  assert.deepEqual(await dice(sin), { texto: 'Apple Watch', detalle: 'No conectado · tócalo para pedirle que lo conecte', pide: true });
  assert.deepEqual(await dice({ ...sin, mensajes: { count: 1 } }), { texto: 'Apple Watch', detalle: 'No conectado · Ya se lo pediste hoy', pide: false });
  assert.deepEqual(await dice(sin, { puedePedir: false }), { texto: 'Apple Watch', detalle: 'No conectado', pide: false });
});
await prueba('error de red o de la base: no dice nada', async () => {
  for (const falla of [{ red: true }, { error: { message: 'permiso' } }]) {
    assert.equal(await dice({ dispositivos_conectados: falla, actividades: falla }), null);
    assert.equal(await dice({ dispositivos_conectados: falla, actividades: NADA }), null, 'sin la fila no se sabe si está conectado');
    assert.equal(await dice({ dispositivos_conectados: { data: null }, actividades: falla }), null, 'sin los entrenos tampoco');
  }
  assert.equal(filaDelReloj(SIN_LEER, { puedePedir: true }), null, 'mientras lee, nada');
});
await prueba('si falla una y la otra alcanza para saberlo, se dice lo que se sabe', async () => {
  assert.equal((await dice({ dispositivos_conectados: { red: true }, actividades: DEL_RELOJ })).detalle, 'Conectado · último entreno el 9 de dic');
  assert.equal((await dice({ dispositivos_conectados: FILA, actividades: { red: true } })).detalle, 'Conectado', 'sin inventar que espera su primer entreno');
});
console.log(`\nprueba-reloj-visto-por-el-coach: ${n} pruebas, todo bien.`);
