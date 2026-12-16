/* LA CÁPSULA DEL ENTRENO EN CURSO (16 dic 2026, rediseño de «Entrenar», cambio 3): qué sesión enseña. Una con `inicio`, sin `fin` y sin `completed`; con dos o más
   (de dos programas, o una que quedó a medias), la del `inicio` más reciente. Puro (sin `@/`): `scripts/prueba-ficha-de-series.mjs`. La pieza es
   `features/training/CapsulaDelEntreno.jsx`. */

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Lo mismo que `registrosDe` de `lib/programas.js` (aquí sin importarlo: ese archivo trae la app): las sesiones de un programa con sus llaves de posición.
const registrosDe = (programa, store) => {
  const guardado = store?.[programa?.clave ? `wr:sessions@${programa.clave}` : 'wr:sessions'] ?? {};
  return programa?.vistaDeRegistros ? programa.vistaDeRegistros(guardado) : guardado;
};

/** `{ programa, id, registro }` de la sesión en curso más reciente, o `null`. `programas`: los de `PlanContext`; `store`: `useAppState().store`. */
export function elEntrenoEnCurso(programas, store) {
  let mejor = null;
  (programas ?? []).forEach((programa) => {
    Object.entries(registrosDe(programa, store) ?? {}).forEach(([id, registro]) => {
      const e = esObjeto(registro?.entreno) ? registro.entreno : null;
      const inicio = Number(e?.inicio);
      if (!Number.isFinite(inicio) || e.fin != null || registro.completed) return;
      if (!mejor || inicio > mejor.inicio) mejor = { programa, id, registro, inicio };
    });
  });
  return mejor ? { programa: mejor.programa, id: mejor.id, registro: mejor.registro } : null;
}
