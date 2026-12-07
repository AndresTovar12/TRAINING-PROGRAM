/* LA HOJA QUE BAJA CON EL DEDO (7 dic 2026). Salió de `HojaDeStickers` (bajaInicia / bajaMueve / bajaTermina) para usarla también en el editor de foto
   (`EditorDeCarrete`), cuya hoja de stickers solo se cerraba tocando el velo o con «Listo».

   Cómo se siente: la hoja sigue al dedo píxel por píxel (sin transición, `translateY` directo en el elemento); hacia arriba se resiste; el velo se aclara
   mientras baja. Al soltar: más de 120 px o rápido (> 0.11 px/ms) cierra con la curva de la hoja; si no, regresa.
   Al terminar el gesto (cierre o regreso) se devuelven los estilos que la hoja traía antes del gesto: la hoja la mueve React, y si se quedara la
   transición puesta a mano, al volver a abrirla ya no usaría la suya.
   Lo puro se prueba en `scripts/prueba-arrastre-de-hoja.mjs`. */
import { useEffect, useRef } from 'react';

export const UMBRAL_PX = 120;
export const VELOCIDAD = 0.11;

/** Hacia abajo, lo que bajó el dedo; hacia arriba, con resistencia (nunca más de 60 px). */
export const resiste = (dy) => (dy < 0 ? -(Math.abs(dy) * 60) / (60 + Math.abs(dy)) : dy);
/** ¿Al soltar se cierra? */
export const cierraAlSoltar = (dy, v) => dy > UMBRAL_PX || v > VELOCIDAD;
/** La opacidad del velo con la hoja `dy` px abajo (`alto`: lo que mide la hoja). */
export const opacidadDelVelo = (dy, alto) => Math.max(0, 1 - Math.max(0, dy) / ((alto || 600) * 0.9));

/**
 * El arrastre de una hoja. `hojaRef` / `veloRef`: los elementos. `alCerrar`: lo que la cierra (React la baja). `curva`: la de la hoja.
 * `cerrada`: el `transform` con que se ve cerrada (para la animación de salida). Devuelve:
 *   `zona`: los manejadores para la rayita y la parte de arriba (`onPointerDown`…; esa zona lleva `touchAction: 'none'`).
 *   `empieza(y)`, `mueve(y)`, `suelta()`: lo mismo con coordenadas, para otra fuente (la rejilla hasta arriba).
 *   `activo()`: si hay un arrastre en curso.
 */
export function useArrastreDeHoja({ hojaRef, veloRef, alCerrar, curva, cerrada = 'translateY(105%)' }) {
  const d = useRef(null);
  const cierra = useRef(alCerrar);
  useEffect(() => { cierra.current = alCerrar; });

  const empieza = (y, id = 'dedo') => {
    const h = hojaRef.current;
    if (!h || d.current) return false; // un segundo dedo se ignora
    d.current = {
      y0: y, t: performance.now(), dy: 0, v: 0, id,
      antes: { transform: h.style.transform, transition: h.style.transition, velo: veloRef?.current?.style.opacity ?? '' },
    };
    h.style.transition = 'none';
    return true;
  };
  const mueve = (y) => {
    const a = d.current;
    const h = hojaRef.current;
    if (!a || !h) return;
    const ahora = performance.now();
    const dy = resiste(y - a.y0);
    a.v = (dy - a.dy) / Math.max(1, ahora - a.t);
    a.t = ahora;
    a.dy = dy;
    h.style.transform = `translateY(${dy.toFixed(1)}px)`;
    if (veloRef?.current) veloRef.current.style.opacity = String(opacidadDelVelo(dy, h.offsetHeight));
  };
  const suelta = () => {
    const a = d.current;
    const h = hojaRef.current;
    d.current = null;
    if (!a || !h) return;
    const devuelve = (ms) => setTimeout(() => {
      // Lo que traía antes del gesto: React vuelve a mandar en la hoja.
      if (!d.current) h.style.transition = a.antes.transition;
    }, ms);
    if (veloRef?.current) veloRef.current.style.opacity = a.antes.velo;
    if (cierraAlSoltar(a.dy, a.v)) {
      h.style.transition = `transform .25s ${curva}`;
      h.style.transform = cerrada;
      cierra.current?.();
      devuelve(270);
      return;
    }
    h.style.transition = `transform .4s ${curva}`;
    h.style.transform = a.antes.transform;
    devuelve(420);
  };

  const zona = {
    onPointerDown: (ev) => {
      if (ev.target.closest('button')) return;
      if (empieza(ev.clientY, ev.pointerId)) ev.currentTarget.setPointerCapture?.(ev.pointerId);
    },
    onPointerMove: (ev) => { if (d.current?.id === ev.pointerId) mueve(ev.clientY); },
    onPointerUp: (ev) => { if (d.current?.id === ev.pointerId) suelta(); },
    onPointerCancel: (ev) => { if (d.current?.id === ev.pointerId) suelta(); },
  };
  return { zona, empieza, mueve, suelta, activo: () => !!d.current };
}
