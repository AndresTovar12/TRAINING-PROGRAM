import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/* EL CARRUSEL DE SEMANAS (Andrés, 16 oct 2026: «da la impresión de que se puede deslizar… el deslizamiento no acompaña el dedo»). Lo usan la tira de días de Home
   (`TiraDeSemana`), la de «Entrenar» (`TiraDeEntrenar`) y la fila de días de «Entrenos y métricas» (`Entrenos.jsx`, 12 dic 2026): una página por semana, del ancho de la caja. El desplazamiento es el NATIVO del
   teléfono: sigue al dedo, con inercia y con el «imán» que la deja en una semana entera. Al quedarse quieta en otra página avisa con `alCambiar(n)`; si la página cambia
   desde fuera («Volver a hoy», las flechas, el calendario), va a ella con animación. Tocar un día no se confunde con deslizar: si el dedo arrastró, el teléfono no manda el toque.

     cuantas        cuántas páginas.              pagina      la que se mira (0 = la primera de la izquierda).
     alCambiar(n)   se quedó quieta en la `n`.    dibuja(n)   lo de adentro de la página `n`.
     etiqueta(n)    cómo se llama esa página para quien usa lector de pantalla.
     hueco          px entre una semana y la otra (solo se ve al deslizar).
     cerca          con muchas semanas: dibuja solo las `cerca` de cada lado de la que se ve; las demás son espacio vacío. Se va moviendo al deslizar, antes de llegar.
     sombra         px de aire abajo para la sombra del día elegido (la caja la cortaría); no mueve lo que sigue.
     estiloPagina   cómo acomoda sus días cada página. */
const QUIETA_MS = 90;

export default function CarruselDeSemanas({ cuantas, pagina, alCambiar, dibuja, etiqueta, etiquetaGeneral, hueco = 0, sombra = 0, cerca = Infinity, estiloPagina }) {
  const caja = useRef(null);
  const reloj = useRef(null);
  const conDedo = useRef(false);
  const colocada = useRef(false);
  const ahora = useRef({ pagina, alCambiar });
  const [vista, setVista] = useState(pagina); // la página más cercana ahora mismo, también a medio deslizar
  useLayoutEffect(() => { ahora.current = { pagina, alCambiar }; });

  // El ancho de una página con sus decimales: con muchas semanas, redondearlo las iría corriendo.
  const ancho = () => (caja.current ? caja.current.scrollWidth / cuantas : 0);

  // Al aparecer (y si cambia el ancho: girar el teléfono) se coloca en su página, sin animación.
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    let antes = 0;
    const coloca = () => {
      if (!el.clientWidth || el.clientWidth === antes) return;
      antes = el.clientWidth;
      el.scrollTo({ left: ahora.current.pagina * (el.scrollWidth / cuantas), behavior: 'instant' });
      colocada.current = true;
    };
    coloca();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(coloca);
    ro?.observe(el);
    return () => { ro?.disconnect(); clearTimeout(reloj.current); };
  }, [cuantas]);

  // Si la página cambia desde fuera, va a ella.
  useEffect(() => {
    const el = caja.current;
    const w = ancho();
    if (!el || !w || !colocada.current) return;
    const destino = pagina * w;
    if (Math.abs(el.scrollLeft - destino) <= 2) return;
    // Un salto largo (del calendario) empieza cerca, para no pasar por semanas que todavía no se dibujan.
    const lejos = (destino - el.scrollLeft) / w;
    if (Math.abs(lejos) > cerca) {
      setVista(pagina); // que la de destino ya esté dibujada al llegar
      el.scrollTo({ left: destino - Math.sign(lejos) * (cerca - 1) * w, behavior: 'instant' });
    }
    el.scrollTo({ left: destino, behavior: 'smooth' });
    // `ancho` se lee al momento; solo importa cuándo cambia la página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagina, cuantas]);

  // Cuando deja de moverse (y el dedo ya no está encima: si se detiene a la mitad sin soltar, todavía no elige), ¿en qué semana quedó?
  const espera = () => {
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => {
      const el = caja.current;
      const w = ancho();
      if (!el || !w || conDedo.current) return;
      const n = Math.min(cuantas - 1, Math.max(0, Math.round(el.scrollLeft / w)));
      if (n !== ahora.current.pagina) ahora.current.alCambiar?.(n);
    }, QUIETA_MS);
  };
  const alMover = () => {
    const w = ancho();
    if (w && cerca !== Infinity) setVista(Math.min(cuantas - 1, Math.max(0, Math.round(caja.current.scrollLeft / w))));
    espera();
  };
  const suelta = (e) => { if (!e.touches?.length) { conDedo.current = false; espera(); } };

  return (
    <div
      ref={caja} onScroll={alMover} onTouchStart={() => { conDedo.current = true; }} onTouchEnd={suelta} onTouchCancel={suelta} className="sin-barra" aria-label={etiquetaGeneral}
      style={{
        display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', overscrollBehaviorX: 'contain', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none',
        ...(hueco || sombra ? { margin: `0 ${-hueco / 2}px ${-sombra}px`, paddingBottom: sombra } : null),
      }}
    >
      {Array.from({ length: cuantas }, (_, n) => {
        const seDibuja = Math.abs(n - vista) <= cerca || Math.abs(n - pagina) <= 1;
        return (
          <div
            key={n} role={seDibuja ? 'group' : undefined} aria-label={seDibuja ? etiqueta?.(n) : undefined}
            style={{ flex: '0 0 100%', minWidth: 0, boxSizing: 'border-box', scrollSnapAlign: 'start', scrollSnapStop: 'always', ...(hueco ? { padding: `0 ${hueco / 2}px` } : null), ...estiloPagina }}
          >
            {seDibuja ? dibuja(n) : null}
          </div>
        );
      })}
    </div>
  );
}
