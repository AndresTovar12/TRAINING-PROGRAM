/**
 * EL ACOMODO DE UN PASO DEL ENTRENO (Andrés, 30 oct 2026: «que la aplicación solita detecte cuánto espacio se necesita para mostrar todos los datos y se
 * acomode todo de tal forma que se vea todo correctamente»). Prototipo aprobado: docs/maquetas/2026-10-30-entreno-que-se-acomoda.src.html.
 *
 * Se mide el alto que queda entre la barra de arriba y la de abajo y se reparte, en este orden:
 *   1. Dónde va el video: uno de pie, al lado de la serie y las cifras (los videos de pie dejan aire a los lados); si no cabe, arriba. Acostado, arriba.
 *   2. Con la letra normal, el video crece hasta llenar o hasta su tope.
 *   3. Si aún sobra, TODO crece junto (`--k` hasta 1.8): nombre, serie, cifras y la nota del coach. Sin video, luego el bloque de la
 *      serie y las cifras crece de alto (`--vh`) hasta llenar.
 *   4. Lo poco que quede se reparte entre los huecos (`--extra`, hasta 20 px).
 * Si falta, al revés: la letra baja hasta 0.74 con el video en su mínimo; luego el video se hace chico (72 px) y, al final, la nota se corta a 3 renglones
 * con «Ver la nota completa» (`data-corta`). «Cabe» es no pasarse de alto Y que nada marcado `.pa-nocorta` se corte de lado («Serie 4 de 5»).
 *
 * Todo se hace sobre el DOM, sin volver a dibujar con React: se cambian variables de CSS (`--k`, `--vh`, `--extra`, `--ancho`) y `data-modo`, y se mide.
 * Las reglas de cómo se ve cada modo están en `index.css` (`.pa`). `scroll`: el contenedor que se desplaza (su alto es el espacio); `pa`: el paso.
 * La forma del video la dice su tarjeta en `data-aspecto` (ancho / alto).
 */
import { cabenBien, medidasDeCirculos } from './circulosDeSeries.js';

/*
 * SEGUNDA VUELTA (2 dic 2026, «ARREGLOS AL ENTRENAR»): Andrés lo midió en tres iPhone y con video de pie los círculos de la serie se salían de su tarjeta
 * angosta, y en los iPhone grandes quedaba un hueco abajo. Ahora:
 *   · «Cabe» también es que los círculos de la serie quepan BIEN (26 o 22 pt × `--k`, ver `lib/circulosDeSeries.js`) en el ancho real de su tarjeta.
 *   · Se prueban TODOS los acomodos y gana el que deja el video más grande, en el orden de la sección C: si el mejor deja los círculos bien, ese; si no, el
 *     mejor donde sí queden bien, solo si su video es al menos el 85 % del otro; si tampoco, el mejor y los círculos se achican (puntos, barra).
 *   · La letra crece hasta 1.8 también con video, y lo que sobre lo toman las tarjetas (`--dh`): nunca queda hueco abajo.
 *   · Al terminar avisa (`pa-acomodado`) para que los círculos se vuelvan a medir.
 */
