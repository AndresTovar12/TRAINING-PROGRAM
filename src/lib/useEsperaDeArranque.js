import { useLayoutEffect, useState } from 'react';
import { cargaPuesta, esperaLaCarga } from './cargaDeArranque.js';

/**
 * Mientras esta pieza esté en pantalla (y `activa`), la pantalla azul del arranque no sale (`cargaDeArranque.js`). Devuelve si la pieza nació durante el
 * arranque: entonces la azul la tapa y no hace falta dibujar otra carga. Con la app ya abierta no hace nada.
 * `tope` (ms): después de eso la suelta aunque siga cargando, para que se vea lo que sí hay.
 */
export function useEsperaDeArranque(letrero, { activa = true, tope = 0 } = {}) {
  const [enArranque] = useState(cargaPuesta);
  useLayoutEffect(() => {
    if (!enArranque || !activa) return undefined;
    const suelta = esperaLaCarga(letrero);
    const id = tope ? setTimeout(suelta, tope) : null;
    return () => { clearTimeout(id); suelta(); };
  }, [enArranque, activa, letrero, tope]);
  return enArranque;
}
