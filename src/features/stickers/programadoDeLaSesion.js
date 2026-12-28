/* Lo PROGRAMADO de una sesión, aparte de la hoja de stickers (8 dic 2026): `ResumenDeSesion` y `PaginaDeSesionGlobal` lo usan al abrir, y antes lo traían de
   `HojaDeSesion`, que arrastraba la hoja de stickers entera (~320 KB) al arranque de la app. */
import { usePlanOpcional } from '@/contexts/PlanContext';
import { useStorage } from '@/contexts/AppStateContext';
import { historialDePeso } from '@/lib/training-utils';
import { recordDelPlan, seriesProgramadas } from '@/lib/stickers/plan';

/** Lo PROGRAMADO de una sesión (sin `dia`, nada): `{ programadas, record }`, con los kilos más altos que había levantado en cada ejercicio ANTES de esta sesión,
 *  en el programa que se está viendo (`ComoPrograma`, si va envuelta). Lo usan esta hoja y la página del workout (`ResumenDeSesion`). */
export function useProgramadoDeLaSesion({ dia, registro, sesionId }) {
  const plan = usePlanOpcional();
  const [sesiones] = useStorage(plan?.claveDe ? plan.claveDe('wr:sessions') : 'wr:sessions', {});
  if (!dia) return {};
  const llave = String(sesionId ?? '').split('#')[0];
  // Lo de ANTES de esta sesión, en el orden del plan (fase 7: al abrir un workout viejo, lo que levantó después no le quita su récord).
  const mejorAntes = (ejercicio) => {
    const todo = historialDePeso(plan?.phases ?? [], sesiones, ejercicio, plan?.kind);
    // Una vez anterior (`#2`) tiene su propio lugar en la historia; si no anotó este ejercicio, cuenta desde la sesión.
    const suya = todo.findIndex((r) => r.id === sesionId);
    const aqui = suya >= 0 ? suya : todo.findIndex((r) => r.id === llave);
    const antes = (aqui >= 0 ? todo.slice(0, aqui) : todo.filter((r) => r.id !== llave)).map((r) => r.kilos);
    return antes.length ? Math.max(...antes) : null;
  };
  return { programadas: seriesProgramadas(dia), record: recordDelPlan({ day: dia, registro, mejorAntes }) };
}
