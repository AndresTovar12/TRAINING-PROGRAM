/* EL MOTOR DE SWIFT DA LO MISMO QUE EL DE JS (Entrega 2, 10 dic 2026).

   La carrera con mapa del iPhone corre en Swift (`ios/MotorDeCarrera`, una copia de `lib/ubicacion.js`, `entrenoLibre.js`, `sensorDeMovimiento.js`,
   `pasoDeCarrera.js` y `trazaGps.js`), y la página sigue usando el de JS (el paso con GPS del plan, el cronómetro, la web, la copia del conector). Esta prueba
   reproduce cada traza con los dos y exige lo mismo en: el tiempo, la distancia final, la distancia después de cada punto, los metros contados, las pausas, las
   reanudas, cada cambio de marcha, las muestras y el ritmo de ahora después de cada punto. De tres formas: normal, sin sensor (la web) y sin pausa automática.

   Las trazas: las sintéticas de `scripts/trazas/` (siempre) y las reales de `scripts/trazas/reales/` (solo en la Mac de quien las bajó: son datos de personas).
   Corre en `npm run pruebas` y en la revisión de la nube (ubuntu, con Swift). Sin Swift en la máquina, avisa y no falla; en la nube (`CI`) sí falla.
   Uso: `node scripts/prueba-motor-swift.mjs [--tabla]` (`--tabla`: además, la tabla por traza). */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { reproduceTraza } from '../src/lib/trazaGps.js';

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const paquete = path.join(raiz, 'ios/MotorDeCarrera');
const conTabla = process.argv.includes('--tabla');

const haySwift = (() => { try { execFileSync('swift', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
if (!haySwift) {
  if (process.env.CI) { console.error('✗ motor Swift: no hay Swift en esta máquina (en la nube es obligatorio)'); process.exit(1); }
  console.log('· motor Swift: no hay Swift en esta máquina; la comparación con JS se salta (corre en la nube)');
  process.exit(0);
}

const carpeta = path.join(raiz, 'scripts/trazas');
const reales = path.join(carpeta, 'reales');
const archivos = [
  ...readdirSync(carpeta).filter((n) => n.endsWith('.json')).map((n) => path.join(carpeta, n)),
  ...(existsSync(reales) ? readdirSync(reales, { recursive: true }).filter((n) => String(n).endsWith('.json')).map((n) => path.join(reales, String(n))) : []),
];

// Compila (la primera vez tarda; luego solo lo que cambió) y reproduce todas las trazas con Swift, de una sola vez.
execFileSync('swift', ['build', '-c', 'release', '--package-path', paquete], { stdio: ['ignore', 'ignore', 'inherit'] });
const binario = path.join(execFileSync('swift', ['build', '-c', 'release', '--package-path', paquete, '--show-bin-path']).toString().trim(), 'compara-motor');
const deSwift = JSON.parse(execFileSync(binario, archivos, { maxBuffer: 512 * 1024 * 1024 }).toString());

const casi = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)));
const fallas = [];
const tabla = [];
const compara = (nombre, modo, cosa, a, b) => {
  const iguales = Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x, i) => casi(x, b[i])) : casi(a, b);
  if (!iguales) {
    const i = Array.isArray(a) && Array.isArray(b) ? a.findIndex((x, k) => !casi(x, b[k])) : -1;
    fallas.push(`${nombre} (${modo}) ${cosa}: JS ${JSON.stringify(i >= 0 ? a[i] : a)} · Swift ${JSON.stringify(i >= 0 ? b[i] : b)}${i >= 0 ? ` (fila ${i})` : ''}`);
  }
  return iguales;
};
const campos = (m) => (m ? [m.t, m.lat, m.lon, m.alt ?? null, !!m.q, !!m.c, m.vel ?? null, m.vq ?? null, m.rumbo ?? null, m.pre ?? null, !!m.sp] : null);

for (const archivo of archivos) {
  const traza = JSON.parse(readFileSync(archivo, 'utf8'));
  const nombre = archivo.includes('/reales/') ? `real ${path.basename(archivo).slice(0, 8)}` : path.basename(archivo, '.json');
  const s = deSwift[archivo];
  const modos = {
    normal: reproduceTraza(traza, { conRitmo: true }),
    sinSensor: reproduceTraza(traza, { sinSensor: true }),
    sinPausa: reproduceTraza(traza, { pausaAutomatica: false }),
  };
  let ritmosIguales = 0;
  let ritmosTotal = 0;
  for (const [modo, j] of Object.entries(modos)) {
    const w = s?.[modo];
    if (!w) { fallas.push(`${nombre}: Swift no la reprodujo`); continue; }
    compara(nombre, modo, 'distancia', j.distanciaM, w.distanciaM);
    compara(nombre, modo, 'tiempo (s)', j.segundos, w.segundos);
    compara(nombre, modo, 'pausas', j.pausas, w.pausas);
    compara(nombre, modo, 'reanudas', j.reanudas, w.reanudas);
    compara(nombre, modo, 'marchas', j.marchas.map((m) => `${m.t} ${m.a} ${m.motivo}`), w.marchas.map((m) => `${m.t} ${m.a} ${m.motivo}`));
    compara(nombre, modo, 'distancia tras cada punto', j.distancias, w.distancias);
    compara(nombre, modo, 'metros contados', j.metros, w.metros);
    compara(nombre, modo, 'cuántas muestras', j.muestras.length, w.muestras);
    compara(nombre, modo, 'última muestra', campos(j.muestras.at(-1)), campos(w.ultima));
    if (modo === 'normal') {
      ritmosTotal = j.ritmos.length;
      ritmosIguales = j.ritmos.filter((x, i) => x === (w.ritmos?.[i] ?? null)).length;
      compara(nombre, modo, 'ritmo tras cada punto', j.ritmos.map((x) => x ?? -1), (w.ritmos ?? []).map((x) => x ?? -1));
    }
  }
  const j = modos.normal;
  tabla.push({ nombre, distancia: j.distanciaM, swiftDistancia: s?.normal?.distanciaM, tiempo: j.segundos, swiftTiempo: s?.normal?.segundos, pausas: j.pausas.length, swiftPausas: s?.normal?.pausas.length, ritmos: `${ritmosIguales}/${ritmosTotal}` });
}

if (conTabla) {
  console.log('traza'.padEnd(42), 'distancia JS/Swift'.padEnd(20), 'tiempo JS/Swift'.padEnd(17), 'pausas JS/Swift'.padEnd(16), 'ritmo igual');
  for (const f of tabla) console.log(f.nombre.padEnd(42), `${f.distancia} / ${f.swiftDistancia} m`.padEnd(20), `${f.tiempo} / ${f.swiftTiempo} s`.padEnd(17), `${f.pausas} / ${f.swiftPausas}`.padEnd(16), f.ritmos);
}
if (fallas.length) {
  console.error(`✗ motor Swift: ${fallas.length} diferencia(s) con el de JS`);
  for (const f of fallas.slice(0, 40)) console.error(`   ${f}`);
  process.exit(1);
}
console.log(`✓ motor Swift = motor JS en ${archivos.length} trazas × 3 formas (tiempo, distancia, pausas, marchas, muestras y ritmo de cada punto)`);
