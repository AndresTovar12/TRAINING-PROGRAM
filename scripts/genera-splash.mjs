/* LA IMAGEN DE ARRANQUE DEL IPHONE (14 dic 2026): `npm run build && node scripts/genera-splash.mjs`.

   Es la misma pantalla azul que la app trae en `index.html` (`#carga-azul`), dibujada a 2732×2732 y guardada en
   `ios/App/App/Assets.xcassets/Splash.imageset`. Nunca se hace a mano: si cambia la capa, se vuelve a correr esto.

   `LaunchScreen.storyboard` la estira al ALTO de la pantalla y recorta los lados (scaleAspectFill). Por eso la página se dibuja de 844 puntos de alto, con los
   390 del centro iguales a la capa de un iPhone de 390×844: los degradados se calculan para esos 390 y se siguen hacia los lados, que solo se ven en teléfonos
   más anchos en proporción. Al final se compara ese centro con la capa de verdad y, si no es igual, falla.
   Las dos las dibuja WebKit, el motor del iPhone. Va en JPG porque WebKit le pone grano a los degradados y en PNG pesaba 6.6 MB. */
import { webkit } from 'playwright';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const DIST = path.join(RAIZ, 'dist');
const DESTINO = path.join(RAIZ, 'ios/App/App/Assets.xcassets/Splash.imageset');
const [ANCHO, ALTO, LADO] = [390, 844, 2732];
if (!existsSync(path.join(DIST, 'index.html'))) { console.error('✗ Falta `dist`: corre antes `npm run build`.'); process.exit(1); }

const TIPOS = { '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const navegador = await webkit.launch();
/** La página ya construida, sin su código: solo se ve la capa. */
async function abre(ancho) {
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: ALTO }, deviceScaleFactor: LADO / ALTO });
  const pagina = await contexto.newPage();
  await pagina.route('**/*', (r) => {
    const url = new URL(r.request().url());
    const archivo = path.join(DIST, url.pathname === '/' ? 'index.html' : url.pathname);
    const tipo = TIPOS[path.extname(archivo)];
    return url.hostname === 'splash.test' && tipo && existsSync(archivo) ? r.fulfill({ contentType: tipo, body: readFileSync(archivo) }) : r.abort();
  });
  await pagina.goto('http://splash.test/', { waitUntil: 'load' });
  await pagina.evaluate(() => Promise.all([800, 500].map((p) => document.fonts.load(`${p} 54px 'Bricolage Grotesque'`, 'TrainingLab'))));
  if (!await pagina.evaluate(() => document.fonts.check("800 54px 'Bricolage Grotesque'"))) throw new Error('no cargó la letra');
  return pagina;
}

const capa = await abre(ANCHO);
const deVerdad = await capa.screenshot();

const cuadrada = await abre(ALTO);
await cuadrada.evaluate(([ancho, alto]) => {
  const el = document.getElementById('carga-azul');
  const fondo = getComputedStyle(el).backgroundImage;
  const lado = (alto - ancho) / 2;
  // El degradado recto: CSS mide su largo según la caja (|ancho·sen| + |alto·cos|). Los puntos de color se ponen donde caen en la de 390.
  const angulo = (140 * Math.PI) / 180;
  const largo = (w) => Math.abs(w * Math.sin(angulo)) + Math.abs(alto * Math.cos(angulo));
  const punto = (p) => `${(largo(alto) - largo(ancho)) / 2 + (p / 100) * largo(ancho)}px`;
  const cx = ancho * 0.7; const cy = alto * 0.18;
  const radio = Math.hypot(Math.max(cx, ancho - cx), Math.max(cy, alto - cy)); // hasta la esquina más lejana, como lo hace CSS
  const [circulo, recto] = fondo.split(/, (?=linear-gradient)/);
  const nuevo = `${circulo.replace('circle at 70% 18%', `circle ${radio}px at ${lado + cx}px ${cy}px`)}, ${recto.replace(/(\d+)%/g, (_, p) => punto(Number(p)))}`;
  el.style.background = nuevo;
  el.querySelector('[data-carga-letras]').style.fontSize = '54px';
}, [ANCHO, ALTO]);
const imagen = await cuadrada.screenshot({ type: 'jpeg', quality: 95 });

// ¿El centro de la imagen es la capa de verdad?
const dif = await cuadrada.evaluate(async ([a, b, ancho, alto, lado]) => {
  const lee = async (b64) => {
    const img = new Image(); img.src = `data:${b64.startsWith('/9j') ? 'image/jpeg' : 'image/png'};base64,${b64}`; await img.decode();
    return img;
  };
  const [una, otra] = [await lee(a), await lee(b)];
  const escala = lado / alto; const w = Math.floor(ancho * escala); const x = Math.round(((alto - ancho) / 2) * escala);
  const datos = (img, dx) => {
    const c = document.createElement('canvas'); c.width = w; c.height = lado;
    const g = c.getContext('2d'); g.drawImage(img, -dx, 0); return g.getImageData(0, 0, w, lado).data;
  };
  const [p, q] = [datos(una, 0), datos(otra, x)];
  let suma = 0; let lejos = 0;
  for (let i = 0; i < p.length; i += 4) {
    const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
    suma += d; if (d > 40) lejos += 1;
  }
  return { tamano: `${otra.width}×${otra.height}`, promedio: suma / (p.length / 4), lejos: lejos / (p.length / 4) };
}, [deVerdad.toString('base64'), imagen.toString('base64'), ANCHO, ALTO, LADO]);
await navegador.close();
console.log(`imagen de ${dif.tamano}; diferencia con la capa: ${dif.promedio.toFixed(2)} de 255 en promedio, ${(dif.lejos * 100).toFixed(2)} % de puntos distintos`);
if (dif.tamano !== `${LADO}×${LADO}` || dif.promedio > 1.5 || dif.lejos > 0.005) { console.error('✗ La imagen no es igual a la capa: no se guardó.'); process.exit(1); }

for (const n of ['splash-2732x2732.jpg', 'splash-2732x2732-1.jpg', 'splash-2732x2732-2.jpg']) writeFileSync(path.join(DESTINO, n), imagen); // 3x, 2x y 1x
console.log(`✓ guardada en ${path.relative(RAIZ, DESTINO)} (${Math.round(imagen.length / 1024)} KB)`);
