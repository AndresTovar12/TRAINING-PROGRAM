import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { FONT } from '@/lib/theme';
import { MARGEN_DEL_FOCO, colocaLaTarjeta, desplazamientoParaVer, espacioLibre, huecoDe, recortaElHueco } from '@/lib/recorridos';
import { cajaQueSeDesliza, piezaDe, sirve } from '@/lib/recorridosPieza';
import PantallaCompleta from '@/components/PantallaCompleta';
import DibujoDelRecorrido from '@/components/DibujosDelRecorrido';
import './recorrido.css';

/* UN RECORRIDO GUIADO, estilo «Animada» (27 dic 2026; antes, 2 y 9 nov 2026). El foco cae sobre el botón real —borde blanco y azul, el resto oscuro— y una tarjeta con un pico lo
   explica. Es la única pantalla de recorridos de la app: la abre `lib/useRecorridoDePantalla.jsx`, con los pasos de `lib/recorridos.js`.
     · `pasos`: [{ pieza, buscar?, titulo, texto, dibujo }]. Una pieza que no existe, no se ve o está apagada se salta.
     · `franja` { arriba, abajo }: lo que tapan las barras fijas de esa pantalla, para acomodar entre ellas lo que hay que bajar a buscar.
     · El foco y la tarjeta viajan juntos. La tarjeta va debajo del botón, arriba o a un lado; si no cabe, se quita la animación. Nunca tapa el botón ni se sale.
     · Tocar el botón señalado también avanza (no lo oprime). Tocar lo oscuro no hace nada. En computadora, Esc cierra y el teclado se queda en la tarjeta.
   `alCerrar(visto)`: `true` si llegó al final o lo cerró con la X; `false` si no había nada que enseñar. */

const SALE_MS = 160;
const SIN_FRANJA = { arriba: 16, abajo: 16 };
const radioDe = (el) => {
  const texto = getComputedStyle(el).borderTopLeftRadius;
  const n = parseFloat(texto) || 0;
  return texto.includes('%') ? 999 : n || 12;
};

