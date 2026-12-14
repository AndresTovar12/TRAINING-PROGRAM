/* LA PANTALLA AZUL DEL ARRANQUE (14 dic 2026): `node scripts/prueba-carga-de-arranque.mjs`. Sin navegador: `src/lib/cargaDeArranque.js` con una página falsa.
   Cómo se ve en el motor del iPhone, con la app de verdad: `prueba-arranque-iphone.mjs`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const lee = (p) => readFileSync(path.join(RAIZ, p), 'utf8');
let n = 0;
const prueba = async (nombre, f) => { await f(); n += 1; console.log(`  ✓ ${nombre}`); };
const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });

/* ---- La página falsa ---- */
const VENTANA = { innerWidth: 390, innerHeight: 844 };
const caja = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
function pagina({ tarjeta = null, encima = null, reducido = false } = {}) {
  const animadas = [];
  const pieza = (nombre) => ({
    nombre, style: {}, textContent: '', clientWidth: 390, clientHeight: 844,
    contains(e) { return e === this; },
    animate(cuadros, tiempo) { animadas.push({ nombre, cuadros, tiempo }); return { finished: Promise.resolve() }; },
  });
  const [capa, letras, texto] = [pieza('capa'), pieza('letras'), pieza('texto')];
  capa.contains = (e) => [capa, letras, texto].includes(e);
  capa.querySelector = (q) => (q.includes('letras') ? letras : texto);
  const doc = {
    hidden: false, capa, animadas, raiz: { childElementCount: 1 },
    getElementById: (id) => (id === 'root' ? doc.raiz : id === 'carga-azul' ? doc.capa : null),
    querySelector: () => (tarjeta ? { ...pieza('tarjeta'), getBoundingClientRect: () => tarjeta, contains: (e) => e === 'tarjeta' } : null),
    elementsFromPoint: () => [letras, capa, encima ?? 'tarjeta'],
  };
  capa.remove = () => { doc.capa = null; };
  globalThis.document = doc;
  globalThis.window = { ...VENTANA, matchMedia: () => ({ matches: reducido }) };
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 1);
  return doc;
}
// Un módulo nuevo por prueba: la pantalla de carga sale una sola vez por arranque y lo recuerda.
let vez = 0;
const modulo = () => import(`${path.join(RAIZ, 'src/lib/cargaDeArranque.js')}?v=${vez += 1}`);
const { buscaDestino, salidaDeLaCarga } = await modulo();
const TARJETA = caja(18, 183, 354, 178);

console.log('El destino');
await prueba('con la tarjeta a la vista devuelve su rectángulo', () => {
  assert.deepEqual(buscaDestino(pagina({ tarjeta: TARJETA }), VENTANA), { top: 183, left: 18, right: 372, bottom: 361 });
});
await prueba('sin tarjeta, sin tamaño o fuera de la vista devuelve null', () => {
  assert.equal(buscaDestino(pagina(), VENTANA), null);
  assert.equal(buscaDestino(pagina({ tarjeta: caja(18, 183, 0, 0) }), VENTANA), null);
  assert.equal(buscaDestino(pagina({ tarjeta: caja(18, 900, 354, 178) }), VENTANA), null, 'más abajo de la pantalla');
  assert.equal(buscaDestino(pagina({ tarjeta: caja(18, -400, 354, 178) }), VENTANA), null, 'más arriba');
  assert.equal(buscaDestino(pagina({ tarjeta: caja(18, 780, 354, 178) }), VENTANA), null, 'solo se asoma');
});
await prueba('una tarjeta alta que se sale un poco por abajo sí cuenta', () => {
  assert.equal(buscaDestino(pagina({ tarjeta: caja(18, 300, 354, 700) }), VENTANA).bottom, 1000);
});
await prueba('si algo la tapa (el recorrido, una hoja) devuelve null', () => {
  assert.equal(buscaDestino(pagina({ tarjeta: TARJETA, encima: 'hoja' }), VENTANA), null);
});

