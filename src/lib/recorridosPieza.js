/* LAS PIEZAS QUE SEÑALA UN RECORRIDO (27 dic 2026): encontrarlas en la pantalla y saber si sirven. */

/** La pieza de un paso: la que devuelva `buscar()`, o la marcada con `data-recorrido`. Puede haber dos con la misma marca (teléfono y computadora): la que se ve. */
export function piezaDe(paso) {
  if (paso.buscar) return paso.buscar() ?? null;
  const todas = [...document.querySelectorAll(`[data-recorrido="${paso.pieza}"]`)];
  return todas.find(seDibuja) ?? null;
}

function seDibuja(el) {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  return typeof el.checkVisibility === 'function' ? el.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true }) : getComputedStyle(el).visibility !== 'hidden';
}

/** Una pieza sirve si existe, se dibuja y no está apagada. */
export const sirve = (el) => !!el && seDibuja(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true';

/** ¿Algo tapa la pieza? Solo se puede saber de lo que está dentro de la pantalla; una que hay que bajar a buscar no cuenta como tapada. */
function tapada(el) {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2; const y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return false;
  const arriba = document.elementFromPoint(x, y);
  // Una pestaña lleva su letrero encima, como hermana: cuenta como ella misma.
  return !!arriba && !el.contains(arriba) && !arriba.contains(el) && !el.parentElement?.contains(arriba);
}

/** La firma de una pantalla lista (qué piezas y dónde), o `''` si tiene menos de dos o hay algo encima. Dos firmas iguales seguidas: ya está quieta. */
export function estaListo(pasos) {
  const piezas = pasos.map(piezaDe).filter(sirve);
  if (piezas.length < 2 || piezas.every(tapada)) return '';
  if (piezas.some((p) => p.getBoundingClientRect().top < window.innerHeight * 0.75 && tapada(p) && !p.closest('[data-barra-de-la-app]'))) return '';
  return piezas.map((p) => { const r = p.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); }).join(';');
}

/** La caja que se desliza y tiene a la pieza adentro: `null` si es la página; `false` si la pieza está fija en la pantalla (una barra, un botón flotante). */
export function cajaQueSeDesliza(el) {
  for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    const e = getComputedStyle(n);
    if (n !== el && /(auto|scroll)/.test(e.overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
    if (e.position === 'fixed') return false;
  }
  return null;
}

/** ¿Hay un aviso a la vista («Guardado», «No se guardó. Reintentar»)? Los pinta `AvisoPasajero`. */
export const hayAviso = () => !!document.querySelector('[data-aviso]');