export default function RecorridoGuiado({ pasos: todos, franja = SIN_FRANJA, alCerrar }) {
  // Los pasos que sirven, en orden, tal como estaban al abrir: lo que pase detrás no cambia los textos a media explicación.
  const [pasos, setPasos] = useState(() => todos.filter((p) => sirve(piezaDe(p))));
  const [i, setI] = useState(0);
  const [geom, setGeom] = useState(null); // { hueco, tarjeta }
  const [sinDibujo, setSinDibujo] = useState(null); // el paso cuya tarjeta no cabía con su animación
  const [tope, setTope] = useState(null); // { pieza, alto }: letra enorme en una pantalla chica; el texto se desliza dentro de la tarjeta
  const [visible, setVisible] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const raiz = useRef(null);
  const seguro = useRef(null);
  const cuerpo = useRef(null);
  const principal = useRef(null);
  const acercado = useRef(null); // el paso al que ya se le acercó la pantalla (una sola vez)
  const deDonde = useRef(null); // el foco del teclado vuelve ahí al cerrar
  const cierre = useRef(alCerrar);
  useEffect(() => { cierre.current = alCerrar; });

  const paso = pasos[Math.min(i, pasos.length - 1)] ?? null;
  const ultimo = i >= pasos.length - 1;
  const conDibujo = !!paso?.dibujo && sinDibujo !== paso.pieza;
  const altoMaximo = tope && tope.pieza === paso?.pieza ? tope.alto : undefined;

  const cierra = useCallback((visto = true) => {
    setCerrando(true);
    setTimeout(() => cierre.current?.(visto), SALE_MS);
  }, []);
  const sigue = () => (ultimo ? cierra() : setI(i + 1));
  const regresa = () => setI(Math.max(0, i - 1));

  // Dónde cae el foco y dónde la tarjeta.
  const mide = useCallback(() => {
    const capa = raiz.current;
    if (!capa || !cuerpo.current || !paso) return;
    const pieza = piezaDe(paso);
    if (!sirve(pieza)) { setPasos((l) => l.filter((p) => p !== paso)); return; } // se fue a media vuelta: se salta
    const c = capa.getBoundingClientRect();
    const zonas = getComputedStyle(seguro.current);
    const pantalla = { w: c.width, h: c.height, arriba: parseFloat(zonas.paddingTop) || 0, abajo: parseFloat(zonas.paddingBottom) || 0 };
    const alto = cuerpo.current.offsetHeight;
    let r = pieza.getBoundingClientRect();
    const caja = cajaQueSeDesliza(pieza);
    if (caja !== false && acercado.current !== paso.pieza) {
      acercado.current = paso.pieza;
      const limites = { arriba: Math.max(pantalla.arriba, caja ? caja.getBoundingClientRect().top - c.top : 0) + franja.arriba, abajo: pantalla.h - pantalla.abajo - franja.abajo };
      const baja = desplazamientoParaVer({ rect: { top: r.top - c.top, bottom: r.bottom - c.top }, alto, pantalla, limites });
      if (baja) {
        if (caja) caja.scrollTop += baja;
        else { // sin pasarse del final de la página: el rebote del iPhone la deja más allá y desplaza lo fijo
          const tope = document.documentElement.scrollHeight - window.innerHeight;
          window.scrollBy(0, Math.max(-window.scrollY, Math.min(baja, tope - window.scrollY)));
        }
        r = pieza.getBoundingClientRect();
      }
      // Una lista que se desliza de lado (los filtros, los días).
      if (r.left < c.left || r.right > c.right) { pieza.scrollIntoView({ block: 'nearest', inline: 'nearest' }); r = pieza.getBoundingClientRect(); }
    }
    let hueco = huecoDe({ x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height }, pantalla, radioDe(pieza));
    let tarjeta = colocaLaTarjeta({ hueco, alto, pantalla });
    if (!tarjeta && conDibujo) { setSinDibujo(paso.pieza); return; } // sin la animación se vuelve a medir
    if (!tarjeta) {
      hueco = recortaElHueco({ hueco, alto, pantalla });
      tarjeta = colocaLaTarjeta({ hueco, alto, pantalla });
      const libre = espacioLibre({ hueco, pantalla });
      if (!tarjeta && altoMaximo === undefined && libre >= 150) { setTope({ pieza: paso.pieza, alto: libre }); return; } // con ese tope se vuelve a medir
      tarjeta ??= { left: 16, top: Math.max(pantalla.arriba + 14, pantalla.h - pantalla.abajo - 14 - alto), lado: null, pico: 0, ancho: Math.min(350, pantalla.w - 32) };
    }
    // Solo se vuelve a dibujar si algo cambió de verdad (mientras se sigue a la pieza casi todos los cuadros son iguales).
    const clave = [alto, hueco.x, hueco.y, hueco.w, hueco.h, tarjeta.left, tarjeta.top].map((n) => Math.round(n * 2)).join(',');
    setGeom((g) => (g?.clave === clave ? g : { clave, hueco, tarjeta }));
  }, [paso, conDibujo, altoMaximo, franja.arriba, franja.abajo]);

  useLayoutEffect(() => { mide(); }, [mide]);

  // Entra cuando ya sabe dónde: primero se coloca sin moverse y luego aparece desde el botón.
  const colocado = !!geom;
  useEffect(() => {
    if (!colocado) return undefined;
    let b = 0;
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setVisible(true)); });
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
  }, [colocado]);

  // El foco del teclado y de VoiceOver, en el botón de seguir.
  useEffect(() => {
    deDonde.current = document.activeElement;
    return () => { const antes = deDonde.current; if (antes?.isConnected) antes.focus?.({ preventScroll: true }); };
  }, []);
  const pieza = paso?.pieza;
  useEffect(() => { if (visible && pieza) principal.current?.focus({ preventScroll: true }); }, [visible, pieza]);

  // Al girar, al cambiar de tamaño o si la pantalla de atrás se mueve; y un rato después de llegar a un paso se sigue a la pieza cuadro por cuadro.
  useEffect(() => {
    if (!paso) return undefined;
    const otraVez = () => { acercado.current = null; mide(); };
    window.addEventListener('resize', otraVez);
    window.addEventListener('scroll', mide, { passive: true, capture: true });
    const ojo = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mide);
    const el = piezaDe(paso);
    if (el) ojo?.observe(el);
    if (cuerpo.current) ojo?.observe(cuerpo.current);
    let cuadro = 0;
    const desde = performance.now();
    const sigueLa = (ahora) => { mide(); if (ahora - desde < 800) cuadro = requestAnimationFrame(sigueLa); };
    cuadro = requestAnimationFrame(sigueLa);
    return () => { cancelAnimationFrame(cuadro); window.removeEventListener('resize', otraVez); window.removeEventListener('scroll', mide, { capture: true }); ojo?.disconnect(); };
  }, [mide, paso]);

  // Nada pasa por debajo: ni dedos que arrastran la página ni la rueda. Esc cierra; Tab no se sale de la tarjeta.
  useEffect(() => {
    const capa = raiz.current;
    if (!capa) return undefined;
    // Solo se desliza el texto de la tarjeta, cuando no cabe entero.
    const quieto = (e) => { const t = e.target.closest?.('.rg-texto'); if (!t || t.scrollHeight <= t.clientHeight + 1) e.preventDefault(); };
    capa.addEventListener('touchmove', quieto, { passive: false });
    capa.addEventListener('wheel', quieto, { passive: false });
    const teclas = (e) => {
      capa.dataset.teclado = ''; // el aro del foco, solo para quien usa el teclado (al abrir, el foco llega solo al botón)
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cierra(); return; }
      if (e.key !== 'Tab') return;
      const botones = [...(cuerpo.current?.querySelectorAll('button') ?? [])];
      const k = botones.indexOf(document.activeElement);
      const siguiente = e.shiftKey ? botones[(k <= 0 ? botones.length : k) - 1] : botones[(k + 1) % botones.length];
      e.preventDefault();
      siguiente?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', teclas, true);
    return () => { capa.removeEventListener('touchmove', quieto); capa.removeEventListener('wheel', quieto); document.removeEventListener('keydown', teclas, true); };
  }, [cierra]);

  // Ya no queda ninguna pieza: no hay nada que enseñar.
  const vacio = pasos.length === 0;
  useEffect(() => { if (vacio) cierre.current?.(false); }, [vacio]);
  if (vacio || !paso) return null;

  const { hueco, tarjeta } = geom ?? {};
  const aLoAncho = tarjeta?.lado === 'abajo' || tarjeta?.lado === 'arriba';
  const origen = !tarjeta ? '50% 50%' : tarjeta.lado === 'abajo' ? `${tarjeta.pico}px 0` : tarjeta.lado === 'arriba' ? `${tarjeta.pico}px 100%` : tarjeta.lado === 'izquierda' ? `100% ${tarjeta.pico}px` : `0 ${tarjeta.pico}px`;
  const pico = { abajo: { left: tarjeta?.pico - 8, top: -6 }, arriba: { left: tarjeta?.pico - 8, bottom: -6 }, izquierda: { top: tarjeta?.pico - 8, right: -6 }, derecha: { top: tarjeta?.pico - 8, left: -6 } }[tarjeta?.lado];
  return createPortal(
    <PantallaCompleta
      capa="ventana" zonas="ninguna" ref={raiz} className="rg" data-recorrido-guiado data-map-overlay {...(visible && !cerrando ? null : { 'data-oculto': '' })} {...(visible ? null : { 'data-quieto': '' })}
      style={{ overflow: 'hidden', touchAction: 'none', fontFamily: FONT }}
    >
      <div ref={seguro} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, paddingTop: 'var(--zona-arriba)', paddingBottom: 'var(--zona-abajo)', visibility: 'hidden' }} />
      {hueco && (
        <>
          <div aria-hidden="true" className="rg-foco" style={{ width: hueco.w, height: hueco.h, borderRadius: hueco.radio, transform: `translate(${hueco.x}px, ${hueco.y}px)` }} />
          <button
            type="button" tabIndex={-1} aria-hidden="true" className="rg-toca" data-toca-la-pieza onClick={sigue}
            style={{ left: hueco.x + MARGEN_DEL_FOCO, top: hueco.y + MARGEN_DEL_FOCO, width: hueco.w - MARGEN_DEL_FOCO * 2, height: hueco.h - MARGEN_DEL_FOCO * 2 }}
          />
        </>
      )}
      <div className="rg-tarjeta" style={{ width: tarjeta?.ancho ?? 'min(350px, calc(100% - 32px))', transform: tarjeta ? `translate(${tarjeta.left}px, ${tarjeta.top}px)` : 'none' }}>
        <div ref={cuerpo} className="rg-cuerpo" role="dialog" aria-modal="true" aria-labelledby="recorrido-titulo" aria-describedby="recorrido-texto" style={{ transformOrigin: origen, maxHeight: altoMaximo }}>
          {pico && <i key={aLoAncho ? 'ancho' : 'alto'} aria-hidden="true" className="rg-pico" style={pico} />}
          <div className="rg-avance">
            {pasos.map((p, k) => <i key={p.pieza} aria-hidden="true" {...(k <= i ? { 'data-si': '' } : null)} />)}
            <button type="button" className="rg-x" aria-label="Cerrar el recorrido" onClick={() => cierra()}><X size={17} strokeWidth={2.4} /></button>
          </div>
          <div key={paso.pieza} className="rg-texto" aria-live="polite">
            {conDibujo && <DibujoDelRecorrido dibujo={paso.dibujo} />}
            <h2 id="recorrido-titulo">{paso.titulo}</h2>
            <p id="recorrido-texto">{paso.texto}</p>
          </div>
          <div className="rg-botones">
            {i > 0 && <button type="button" className="rg-boton rg-regresa" aria-label="Paso anterior" onClick={regresa}><ArrowLeft size={18} /></button>}
            <button ref={principal} type="button" className="rg-boton rg-sigue" onClick={sigue}>{ultimo ? 'Entendido' : 'Siguiente'}</button>
          </div>
        </div>
      </div>
    </PantallaCompleta>,
    document.body,
  );
}
