/* LA PANTALLA DE CARGA AL ABRIR (14 dic 2026, decidida por Andrés): azul completa con «Training / Lab». Se ve UNA vez por arranque, hasta que la primera
   pantalla ya está pintada, y sale «encogiéndose» en la tarjeta azul de Home.

   La capa NO la dibuja React: va escrita en `index.html` (`#carga-azul`), para que esté desde el primer cuadro, antes de que baje el código de la app. La
   imagen que enseña el iPhone mientras abre (`Splash.imageset`) es la misma pantalla: la genera `scripts/genera-splash.mjs` a partir de esa capa.

   Quién la detiene: cada pieza que todavía está cargando llama a `esperaLaCarga()` (en React, `useEsperaDeArranque`). Cuando nadie la detiene, sale:
     · si la tarjeta azul de Home (`data-carga-destino`) se ve: las letras se van y la capa se encoge hasta ella;
     · si no se ve (coach, entrar, tienda, otra pestaña): se desvanece;
     · con «reducir movimiento»: se desvanece sin moverse.
   Al terminar se quita del documento. Lo que cargue después, con la app ya abierta, usa sus cargas de siempre. */

export const ID_DE_LA_CAPA = 'carga-azul';
export const DESTINO = 'data-carga-destino';
/** Si el arranque pasa de esto, sale el texto debajo de la marca. */
export const TEXTO_A_LOS_MS = 4000;

const SUAVE = 'cubic-bezier(.23,1,.32,1)';
const ENCOGE = 'cubic-bezier(.77,0,.175,1)';
const RADIO = 26; // el `borderRadius` de `Marco` (HoyTeToca.jsx)

/** Dónde está la tarjeta azul de Home, o `null` si no hay, si casi no se ve o si algo la tapa. */
export function buscaDestino(doc = document, win = window) {
  const tarjeta = doc.querySelector(`[${DESTINO}]`);
  if (!tarjeta) return null;
  const r = tarjeta.getBoundingClientRect();
  if (!(r.width > 0 && r.height > 0)) return null;
  const izq = Math.max(r.left, 0); const der = Math.min(r.right, win.innerWidth);
  const arriba = Math.max(r.top, 0); const abajo = Math.min(r.bottom, win.innerHeight);
  // Con menos de la mitad a la vista, encogerse hacia ella sería irse por una orilla de la pantalla.
  if (der <= izq || abajo <= arriba || (der - izq) * (abajo - arriba) < (r.width * r.height) / 2) return null;
  // Algo abierto encima de Home (el recorrido, una hoja): la tarjeta está, pero no se ve.
  const capa = doc.getElementById(ID_DE_LA_CAPA);
  const encima = doc.elementsFromPoint?.((izq + der) / 2, (arriba + abajo) / 2)?.find((e) => !capa?.contains(e));
  if (encima && !tarjeta.contains(encima)) return null;
  return { top: r.top, left: r.left, right: r.right, bottom: r.bottom };
}

