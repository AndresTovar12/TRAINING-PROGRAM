/* LOS BOTONES DE LA PANTALLA DEL TRAMO (auditoría del 4 dic 2026, falla 1). Puro, para probarse: `scripts/prueba-botones-del-tramo.mjs`.

   La regla: ningún botón visible se queda sin hacer nada, y toda pausa se quita desde la misma pantalla, haya o no hoja de opciones. Antes, «Pausar»
   pausaba y abría la hoja; sin hoja (los lapsos del Set con reloj) el atleta quedaba «En pausa» con un «Pausar» que ya no hacía nada.

   Devuelve `{ aparte, grande }`: `aparte` es el botón chico de la izquierda (o `null`) y `grande` el principal. Cada uno `{ texto, accion }`, con `accion`:
     'empezar' · 'cancelar' (la cuenta 3, 2, 1) · 'seguirResultado' (al llegar) · 'pausa' (pausa y, si hay hoja, la abre) · 'reanudar' · 'llegue' ·
     'cambiar' (al llegar, cambiar el resultado si el GPS midió mal; `conCambiar`: hay dónde anotarlo). */
export function botonesDelTramo({ fase, fin = null, atorado = false, pausado = false, lleno = false, conHoja = false, conCambiar = false } = {}) {
  if (fase === 'antes') return { aparte: null, grande: { texto: '▶ Empezar', accion: 'empezar' } };
  if (fase === 'cuenta') return { aparte: null, grande: { texto: 'Cancelar', accion: 'cancelar' } };
  if (fase === 'llego' || lleno) return { aparte: conCambiar ? { texto: 'Cambiar', accion: 'cambiar' } : null, grande: { texto: 'Seguir', accion: 'seguirResultado' } };
  // En pausa sin hoja, el mismo botón de la pausa la quita.
  const pausa = pausado && !conHoja ? { texto: '▶ Seguir', accion: 'reanudar' } : { texto: '❚❚ Pausar', accion: 'pausa' };
  const soloPausa = fin === 'auto' && !atorado;
  return soloPausa ? { aparte: null, grande: pausa } : { aparte: pausa, grande: { texto: '✓ Llegué', accion: 'llegue' } };
}
