/* LA CÁPSULA DEL ENTRENO EN CURSO (16 dic 2026, rediseño de «Entrenar», cambio 3): qué sesión enseña. Una con `inicio`, sin `fin` y sin `completed`, y con
   actividad en las últimas 6 h (17 dic 2026: salía una del 23 nov que quedó a medias; ver `ultimaActividad` en `lib/entreno.js`). Con dos o más, la de actividad
   más reciente. Puro (sin `@/`): `scripts/prueba-ficha-de-series.mjs`. La pieza es
   `features/training/CapsulaDelEntreno.jsx`. */

import { SIN_ACTIVIDAD_SE_ESCONDE, ultimaActividad } from './entreno.js';

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Lo mismo que `registrosDe` de `lib/programas.js` (aquí sin importarlo: ese archivo trae la app): las sesiones de un programa con sus llaves de posición.
const registrosDe = (programa, store) => {
  const guardado = store?.[programa?.clave ? `wr:sessions@${programa.clave}` : 'wr:sessions'] ?? {};
  return programa?.vistaDeRegistros ? programa.vistaDeRegistros(guardado) : guardado;
};

/** `{ programa, id, registro }` de la sesión en curso con la actividad más reciente (de las últimas 6 h), o `null`. `programas`: los de `PlanContext`; `store`: `useAppState().store`. */
export function elEntrenoEnCurso(programas, store, ahora = Date.now()) {
  let mejor = null;
  (programas ?? []).forEach((programa) => {
    Object.entries(registrosDe(programa, store) ?? {}).forEach(([id, registro]) => {
      const e = esObjeto(registro?.entreno) ? registro.entreno : null;
      if (!Number.isFinite(Number(e?.inicio)) || e.fin != null || registro.completed) return;
      const actividad = ultimaActividad(e);
      if (actividad === null || ahora - actividad > SIN_ACTIVIDAD_SE_ESCONDE) return;
      if (!mejor || actividad > mejor.actividad) mejor = { programa, id, registro, actividad };
    });
  });
  return mejor ? { programa: mejor.programa, id: mejor.id, registro: mejor.registro } : null;
}
