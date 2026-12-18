/* LA PANTALLA DE CARGA AL ABRIR (14 dic 2026, decidida por Andrés): azul completa con «Training / Lab». Se ve UNA vez por arranque, hasta que la primera
   pantalla ya está pintada, y sale «encogiéndose» en la tarjeta azul de Home.

   La capa NO la dibuja React: va escrita en `index.html` (`#carga-azul`), para que esté desde el primer cuadro, antes de que baje el código de la app. La
   imagen que enseña el iPhone mientras abre (`Splash.imageset`) es la misma pantalla: la genera `scripts/genera-splash.mjs` a partir de esa capa.

   Quién la detiene: cada pieza que todavía está cargando llama a `esperaLaCarga()` (en React, `useEsperaDeArranque`). Cuando nadie la detiene, sale:
     · si la tarjeta azul de Home (`data-carga-destino`) se ve: las letras se van y la capa se encoge hasta ella;
     · si no se ve (coach, entrar, tienda, otra pestaña): se desvanece;
     · con «reducir movimiento»: se desvanece sin moverse.
   Al terminar se quita del documento. Lo que cargue después, con la app ya abierta, usa sus cargas de siempre.

   AL ENTRAR A LA CUENTA (17 dic 2026, Andrés: «al tocar "Entrar", mientras carga el perfil y Home, que se vea la misma pantalla azul con "Training / Lab"»):
   `vuelveLaCarga()` la pone otra vez, idéntica (una copia de la de `index.html`, guardada al arrancar), y sale igual que al abrir. La llama `AuthContext`
   cuando alguien entra (usuario y contraseña, Apple, Google o cuenta nueva). Si el perfil no carga, «No pudimos cargar tu perfil» la suelta y se ve. */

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

/** El fondo de la tarjeta azul (`Marco` en HoyTeToca.jsx): `scripts/prueba-carga-de-arranque.mjs` revisa que sean iguales. */
// estilo-ok: es el degradado de `UI.azul`, escrito entero porque aquí va con el círculo de `Marco`
export const FONDO_DE_MARCO = 'radial-gradient(circle at 70% 18%, rgba(160,120,255,0.38), transparent 46%), linear-gradient(140deg, #2448E8 0%, #1733B8 48%, #0D1A66 100%)';

/**
 * LA SALIDA SIN REPINTAR (FALLA 2, 16 dic 2026). En el build 191 la capa se encogía animando `clip-path` sobre la pantalla completa: eso corre en el hilo
 * principal, donde Home termina de cargar, y repinta los dos degradados en cada cuadro. En la grabación de Andrés la orilla se movía a ~30 cuadros por
 * segundo, se detenía 50 ms a la mitad, y al llegar el azul no era el de la tarjeta.
 *
 * Ahora se encoge una «caja» del tamaño exacto de la tarjeta, con su mismo fondo, que empieza agrandada (`cubre`) hasta tapar la pantalla. Dentro lleva la
 * «pantalla»: el fondo de la pantalla completa encogido para caber en la caja, que se desvanece mientras la caja se encoge. Solo se anima `transform` y
 * `opacity`, que el iPhone mueve sin repintar. `rect`: el de `buscaDestino`. `W`, `H`: el tamaño de la capa.
 */
export function geometria(rect, W, H) {
  const w = rect.right - rect.left; const h = rect.bottom - rect.top;
  const k = 2 * (1 - Math.SQRT1_2) * RADIO; // cuánto pasarse para que las esquinas redondas queden fuera de la pantalla
  const sx = (W / (w - k)) * 1.01; const sy = (H / (h - k)) * 1.01;
  const dx = W / 2 - (rect.left + w / 2); const dy = H / 2 - (rect.top + h / 2);
  const Wc = w * sx; const Hc = h * sy; const offX = (Wc - W) / 2; const offY = (Hc - H) / 2;
  const R = Math.hypot(0.7 * W, 0.82 * H); // el radio que sale de «circle at 70% 18%» (hasta la esquina más lejana)
  const a = (140 * Math.PI) / 180; const largo = (x, y) => x * Math.abs(Math.sin(a)) + y * Math.abs(Math.cos(a));
  const Ls = largo(W, H); const d0 = (largo(Wc, Hc) - Ls) / 2;
  return {
    caja: { left: `${rect.left}px`, top: `${rect.top}px`, width: `${w}px`, height: `${h}px` },
    cubre: `translate(${dx}px,${dy}px) scale(${sx},${sy})`,
    pantalla: {
      width: `${Wc}px`, height: `${Hc}px`, transform: `scale(${1 / sx},${1 / sy})`,
      borderRadius: `${RADIO * sx}px / ${RADIO * sy}px`,
      // estilo-ok: el mismo degradado de la capa (`index.html`), medido en píxeles para la caja agrandada
      background: `radial-gradient(circle ${R}px at ${offX + 0.7 * W}px ${offY + 0.18 * H}px, rgba(160,120,255,0.38), transparent 46%), linear-gradient(140deg, #2448E8 ${d0}px, #1733B8 ${d0 + 0.48 * Ls}px, #0D1A66 ${d0 + Ls}px)`,
    },
  };
}

