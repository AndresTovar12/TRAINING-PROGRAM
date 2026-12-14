// Las capas (quién tapa a quién) viven en dos lugares: `src/lib/capas.js` para el código y `--capa-*` en `src/index.css` para el CSS.
// Esta prueba revisa que digan lo mismo y que vayan en orden (errores visuales, 3 dic 2026). Y que la pieza PantallaCompleta sume bien las zonas.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { CAPA, capaEncimaDe } = await import(path.join(RAIZ, 'src/lib/capas.js'));
const css = fs.readFileSync(path.join(RAIZ, 'src/index.css'), 'utf8');

const delCss = Object.fromEntries([...css.matchAll(/--capa-([a-z]+):\s*(\d+);/g)].map(([, n, v]) => [n, Number(v)]));
for (const [nombre, valor] of Object.entries(CAPA)) {
  assert.equal(delCss[nombre], valor, `--capa-${nombre} en index.css (${delCss[nombre]}) no es ${valor} como en capas.js`);
}
assert.equal(Object.keys(delCss).length, Object.keys(CAPA).length, 'index.css tiene capas que capas.js no tiene');
const orden = ['pagina', 'subpagina', 'barra', 'franja', 'ventana', 'pantalla', 'lista', 'aviso', 'carga'];
assert.deepEqual(Object.keys(CAPA), orden, 'las capas cambiaron de nombre o de orden');
orden.reduce((antes, n) => { assert.ok(CAPA[n] > antes, `«${n}» debe ir encima de la anterior`); return CAPA[n]; }, -Infinity);

// Lo que se abre DESDE una ventana queda arriba de ella (6 dic 2026, «Compartir no hace nada»; la prueba en pantalla: `prueba-capas-encimadas.mjs`).
assert.equal(capaEncimaDe('ventana'), CAPA.ventana, 'una ventana sola va en su capa');
assert.equal(capaEncimaDe('ventana', CAPA.ventana), CAPA.ventana + 1, 'la hoja de stickers abierta desde la página del entreno: un piso arriba');
assert.equal(capaEncimaDe('ventana', CAPA.ventana + 1), CAPA.ventana + 2, '«Cambiar el nombre» abierto desde la hoja: otro piso');
assert.ok(capaEncimaDe('ventana', CAPA.ventana + 2) < CAPA.pantalla, 'tres ventanas anidadas siguen debajo de la cámara y el video');
assert.equal(capaEncimaDe('aviso', CAPA.ventana), CAPA.aviso, 'una confirmación desde una ventana se queda en la suya, que ya es más alta');
assert.equal(capaEncimaDe('pantalla', CAPA.ventana + 1), CAPA.pantalla, 'el editor de Carrete desde la hoja: en «pantalla»');
assert.equal(capaEncimaDe('ventana', CAPA.pantalla), CAPA.pantalla + 1, 'una hoja abierta desde la cámara queda encima de la cámara');

// La suma de zonas de PantallaCompleta (la función es pura; el archivo es JSX, así que se lee su texto y se evalúa solo esa parte).
const fuente = fs.readFileSync(path.join(RAIZ, 'src/components/PantallaCompleta.jsx'), 'utf8');
const desde = fuente.indexOf('const ZONA = {');
const hasta = fuente.indexOf('/**\n * Una pantalla (o una hoja');
const codigo = fuente.slice(desde, hasta).replace('export function rellenoConZonas', 'function rellenoConZonas');
const rellenoConZonas = new Function(`${codigo}; return rellenoConZonas;`)();
const r1 = rellenoConZonas({ padding: 20 }, 'ambas');
assert.equal(r1.paddingTop, 'calc(20px + var(--zona-arriba))');
assert.equal(r1.paddingBottom, 'calc(20px + var(--zona-abajo))');
const r2 = rellenoConZonas({ padding: 'calc(12px + 4px) 16px 10px' }, 'arriba');
assert.equal(r2.paddingTop, 'calc(calc(12px + 4px) + var(--zona-arriba))');
assert.equal(r2.paddingRight, 'calc(16px + var(--zona-derecha))');
assert.equal(r2.paddingBottom, '10px');
const r3 = rellenoConZonas({ padding: esCompuFalso() }, 'ninguna');
assert.equal(r3.paddingTop, '0px');
assert.equal(r3.paddingLeft, '0px');
const r4 = rellenoConZonas({}, 'abajo');
assert.equal(r4.paddingTop, '0px');
assert.equal(r4.paddingBottom, 'var(--zona-abajo)');
function esCompuFalso() { return 0; }

console.log('✓ capas: capas.js e index.css coinciden y van en orden; PantallaCompleta suma bien las zonas');
