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
  capa.insertBefore = (nueva, antesDe) => { capa.puesta = { nueva, antesDe }; };
  const doc = {
    createElement: (n) => ({ ...pieza(n), hijos: [], appendChild(h) { this.hijos.push(h); } }),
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
const RECT = { top: 183, left: 18, right: 372, bottom: 361 };
await prueba('con destino: las letras se van, la caja se encoge hasta la tarjeta, la pantalla se desvanece y al final la capa', () => {
  const pasos = salidaDeLaCarga({ ...base, rect: RECT });
  const [letras, caja, pantalla, fin] = pasos;
  assert.deepEqual([letras.que, letras.tiempo.duration, letras.cuadros[1]], ['letras', 200, { opacity: 0, transform: 'scale(0.96)' }]);
  assert.deepEqual([caja.que, caja.cuadros[0].transform, caja.cuadros[1]], ['caja', pasos.piezas.cubre, { transform: 'translate(0px,0px) scale(1,1)' }]);
  assert.deepEqual([caja.tiempo.delay, caja.tiempo.duration, caja.tiempo.easing], [120, 700, 'cubic-bezier(.77,0,.175,1)']);
  assert.deepEqual([pantalla.que, pantalla.cuadros, pantalla.tiempo], ['pantalla', [{ opacity: 1 }, { opacity: 0 }], caja.tiempo]);
  assert.deepEqual([fin.que, fin.tiempo.delay, fin.tiempo.duration, fin.tiempo.easing], ['capa', 820, 150, 'ease-out']);
});
await prueba('con destino solo se anima transform y opacity: nada de clip-path, tamaño, lugar, esquinas ni fondo', () => {
  const pasos = salidaDeLaCarga({ ...base, rect: RECT });
  const props = new Set(pasos.flatMap((p) => p.cuadros.flatMap(Object.keys)));
  assert.deepEqual([...props].sort(), ['opacity', 'transform']);
});
await prueba('la caja termina en el rectángulo de la tarjeta, sin agrandar, con el fondo de Marco; al empezar tapa toda la pantalla', async () => {
  const { geometria, FONDO_DE_MARCO } = await modulo();
  const g = geometria(RECT, 390, 844);
  assert.deepEqual(g.caja, { left: '18px', top: '183px', width: '354px', height: '178px' });
  const marco = lee('src/features/training/home/HoyTeToca.jsx').match(/background: `(radial-gradient\(.+?)\$\{UI\.azul\}/)[1] + lee('src/lib/theme.js').match(/azul: '([^']+)'/)[1];
  assert.equal(FONDO_DE_MARCO.replace(/\s+/g, ''), marco.replace(/\s+/g, ''));
  // Con `cubre`, las esquinas de la caja (incluido lo redondo) quedan fuera de la pantalla.
  const [, dx, dy, sx, sy] = g.cubre.match(/translate\(([-\d.]+)px,([-\d.]+)px\) scale\(([\d.]+),([\d.]+)\)/).map(Number);
  const cx = 18 + 354 / 2 + dx; const cy = 183 + 178 / 2 + dy;
  const recto = 26 * (1 - Math.SQRT1_2); // lo que lo redondo se mete hacia adentro, en la diagonal
  assert.ok(cx - (354 / 2 - recto) * sx <= 0 && cx + (354 / 2 - recto) * sx >= 390, 'no tapa de lado a lado');
  assert.ok(cy - (178 / 2 - recto) * sy <= 0 && cy + (178 / 2 - recto) * sy >= 844, 'no tapa de arriba abajo');
  // La pantalla de adentro, encogida, mide la pantalla completa.
  assert.ok(Math.abs(parseFloat(g.pantalla.width) / sx - 354) < 0.01 && Math.abs(parseFloat(g.pantalla.height) / sy - 178) < 0.01);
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
  assert.equal(doc.animadas.filter((a) => a.cuadros.some((c) => c.clipPath)).length, 0, 'se animó clip-path');
  assert.deepEqual(doc.animadas.map((a) => a.nombre), ['letras', 'div', 'div', 'capa']);
  assert.equal(capa.puesta.antesDe.nombre, 'letras', 'la caja va debajo de las letras');
  assert.deepEqual([capa.style.background, capa.querySelector('letras').style.zIndex], ['transparent', '1']);
  m.iniciaCarga();
  await espera(30);
  assert.equal(doc.animadas.length, 4, 'salió dos veces');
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
  assert.ok(lee('src/lib/cargaDeArranque.js').includes(`'${circulo}${azul}'`), 'FONDO_DE_MARCO no es el de Marco');
  const { CAPA } = await import(path.join(RAIZ, 'src/lib/capas.js'));
  assert.ok(html.includes(`z-index: ${CAPA.carga};`));
  assert.match(lee('src/features/training/home/HoyTeToca.jsx'), /data-carga-destino=.*\n.*borderRadius: 26/);
});
await prueba('la imagen de arranque la pone y la quita la app, no el plugin, y es azul', () => {
  const c = JSON.parse(lee('capacitor.config.json'));
  assert.deepEqual([c.plugins.SplashScreen.launchAutoHide, c.plugins.SplashScreen.launchShowDuration, c.plugins.SplashScreen.backgroundColor, c.ios.backgroundColor], [false, 0, '#1733B8', '#F2F3F7']);
  // La imagen la pone MainViewController.swift desde el primer cuadro y la quita la web (FALLA 1).
  const swift = lee('ios/App/App/MainViewController.swift');
  for (const x of ['UIImage(named: "Splash")', '.scaleAspectFill', 'isUserInteractionEnabled = false', 'override func viewDidLoad()', 'registerPluginInstance(ImagenDeArranquePlugin())', 'asyncAfter(deadline: .now() + 10)', 'jsName = "ImagenDeArranque"']) assert.ok(swift.includes(x), `MainViewController.swift sin ${x}`);
  assert.ok(!/\.frame\s*=/.test(swift), 'la imagen va con Auto Layout, no con frame');
  assert.match(lee('src/lib/nativo.js'), /await cargaPintada\(\);\s*await new Promise\(\(r\) => \{ setTimeout\(r, 100\); \}\);\s*const quita = \(\) => ImagenDeArranque\.quita\(\)/);
});
console.log(`✓ ${n} pruebas de la pantalla de carga`);
process.exit(0);
