/* LAS ZONAS DEL iPHONE EN PÍXELES (errores visuales, 3 dic 2026).

   `--zona-arriba` y `--zona-abajo` (index.css) sirven para el CSS. Quien coloca algo a mano con números (una lista desplegable que decide si cabe
   abajo o arriba) necesita esos mismos valores en píxeles. Una sonda invisible los lee una vez por llamada: así sale lo mismo que el CSS, también con
   el teclado abierto (`--zona-abajo` vale 0). */

let sonda = null;

export function zonasEnPx() {
  if (typeof document === 'undefined' || !document.body) return { arriba: 0, abajo: 0 };
  if (!sonda || !sonda.isConnected) {
    sonda = document.createElement('div');
    sonda.setAttribute('aria-hidden', 'true');
    Object.assign(sonda.style, {
      position: 'absolute', top: '0', left: '0', width: '0', height: '0', visibility: 'hidden', pointerEvents: 'none',
      paddingTop: 'var(--zona-arriba)', paddingBottom: 'var(--zona-abajo)',
    });
    document.body.appendChild(sonda);
  }
  const estilo = getComputedStyle(sonda);
  return { arriba: parseFloat(estilo.paddingTop) || 0, abajo: parseFloat(estilo.paddingBottom) || 0 };
}

/** Lo que se ve AHORA de la pantalla, de arriba a abajo, sin las zonas del iPhone ni el teclado (`visualViewport`). */
export function franjaVisible(margen = 8) {
  const { arriba, abajo } = zonasEnPx();
  const vista = typeof window !== 'undefined' ? window.visualViewport : null;
  const inicio = vista ? vista.offsetTop : 0;
  const alto = vista ? vista.height : (typeof window !== 'undefined' ? window.innerHeight : 0);
  return { techo: inicio + arriba + margen, piso: inicio + alto - abajo - margen };
}