/**
 * Las animaciones de la salida: qué se mueve (`capa`, `letras`, y con destino `caja` y `pantalla`), sus cuadros y sus tiempos. Con destino trae también
 * `piezas` (la geometría de la caja). `rect` es el de `buscaDestino`.
 */
export function salidaDeLaCarga({ rect, ancho, alto, reducido }) {
  if (reducido) return [{ que: 'capa', cuadros: [{ opacity: 1 }, { opacity: 0 }], tiempo: { duration: 200, easing: 'linear' } }];
  if (!rect) {
    return [{
      que: 'capa', cuadros: [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.04)' }], tiempo: { duration: 300, easing: SUAVE },
    }];
  }
  const g = geometria(rect, ancho, alto);
  const encoge = { delay: 120, duration: 700, easing: ENCOGE };
  const pasos = [
    { que: 'letras', cuadros: [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.96)' }], tiempo: { duration: 200, easing: SUAVE } },
    { que: 'caja', cuadros: [{ transform: g.cubre }, { transform: 'translate(0px,0px) scale(1,1)' }], tiempo: encoge },
    { que: 'pantalla', cuadros: [{ opacity: 1 }, { opacity: 0 }], tiempo: encoge },
    { que: 'capa', cuadros: [{ opacity: 1 }, { opacity: 0 }], tiempo: { delay: 820, duration: 150, easing: 'ease-out' } },
  ];
  pasos.piezas = g;
  return pasos;
}

/** Pone la caja y la pantalla dentro de la capa, en el mismo cuadro en que la capa se vuelve transparente (ver `geometria`). */
function montaLaCaja(capa, letras, g) {
  const caja = document.createElement('div');
  Object.assign(caja.style, {
    position: 'absolute', ...g.caja, borderRadius: `${RADIO}px`, background: FONDO_DE_MARCO, transformOrigin: '50% 50%', willChange: 'transform', transform: g.cubre,
  });
  const pantalla = document.createElement('div');
  Object.assign(pantalla.style, { position: 'absolute', left: '0px', top: '0px', transformOrigin: '0 0', willChange: 'opacity', ...g.pantalla });
  caja.appendChild(pantalla);
  capa.insertBefore(caja, letras);
  letras.style.zIndex = '1';
  capa.style.background = 'transparent';
  return { caja, pantalla };
}

let fase = 'puesta'; // 'puesta' | 'saliendo' | 'fuera'
let texto = '';
let desde = 0; // cuándo se puso la capa (0 = al abrir la app); el letrero sale 4 s después
let molde = null; // copia intacta de la capa de `index.html`, para `vuelveLaCarga`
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
  if (!el || fase !== 'puesta' || !texto || performance.now() - desde < TEXTO_A_LOS_MS) return;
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
      const piezas = { capa, letras, ...(pasos.piezas ? montaLaCaja(capa, letras, pasos.piezas) : {}) };
      // `forwards` y no `both`: la opacidad del final no debe mandar antes de su turno.
      const todas = pasos.map((p) => piezas[p.que].animate(p.cuadros, { fill: 'forwards', ...p.tiempo }).finished);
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
  molde = laCapa().cloneNode?.(true) ?? null;
  iniciada = true;
  setTimeout(pintaTexto, Math.max(0, TEXTO_A_LOS_MS - performance.now()) + 20);
  revisa();
}

/** Al entrar a la cuenta: la misma pantalla azul otra vez, hasta que el perfil y Home estén listos (ver arriba). Devuelve si la puso. */
export function vuelveLaCarga() {
  if (typeof document === 'undefined' || !iniciada || !molde || fase !== 'fuera' || laCapa()) return false;
  document.body.insertBefore(molde.cloneNode(true), document.getElementById('root'));
  fase = 'puesta';
  texto = '';
  desde = performance.now();
  // Entre que la sesión cambia y React dibuja «Cargando tu perfil…» (que la detiene) no hay nadie esperando: un momento de gracia.
  const suelta = esperaLaCarga();
  setTimeout(suelta, 400);
  setTimeout(pintaTexto, TEXTO_A_LOS_MS + 20);
  return true;
}
