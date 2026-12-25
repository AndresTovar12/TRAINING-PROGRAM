/* LOS AVISOS DEL RELOJ EN EL ENTRENO (24 dic 2026, puntos 5, 6 y 7): `node scripts/prueba-avisos-del-reloj.mjs`. Falla si alguien escribe una marca fija en un aviso. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ESPERA_AL_EMPEZAR_MS, ESPERA_A_MITAD_MS, SENAL_AL_EMPEZAR, avisosDelReloj, cuentaDesde, llegoSenal, noAbrio, revisaSenal,
} from '../src/lib/avisosDelReloj.js';
import { nombreDelDispositivo } from '../src/lib/nombreDelDispositivo.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const de = (r) => readFileSync(new URL(`../src/${r}`, import.meta.url), 'utf8');
const MARCA = /apple|watch|garmin|polar|coros|suunto|fitbit|samsung|galaxy|huawei|amazfit|xiaomi|whoop|\btu reloj\b/i;

console.log('Los textos');
prueba('los textos, tal como se pidieron', () => {
  assert.equal(nombreDelDispositivo(), 'Apple Watch');
  assert.deepEqual(avisosDelReloj(), {
    noResponde: 'Apple Watch no responde. Tu entreno continúa en el teléfono.',
    conectado: 'Apple Watch conectado. Tu entreno se registra en ambos dispositivos.',
    perdido: 'Se perdió la conexión con Apple Watch. Tu entreno continúa en el teléfono.',
    sinConexion: 'Apple Watch sin conexión',
  });
});

/** Las marcas fijas que hay en los avisos: en los textos ya armados con otro nombre, y en cada `avisa(…)` de las pantallas del entreno. */
export function marcasFijas(avisos, pantallas) {
  const malas = Object.entries(avisos).filter(([, t]) => MARCA.test(t) || !t.includes('DISPOSITIVO')).map(([k, t]) => `${k}: ${t}`);
  for (const [archivo, codigo] of Object.entries(pantallas)) {
    for (const m of codigo.matchAll(/\bavisa\(\s*(?:'([^'\n]*)'|`([^`\n]*)`)/g)) {
      const texto = (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, '');
      if (MARCA.test(texto)) malas.push(`${archivo}: ${texto}`);
    }
  }
  return malas;
}
const PANTALLAS = ['features/training/EntrenoDelDia.jsx', 'features/training/RelojDelBloque.jsx', 'features/training/PasoConGps.jsx', 'features/training/CapsulaDelEntreno.jsx', 'features/reloj/RelojSinTelefono.jsx'];
const codigo = Object.fromEntries(PANTALLAS.map((p) => [p, de(p)]));
prueba('ningún aviso trae una marca escrita', () => assert.deepEqual(marcasFijas(avisosDelReloj('DISPOSITIVO'), codigo), []));
prueba('esta prueba sí atrapa una marca escrita, en los textos y en una pantalla', () => {
  assert.equal(marcasFijas({ ...avisosDelReloj('DISPOSITIVO'), perdido: 'Se perdió la conexión con Apple Watch.' }, {}).length, 1);
  assert.equal(marcasFijas({}, { 'x.jsx': "avisa('Tu Garmin se apagó.')" }).length, 1);
  assert.equal(marcasFijas({}, { 'x.jsx': 'avisa(`${nombre} y tu Apple Watch`, { ms: 1 })' }).length, 1);
});
prueba('la pastilla de los tramos cambia con el dispositivo (25 dic 2026)', () => {
  assert.equal(avisosDelReloj('Garmin').sinConexion, 'Garmin sin conexión');
  assert.match(codigo['features/training/EntrenoDelDia.jsx'], /gris: avisosDelReloj\(\)\.sinConexion/);
});
prueba('los textos de antes ya no están', () => { for (const c of Object.values(codigo)) assert.ok(!/Tu reloj se apagó|Tu reloj volvió|Reloj apagado/.test(c)); });

console.log('Cuándo salen');
const pasa = (estado, desde, hasta) => { // la revisión de cada segundo
  const salieron = [];
  for (let t = desde; t <= hasta; t += 1000) { const r = revisaSenal(estado, t); estado = r.estado; if (r.aviso) salieron.push([r.aviso, t]); }
  return { estado, salieron };
};
const alEmpezar = cuentaDesde(SENAL_AL_EMPEZAR, 0);
prueba('ninguna señal en los primeros 10 segundos: «no responde», una sola vez', () => {
  assert.equal(ESPERA_AL_EMPEZAR_MS, 10000);
  assert.deepEqual(pasa(alEmpezar, 0, 120000).salieron, [['noResponde', 11000]]);
});
prueba('contestó y se perdió a la mitad: a los 30 segundos', () => {
  assert.equal(ESPERA_A_MITAD_MS, 30000);
  const { estado, aviso } = llegoSenal(alEmpezar, 3000);
  assert.equal(aviso, null);
  assert.deepEqual(pasa(estado, 3000, 90000).salieron, [['perdido', 34000]]);
});
prueba('se conecta después: «conectado», y vuelve a contar los 30 segundos', () => {
  const perdido = pasa(alEmpezar, 0, 20000).estado;
  const vuelve = llegoSenal(perdido, 21000);
  assert.equal(vuelve.aviso, 'conectado');
  assert.equal(llegoSenal(vuelve.estado, 22000).aviso, null);
  assert.deepEqual(pasa(vuelve.estado, 21000, 60000).salieron, [['perdido', 52000]]);
});
prueba('el iPhone dice que el reloj no abrió: al instante si nunca contestó, nada si ya había contestado', () => {
  assert.equal(noAbrio(alEmpezar).aviso, 'noResponde');
  assert.equal(noAbrio(noAbrio(alEmpezar).estado).aviso, null);
  assert.equal(noAbrio(llegoSenal(alEmpezar, 1000).estado).aviso, null);
});
prueba('al volver a la app se cuenta de nuevo: el rato bloqueado no es silencio del reloj', () => {
  const vivo = llegoSenal(alEmpezar, 1000).estado;
  assert.deepEqual(pasa(cuentaDesde(vivo, 600000), 600000, 625000).salieron, []);
});
prueba('sin que se vea el primer paso no se cuenta, y con «Solo teléfono» no sale ninguno', () => {
  assert.deepEqual(pasa(SENAL_AL_EMPEZAR, 0, 60000).salieron, []);
  const g = codigo['features/training/EntrenoDelDia.jsx'];
  assert.match(g, /senal\.current = \(paso_\) => \{\n\s+if \(!eligioReloj\) return;/);
  assert.match(g, /const seEsperaAlReloj = eligioReloj && /);
});
console.log(`${n} pruebas bien.`);
