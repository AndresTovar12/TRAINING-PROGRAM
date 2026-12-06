/* LO QUE SE ABRE DESDE UNA VENTANA QUEDA ENCIMA DE ELLA (6 dic 2026, «Compartir no hace nada»).

   El caso: desde el 3 dic la página del entreno y la hoja de stickers iban en la misma capa («ventana»). Con la misma capa gana la que esté al final del
   <body>. Con `conStickers` (el ⇪ de «Tus entrenos», el cuadrito «Stickers» de Home) las dos se montan en el MISMO render, y React mete primero el portal de
   adentro (la hoja) y después el de afuera (la página): la página tapaba la hoja. «Compartir» ya no hacía nada (la hoja seguía «abierta», debajo).

   Se prueba en WebKit (el motor del iPhone) con las piezas reales (`scripts/capas-encimadas/`), tocando de verdad: lo que está arriba en un punto es lo que
   recibe el toque (`elementFromPoint`).
     1. Página + hoja de stickers en el mismo render: la hoja queda encima y su «Cerrar» la cierra.
     2. Cerrada, «Compartir» la abre otra vez, encima (la segunda vez del iPhone).
     3. Página + «¿Cómo te mueves?» (ElegirActividad) en el mismo render: encima.
     4. Tres ventanas una dentro de otra, en el mismo render: la de más adentro recibe el toque.

   Uso: node scripts/prueba-capas-encimadas.mjs   (levanta Vite en el puerto 5197 y lo apaga al final; pesado: no correr con otra prueba a la vez) */
import { webkit, devices } from 'playwright';
import { spawn } from 'node:child_process';

const PUERTO = 5197;
const URL_BASE = `http://localhost:${PUERTO}/scripts/capas-encimadas/index.html`;

let fallas = 0;
const revisa = (t, bien, detalle = '') => {
  if (!bien) fallas += 1;
  console.log(`${bien ? 'PASA ' : 'FALLA'} ${t}${bien || !detalle ? '' : `\n   ${detalle}`}`);
};

const vite = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((listo, mal) => {
  const t = setTimeout(() => mal(new Error('Vite no arrancó en 60 s')), 60000);
  vite.stdout.on('data', (d) => { if (String(d).includes('Local')) { clearTimeout(t); listo(); } });
  vite.on('exit', (c) => mal(new Error(`Vite salió (${c})`)));
});

const navegador = await webkit.launch();
try {
  const pagina = await navegador.newPage({ ...devices['iPhone 13'] });
  pagina.on('pageerror', (e) => console.log(`   (error de la página: ${e.message})`));
  // ¿Lo de este selector es lo que está arriba en su centro (lo que recibiría el toque)? Si no, quién lo tapa.
  const arriba = (sel) => pagina.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return { hay: false };
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const quien = top?.closest('[role="dialog"]')?.getAttribute('aria-label') ?? top?.closest('[role="dialog"]')?.getAttribute('aria-labelledby') ?? top?.tagName;
    return { hay: true, encima: !!top && (el === top || el.contains(top)), quien };
  }, sel);
  const cerrarDeLaHoja = '[aria-labelledby="stk-titulo"] button[aria-label="Cerrar"]';

  // 1 · La página y la hoja en el mismo render.
  await pagina.goto(`${URL_BASE}?caso=stickers`);
  await pagina.waitForSelector(cerrarDeLaHoja);
  await pagina.waitForTimeout(500);
  let r = await arriba(cerrarDeLaHoja);
  revisa('con la hoja abierta desde el primer render, la hoja queda encima de la página', r.encima, `la tapa: ${r.quien}`);
  const c = await pagina.locator(cerrarDeLaHoja).boundingBox();
  await pagina.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await pagina.waitForTimeout(700);
  revisa('…y su «Cerrar» la cierra (el toque le llega a ella)', !(await pagina.$(cerrarDeLaHoja)));

  // 2 · Cerrada, «Compartir» la abre otra vez y queda encima.
  if (!(await pagina.$(cerrarDeLaHoja))) {
    await pagina.getByRole('button', { name: 'Compartir' }).click();
    await pagina.waitForSelector(cerrarDeLaHoja);
    await pagina.waitForTimeout(500);
    r = await arriba(cerrarDeLaHoja);
    revisa('«Compartir» la abre otra vez, encima', r.encima, `la tapa: ${r.quien}`);
  } else revisa('«Compartir» la abre otra vez, encima', false, 'la hoja nunca se cerró');

  // 3 · «¿Cómo te mueves?» abierta en el mismo render que la página.
  await pagina.goto(`${URL_BASE}?caso=actividad`);
  await pagina.waitForSelector('.animate-sheet');
  await pagina.waitForTimeout(500);
  r = await arriba('.animate-sheet');
  revisa('«¿Cómo te mueves?» queda encima de la página', r.encima, `la tapa: ${r.quien}`);

  // 4 · Tres ventanas anidadas en el mismo render.
  await pagina.goto(`${URL_BASE}?caso=anidadas`);
  await pagina.waitForSelector('[data-tocada]');
  const b = await pagina.locator('[data-tocada]').boundingBox();
  await pagina.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  const tocada = await pagina.locator('[data-tocada]').getAttribute('data-tocada');
  revisa('tres ventanas anidadas: el toque le llega a la de más adentro', tocada === 'adentro', `le llegó a: «${tocada || 'otra'}»`);
} finally {
  await navegador.close();
  vite.kill();
}

if (fallas) { console.error(`\n${fallas} prueba(s) fallaron`); process.exit(1); }
console.log('\nprueba-capas-encimadas: todo bien');