console.log('La salida');
const base = { ancho: 390, alto: 844 };
await prueba('con destino: las letras se van, la capa se encoge hasta la tarjeta y al final se desvanece', () => {
  const [letras, encoge, fin] = salidaDeLaCarga({ ...base, rect: { top: 183, left: 18, right: 372, bottom: 361 } });
  assert.deepEqual([letras.que, letras.tiempo.duration, letras.cuadros[1]], ['letras', 200, { opacity: 0, transform: 'scale(0.96)' }]);
  assert.deepEqual(encoge.cuadros[1], { clipPath: 'inset(183px 18px 483px 18px round 26px)' });
  assert.deepEqual([encoge.tiempo.delay, encoge.tiempo.duration, encoge.tiempo.easing], [120, 700, 'cubic-bezier(.77,0,.175,1)']);
  assert.deepEqual([fin.tiempo.delay, fin.tiempo.duration], [820, 250]);
});
await prueba('sin destino: se desvanece creciendo un poco, 300 ms', () => {
  const [unica, ...mas] = salidaDeLaCarga({ ...base, rect: null });
  assert.equal(mas.length, 0);
  assert.deepEqual([unica.cuadros[1], unica.tiempo.duration], [{ opacity: 0, transform: 'scale(1.04)' }, 300]);
});
await prueba('con «reducir movimiento» solo baja la opacidad: ni clip-path ni escala', () => {
  const pasos = salidaDeLaCarga({ ...base, rect: { top: 183, left: 18, right: 372, bottom: 361 }, reducido: true });
  assert.deepEqual(pasos.map((p) => [p.cuadros, p.tiempo.duration]), [[[{ opacity: 1 }, { opacity: 0 }], 200]]);
});

console.log('De principio a fin');
await prueba('no sale mientras algo carga; al soltarla sale, se quita y no deja nada que tape los toques', async () => {
  const doc = pagina({ tarjeta: TARJETA });
  const m = await modulo();
  const { capa } = doc;
  const suelta = m.esperaLaCarga('Cargando tu perfil…');
  m.iniciaCarga();
  await espera(60);
  assert.ok(doc.capa && m.cargaPuesta() && !doc.animadas.length, 'salió antes de tiempo');
  suelta(); suelta();
  await espera(120);
  assert.equal(capa.style.pointerEvents, 'none');
  assert.equal(doc.capa, null, 'la capa se quedó en la página');
  assert.equal(m.cargaPuesta(), false);
  assert.equal(doc.animadas.filter((a) => a.cuadros.some((c) => c.clipPath)).length, 1);
  m.iniciaCarga();
  await espera(30);
  assert.equal(doc.animadas.length, 3, 'salió dos veces');
});
await prueba('del perfil al plan: si lo siguiente empieza a cargar enseguida, no sale en medio', async () => {
  const doc = pagina({ tarjeta: TARJETA });
  const m = await modulo();
  const perfil = m.esperaLaCarga('Cargando tu perfil…');
  m.iniciaCarga();
  perfil();
  const plan = m.esperaLaCarga('Cargando…');
  await espera(60);
  assert.equal(doc.animadas.length, 0);
  plan();
  await espera(120);
  assert.equal(doc.capa, null);
});
await prueba('espera a que React pinte algo', async () => {
  const doc = pagina();
  doc.raiz.childElementCount = 0;
  const m = await modulo();
  m.iniciaCarga();
  await espera(120);
  assert.ok(doc.capa, 'salió con la página vacía');
  doc.raiz.childElementCount = 1;
  await espera(150);
  assert.equal(doc.capa, null);
});
await prueba('con la app en segundo plano se quita sin animar', async () => {
  const doc = pagina({ tarjeta: TARJETA });
  doc.hidden = true;
  const m = await modulo();
  m.iniciaCarga();
  await espera(80);
  assert.equal(doc.capa, null);
  assert.equal(doc.animadas.length, 0);
});
await prueba('en una página sin la capa no hace nada', async () => {
  const doc = pagina();
  doc.capa = null;
  const m = await modulo();
  m.iniciaCarga();
  assert.equal(m.cargaPuesta(), false);
});

console.log('Lo escrito en varios lugares dice lo mismo');
await prueba('el fondo de la capa es el de la tarjeta azul, y su capa la más alta', async () => {
  const html = lee('index.html');
  const azul = lee('src/lib/theme.js').match(/azul: '([^']+)'/)[1];
  const circulo = lee('src/features/training/home/HoyTeToca.jsx').match(/background: `(radial-gradient\(.+?)\$\{UI\.azul\}/)[1];
  assert.ok(html.includes(`background: ${circulo}${azul};`), 'el fondo de #carga-azul no es el de Marco');
  const { CAPA } = await import(path.join(RAIZ, 'src/lib/capas.js'));
  assert.ok(html.includes(`z-index: ${CAPA.carga};`));
  assert.match(lee('src/features/training/home/HoyTeToca.jsx'), /data-carga-destino=.*\n.*borderRadius: 26/);
});
await prueba('el iPhone no quita solo su imagen de arranque, y es azul', () => {
  const c = JSON.parse(lee('capacitor.config.json'));
  assert.deepEqual([c.plugins.SplashScreen.launchAutoHide, c.plugins.SplashScreen.backgroundColor, c.ios.backgroundColor], [false, '#1733B8', '#F2F3F7']);
});
console.log(`✓ ${n} pruebas de la pantalla de carga`);
process.exit(0);
