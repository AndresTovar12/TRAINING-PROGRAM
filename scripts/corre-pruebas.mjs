/* TODAS LAS PRUEBAS RÁPIDAS, UNA TRAS OTRA (12 dic 2026): `node scripts/corre-pruebas.mjs` (va en `npm run pruebas`, que corre la revisión de GitHub).

   Antes eran una cadena escrita a mano en `package.json`: una prueba nueva que nadie agregaba ahí no corría nunca (había 31 fuera). Ahora entra sola toda
   `scripts/prueba-*.mjs`. La que no pueda correr aquí se escribe en FUERA, con su porqué; si ya no existe, falla para que se quite.
   Corre todas aunque una falle, y al final dice cuáles. `node scripts/corre-pruebas.mjs reloj` corre solo las que llevan «reloj» en el nombre. */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const NAVEGADOR = 'necesita el navegador WebKit de Playwright, que la revisión de GitHub no instala';
const FUERA = {
  'prueba-arranque-iphone.mjs': NAVEGADOR,
  'prueba-capas-encimadas.mjs': NAVEGADOR,
  'prueba-modo-atleta.mjs': NAVEGADOR,
  'prueba-recorridos-en-pantalla.mjs': NAVEGADOR,
  'prueba-reloj-webkit.mjs': NAVEGADOR,
  'prueba-sin-conexion-iphone.mjs': NAVEGADOR,
  'prueba-tarjeta-hoy.mjs': NAVEGADOR,
  'prueba-volver-a-empezar-en-pantalla.mjs': NAVEGADOR,
};

const raiz = path.resolve(import.meta.dirname, '..');
const todas = readdirSync(import.meta.dirname).filter((n) => /^prueba-.*\.mjs$/.test(n)).sort();
const sobran = Object.keys(FUERA).filter((n) => !todas.includes(n));
if (sobran.length) { console.error(`✗ En FUERA hay pruebas que ya no existen: ${sobran.join(', ')}`); process.exit(1); }
const filtro = process.argv[2] ?? '';
const tocan = todas.filter((n) => !FUERA[n] && n.includes(filtro));
const mal = [];
for (const n of tocan) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join('scripts', n)], { cwd: raiz, encoding: 'utf8', timeout: 5 * 60000, maxBuffer: 64 * 1024 * 1024 });
  const bien = r.status === 0;
  console.log(`${bien ? '✓' : '✗'} ${n} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (!bien) { mal.push(n); console.log(`${r.stdout ?? ''}\n${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`.trim().split('\n').slice(-40).join('\n')); }
}
console.log(`\n${tocan.length - mal.length} de ${tocan.length} pruebas bien. Fuera: ${Object.keys(FUERA).length} (${Object.keys(FUERA).map((n) => n.slice(7, -4)).join(', ')}): ${NAVEGADOR}.`);
if (mal.length) { console.error(`✗ Fallaron: ${mal.join(', ')}`); process.exit(1); }