/** Las animaciones de la salida: qué se mueve (`capa` o `letras`), sus cuadros y sus tiempos. `rect` es el de `buscaDestino`. */
export function salidaDeLaCarga({ rect, ancho, alto, reducido }) {
  if (reducido) return [{ que: 'capa', cuadros: [{ opacity: 1 }, { opacity: 0 }], tiempo: { duration: 200, easing: 'linear' } }];
  if (!rect) {
    return [{
      que: 'capa', cuadros: [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.04)' }], tiempo: { duration: 300, easing: SUAVE },
    }];
  }
  const inset = [rect.top, ancho - rect.right, alto - rect.bottom, rect.left].map((n) => `${Math.round(n * 100) / 100}px`).join(' ');
  return [
    { que: 'letras', cuadros: [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.96)' }], tiempo: { duration: 200, easing: SUAVE } },
    {
      que: 'capa', cuadros: [{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: `inset(${inset} round ${RADIO}px)` }],
      tiempo: { delay: 120, duration: 700, easing: ENCOGE },
    },
    { que: 'capa', cuadros: [{ opacity: 1 }, { opacity: 0 }], tiempo: { delay: 820, duration: 250, easing: 'ease-out' } },
  ];
}

let fase = 'puesta'; // 'puesta' | 'saliendo' | 'fuera'
let texto = '';
const esperas = new Set();
let iniciada = false;
let revisando = false;

const laCapa = () => (typeof document === 'undefined' ? null : document.getElementById(ID_DE_LA_CAPA));
/** ¿Sigue la pantalla azul del arranque? (En una página que no la trae, no.) */
export const cargaPuesta = () => fase === 'puesta' && !!laCapa();

const dentroDe = (ms) => new Promise((r) => { setTimeout(r, ms); });
// Con la página en segundo plano no hay cuadros: el tope evita quedarse esperando uno.
const unCuadro = () => Promise.race([new Promise((r) => { requestAnimationFrame(() => r()); }), dentroDe(document.hidden ? 0 : 250)]);
const dosCuadros = async () => { await unCuadro(); await unCuadro(); };

/** La capa ya está pintada y con su letra (tope: 300 ms). Hasta entonces el iPhone deja puesta su imagen de arranque, que es idéntica. */
export async function cargaPintada() {
  const letra = (peso) => document.fonts?.load?.(`${peso} 54px 'Bricolage Grotesque'`, 'TrainingLab');
  try { await Promise.race([Promise.all([letra(800), letra(500)]), dentroDe(300)]); } catch { /* sale con la letra del sistema */ }
  await dosCuadros();
}

/** Detiene la salida mientras algo del arranque sigue cargando. Devuelve la función que la suelta. `letrero`: lo que se lee si tarda más de 4 s. */
export function esperaLaCarga(letrero = '') {
  const yo = {};
  esperas.add(yo);
  if (letrero) { texto = letrero; pintaTexto(); }
  return () => { if (esperas.delete(yo)) revisa(); };
}

function pintaTexto() {
  const el = laCapa()?.querySelector('[data-carga-texto]');
  if (!el || fase !== 'puesta' || !texto || performance.now() < TEXTO_A_LOS_MS) return;
  el.textContent = texto;
  el.style.opacity = '1'; // el fade de 200 ms está en index.html
}

async function revisa() {
  if (!iniciada || revisando || fase !== 'puesta') return;
  revisando = true;
  // Nadie carga Y React ya pintó algo. Dos cuadros de gracia: entre que una pieza termina y la siguiente empieza a cargar.
  while (esperas.size === 0) {
    await dosCuadros();
    if (esperas.size > 0) break;
    if (!document.getElementById('root')?.childElementCount) { await dentroDe(50); continue; }
    const rect = await destinoQuieto();
    if (esperas.size > 0) break;
    sal(rect);
    break;
  }
  revisando = false;
}

/** El destino cuando ya dejó de moverse (Home entra con su propia animación): igual tres cuadros seguidos, sin esperar más de 400 ms. */
async function destinoQuieto() {
  const fin = performance.now() + 400;
  let antes; let iguales = 0; let rect = buscaDestino();
  while (rect && iguales < 2 && performance.now() < fin) {
    antes = rect;
    await unCuadro();
    rect = buscaDestino();
    iguales = rect && Object.keys(rect).every((k) => Math.abs(rect[k] - antes[k]) < 0.5) ? iguales + 1 : 0;
  }
  return rect;
}

async function sal(rect) {
  const capa = laCapa();
  if (!capa) { fase = 'fuera'; return; }
  fase = 'saliendo';
  capa.style.pointerEvents = 'none'; // desde que empieza a irse, los toques ya son de la app
  if (!document.hidden && capa.animate) {
    const letras = capa.querySelector('[data-carga-letras]');
    const reducido = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const pasos = salidaDeLaCarga({ rect, ancho: capa.clientWidth, alto: capa.clientHeight, reducido });
    const total = Math.max(...pasos.map((p) => (p.tiempo.delay ?? 0) + p.tiempo.duration));
    try {
      // `forwards` y no `both`: la opacidad del final no debe mandar antes de su turno.
      const todas = pasos.map((p) => (p.que === 'letras' ? letras : capa).animate(p.cuadros, { fill: 'forwards', ...p.tiempo }).finished);
      await Promise.race([Promise.all(todas), dentroDe(total + 400)]);
    } catch { /* si el navegador no pudo animarla, solo se quita */ }
  }
  capa.remove();
  fase = 'fuera';
}

/** Desde `main.jsx`, ya con React en marcha. */
export function iniciaCarga() {
  if (iniciada) return;
  if (!laCapa()) { fase = 'fuera'; return; }
  iniciada = true;
  setTimeout(pintaTexto, Math.max(0, TEXTO_A_LOS_MS - performance.now()) + 20);
  revisa();
}
