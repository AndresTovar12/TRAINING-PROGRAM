/* LO QUE INCLUYE CADA ATLETA (7 dic 2026): chat con su profesional y revisión de técnica. Lo decide el coach al invitar, para quien se una con su
   código y después desde el perfil del atleta; en una compra lo decide el plan de la vitrina. La base: `vinculo_incluye`
   (docs/sql/2026-12-07-incluye-y-codigo.sql). Sin fila, todo activo (los atletas de antes no cambian). Prueba: `scripts/prueba-incluye.mjs`. */

/** Cómo llegó (la línea de origen de «Mis atletas»). Sin dato, no se enseña nada. */
export const TEXTO_DE_ORIGEN = { invitacion: 'Invitación', codigo: 'Código', compra: 'Compra en la vitrina' };

const ESTADOS_VIVOS = new Set(['activa', 'gracia', 'por_armar']);

/** La técnica necesita el chat: apagar el chat apaga la técnica; prender la técnica prende el chat (como en `FichaDelPlanEnVenta`). */
export function conRegla(actual, clave, valor) {
  if (clave === 'tecnica') return { chat: valor ? true : !!actual?.chat, tecnica: !!valor };
  return { chat: !!valor, tecnica: valor ? !!actual?.tecnica : false };
}

/**
 * Lo que incluye un atleta con un profesional: `{ origen, chat, tecnica }`. `filas`: las de `vinculo_incluye`; `compras`: con su
 * `vitrina_planes { chat, tecnica }`. Una compra viva gana (lo define el plan de la vitrina); si no, la fila; si no, todo y sin origen.
 */
export function incluyeDe({ atletaId, profesionalId, filas = [], compras = [] }) {
  const compra = compras.find((c) => c.atleta_id === atletaId && c.coach_id === profesionalId && ESTADOS_VIVOS.has(c.estado) && c.vitrina_planes);
  if (compra) return { origen: 'compra', chat: !!compra.vitrina_planes.chat, tecnica: !!compra.vitrina_planes.tecnica };
  const fila = filas.find((f) => f.atleta_id === atletaId && f.profesional_id === profesionalId);
  if (fila) return { origen: fila.origen ?? null, chat: !!fila.chat, tecnica: !!fila.tecnica };
  return { origen: null, chat: true, tecnica: true };
}

/** La fila de `vinculo_incluye` de ESE profesional (las `filas` ya son de un atleta), o null. */
const filaCon = (filas, profesionalId) => (Array.isArray(filas) ? filas.find((f) => f.profesional_id === profesionalId) : null) ?? null;

/** ¿Tiene revisión de técnica con este profesional? Sin fila (o mientras carga), sí: como siempre. Las compras van aparte (las decide el plan). */
export const tecnicaCon = ({ filas, profesionalId }) => filaCon(filas, profesionalId)?.tecnica !== false;

/** ¿Tiene chat con este profesional? Sin fila, sí. Sirve para decir por qué una conversación está cerrada. */
export const chatCon = ({ filas, profesionalId }) => filaCon(filas, profesionalId)?.chat !== false;