export function acomodaPaso(scroll, pa) {
  if (!scroll || !pa) return null;
  const estilo = getComputedStyle(scroll);
  const H = scroll.clientHeight - parseFloat(estilo.paddingTop || 0) - parseFloat(estilo.paddingBottom || 0);
  // El ancho del CONTENIDO: `clientWidth` cuenta el margen de los lados (18 + 18) y un video acostado salía 36 px más ancho que las tarjetas (2 dic 2026).
  const estiloPa = getComputedStyle(pa);
  const W = pa.clientWidth - parseFloat(estiloPa.paddingLeft || 0) - parseFloat(estiloPa.paddingRight || 0);
  if (H <= 0 || W <= 0) return null;
  pa.style.setProperty('--ancho', `${W}px`);
  const caja = pa.querySelector('[data-aspecto]');
  const aspecto = caja ? Number(caja.dataset.aspecto) || 0.8 : 0;
  const hayVideo = !!pa.querySelector('.pa-vid');
  const dePie = aspecto > 0 && aspecto < 0.9;
  /* En una bi-serie o más (`data-par`), el video siempre ARRIBA (2 dic 2026): así los dos ejercicios tienen el mismo acomodo (en su video, Back Squat salía
     con el video al lado y Bench Press arriba, y el cambio brincaba), y la lista A/B tiene el ancho para sus nombres. */
  const conPar = pa.dataset.par === '1';
  const modos = !hayVideo ? ['sin'] : dePie && !conPar ? ['lado', 'arriba'] : ['arriba'];
  const conVideo = (modo) => modo === 'lado' || modo === 'arriba';
  const vmin = !hayVideo ? 0 : dePie ? 170 : 110;
  const vmax = (modo) => (modo === 'lado' ? Math.min((W * 0.62) / aspecto, H * 0.7) : dePie ? H * 0.62 : Math.min(W / (aspecto || 1.6), H * 0.5));

  const pon = (k, modo, vh, extra = 0, corta = false, dh = 0) => {
    pa.dataset.modo = modo;
    pa.dataset.corta = corta ? '1' : '0';
    pa.style.setProperty('--k', String(k));
    pa.style.setProperty('--vh', `${vh}px`);
    pa.style.setProperty('--extra', `${extra}px`);
    pa.style.setProperty('--dh', `${dh}px`);
  };
  // Los círculos de la serie caben bien (26 o 22 pt × k) en el ancho que de verdad les toca.
  const circulosBien = (k) => [...pa.querySelectorAll('.eqv[data-de]')].every((e) => cabenBien(e.clientWidth, Number(e.dataset.de), k));
  // Qué tan bien quedan los círculos (el tamaño base más chico de la pantalla; 0 = barra). Crecer la letra no debe dejarlos peor que con la letra normal.
  // Los renglones del nombre: crecer la letra no debe partirlo en más de 2 (o en más de los que ya tenía con la letra normal). En su iPhone, «Dumbbell
  // Shoulder Press» salía en 3 renglones enormes.
  const tit = pa.querySelector('.pa-tit');
  const renglones = () => {
    if (!tit) return 1;
    const alto = parseFloat(getComputedStyle(tit).lineHeight) || 1;
    return Math.round(tit.getBoundingClientRect().height / alto);
  };
  const nivel = (k) => Math.min(99, ...[...pa.querySelectorAll('.eqv[data-de]')].map((e) => {
    const de = Number(e.dataset.de);
    if (de > 12) return 99;
    return medidasDeCirculos(e.clientWidth, de, k)?.base ?? 0;
  }));
  const cabe = (estricto, k) => scroll.scrollHeight <= scroll.clientHeight + 0.5
    && [...pa.querySelectorAll('.pa-nocorta')].every((e) => e.scrollWidth <= e.clientWidth + 1)
    && (!estricto || circulosBien(k));
  const prueba = (estricto) => (k, modo, vh, extra = 0, corta = false, dh = 0) => { pon(k, modo, vh, extra, corta, dh); return cabe(estricto, k); };
  // El más grande que cabe, por mitades (`ok(lo)` ya se sabe verdadero).
  const maximo = (lo, hi, ok, vueltas = 10) => {
    for (let i = 0; i < vueltas && hi - lo > 0.01; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    return lo;
  };

  // Un acomodo con la letra normal o más: el video tan grande como quepa, luego la letra, el aire y, al final, las tarjetas toman lo que sobre.
  const evalua = (modo, estricto) => {
    const ok = prueba(estricto);
    const v0 = conVideo(modo) ? vmin : 0;
    if (!ok(1, modo, v0)) return null;
    const vh = conVideo(modo) ? maximo(vmin, Math.max(vmin, vmax(modo)), (v) => ok(1, modo, v)) : 0;
    pon(1, modo, vh);
    const nivel0 = nivel(1);
    const tope = Math.max(2, renglones());
    const crece = (x) => nivel(x) >= nivel0 && renglones() <= tope;
    const k = maximo(1, 1.8, (x) => ok(x, modo, vh) && crece(x));
    // Sin video, lo elástico es el bloque de la serie y las cifras: crece de alto (`--vh` es su alto mínimo) hasta llenar.
    const vhFinal = modo === 'sin' ? maximo(0, H, (v) => ok(k, modo, v)) : vh;
    const extra = maximo(0, 20, (e) => ok(k, modo, vhFinal, e), 7);
    const dh = conVideo(modo) ? maximo(0, H, (d) => ok(k, modo, vhFinal, extra, false, d)) : 0;
    // Lo que se acomodó después (alto de las tarjetas, aire) puede cambiar los anchos: si los círculos quedaron peor, la letra baja hasta que no.
    pon(k, modo, vhFinal, extra, false, dh);
    if (crece(k)) return { modo, vh: vhFinal, k, extra, corta: false, dh };
    const kFinal = maximo(1, k, (x) => ok(x, modo, vhFinal, extra, false, dh) && crece(x));
    // Con la letra más chica sobra un poco: lo vuelven a tomar las tarjetas (nunca hueco abajo).
    const vh2 = modo === 'sin' ? maximo(vhFinal, H, (v) => ok(kFinal, modo, v, extra)) : vhFinal;
    const dh2 = conVideo(modo) ? maximo(dh, H, (d) => ok(kFinal, modo, vh2, extra, false, d)) : 0;
    return { modo, vh: vh2, k: kFinal, extra, corta: false, dh: dh2 };
  };
  const conMasVideo = (lista) => lista.filter(Boolean).reduce((m, x) => (!m || x.vh > m.vh ? x : m), null);

  let r = null;
  const sueltos = modos.map((modo) => evalua(modo, false));
  const mejor = conMasVideo(sueltos);
  if (mejor) {
    pon(mejor.k, mejor.modo, mejor.vh, mejor.extra, false, mejor.dh);
    if (circulosBien(mejor.k)) r = mejor;
    else {
      // Los círculos no caben bien donde gana el video: otro acomodo donde sí, solo si el video queda al menos al 85 %.
      const bien = conMasVideo(modos.map((modo) => evalua(modo, true)));
      r = bien && (!conVideo(mejor.modo) || bien.vh >= 0.85 * mejor.vh) ? bien : mejor;
    }
  }
  if (!r) {
    const ok = prueba(false);
    for (const modo of modos) {
      const v0 = conVideo(modo) ? vmin : 0;
      if (!ok(0.74, modo, v0)) continue;
      const k = maximo(0.74, 1, (x) => ok(x, modo, v0));
      if (!r || k > r.k) r = { modo, vh: v0, k, extra: 0, corta: false, dh: 0 };
    }
    if (r && conVideo(r.modo)) r.vh = maximo(vmin, Math.max(vmin, vmax(r.modo)), (v) => ok(r.k, r.modo, v));
  }
  if (!r) {
    // Ni con la letra mínima: el video chico arriba y, si aún no cabe, la nota cortada. Si ni así, se desplaza (nunca se esconde nada).
    const ok = prueba(false);
    const modo = hayVideo ? 'arriba' : 'sin';
    const vh = hayVideo ? 72 : 0;
    if (ok(0.74, modo, vh)) r = { modo, vh, k: maximo(0.74, 1, (x) => ok(x, modo, vh)), extra: 0, corta: false, dh: 0 };
    else r = { modo, vh, k: 0.74, extra: 0, corta: true, dh: 0 };
  }
  pon(r.k, r.modo, r.vh, r.extra, r.corta, r.dh);
  // Última revisión: lo elegido tiene que caber de verdad (las medidas no siempre suben parejo con la letra). Si no, baja la letra hasta que quepa.
  if (!r.corta && !cabe(false, r.k)) {
    const ok = prueba(false);
    // Primero ceden las tarjetas (su alto de relleno); solo si no basta, la letra.
    if (r.modo === 'sin' && ok(r.k, r.modo, 0, r.extra)) r = { ...r, vh: maximo(0, r.vh, (v) => ok(r.k, r.modo, v, r.extra)) };
    else if (conVideo(r.modo) && ok(r.k, r.modo, r.vh, r.extra, false, 0)) r = { ...r, dh: maximo(0, r.dh, (dd) => ok(r.k, r.modo, r.vh, r.extra, false, dd)) };
    const k = ok(r.k, r.modo, r.vh, r.extra, false, r.dh) ? r.k : maximo(0.74, r.k, (x) => ok(x, r.modo, r.vh, r.extra, false, r.dh));
    r = ok(k, r.modo, r.vh, r.extra, false, r.dh) ? { ...r, k } : { ...r, k: 0.74, extra: 0, dh: 0, corta: true };
    pon(r.k, r.modo, r.vh, r.extra, r.corta, r.dh);
  }
  // Los círculos se vuelven a medir con el ancho y la letra finales.
  window.dispatchEvent(new CustomEvent('pa-acomodado'));
  return r;
}

/**
 * EL MISMO REACOMODO PARA LAS OTRAS PANTALLAS CON CÍRCULOS (2 dic 2026; empieza por la del teléfono en el piso, `PasoDeLejos`): el video tan grande como
 * quepa (`--vh`, de `vmin` a `vmax`), luego TODO crece junto (`--k` hasta 1.8) hasta llenar el alto; si falta, la letra baja hasta 0.8. «Cabe» es lo
 * mismo que en Gym: no pasarse de alto, que nada `.pa-nocorta` se corte de lado y que los círculos quepan bien (si no, se achican solos).
 */
export function acomodaPantalla(scroll, raiz, { vmin = 0, vmax = 0 } = {}) {
  if (!scroll || !raiz || scroll.clientHeight <= 0) return null;
  const pon = (k, vh) => { raiz.style.setProperty('--k', String(k)); raiz.style.setProperty('--vh', `${vh}px`); };
  const cabe = () => scroll.scrollHeight <= scroll.clientHeight + 0.5
    && [...raiz.querySelectorAll('.pa-nocorta')].every((e) => e.scrollWidth <= e.clientWidth + 1);
  const ok = (k, vh) => { pon(k, vh); return cabe(); };
  const maximo = (lo, hi, f, vueltas = 10) => {
    for (let i = 0; i < vueltas && hi - lo > 0.01; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; }
    return lo;
  };
  let r;
  if (ok(1, vmin)) {
    const vh = vmax > vmin ? maximo(vmin, vmax, (v) => ok(1, v)) : vmin;
    r = { k: maximo(1, 1.8, (x) => ok(x, vh)), vh };
  } else {
    r = { k: ok(0.8, vmin) ? maximo(0.8, 1, (x) => ok(x, vmin)) : 0.8, vh: vmin };
  }
  pon(r.k, r.vh);
  window.dispatchEvent(new CustomEvent('pa-acomodado'));
  return r;
}
