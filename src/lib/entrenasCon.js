import { useEffect, useState } from 'react';
import { AVISO_RELOJ_CAMBIO, estadoDelReloj } from '@/lib/relojApple';

/* CON QUÉ ENTRENA (3 dic 2026, maqueta «Cómo entrena el atleta con teléfono y reloj», tablero «La buena»). Cada workout de Home lleva, junto a «Empezar»,
   un botón chico con el teléfono y el reloj. Abre «<Workout>: entrenas con» → «Teléfono y reloj» (viene marcado) o «Solo teléfono».
     · Cada workout guarda SU elección en este teléfono: el reloj se puede usar en uno y no en otro el mismo día.
     · «Teléfono y reloj»: el reloj se abre al tocar «Empezar» y los botones salen en los dos.
     · «Solo teléfono»: el reloj no se abre.
   La elección no se vuelve a preguntar dentro del workout. Reemplaza al chip «Apple Watch listo / Sin reloj hoy» de la maqueta anterior. */

export const AMBOS = 'ambos';
export const SOLO_TELEFONO = 'telefono';
const AVISO = 'tl:entrenas-con';
const llave = (sesionId) => `tl:entrenas-con:${sesionId}`;

/** Lo elegido para este workout: `'ambos'` (lo de siempre) o `'telefono'`. */
export function entrenasCon(sesionId) {
  if (!sesionId) return AMBOS;
  try { return window.localStorage.getItem(llave(sesionId)) === SOLO_TELEFONO ? SOLO_TELEFONO : AMBOS; } catch { return AMBOS; }
}

export function guardaEntrenasCon(sesionId, valor) {
  if (!sesionId) return;
  try {
    if (valor === SOLO_TELEFONO) window.localStorage.setItem(llave(sesionId), SOLO_TELEFONO);
    else window.localStorage.removeItem(llave(sesionId));
  } catch { /* sin almacenamiento: vale mientras dure la pantalla */ }
  window.dispatchEvent(new CustomEvent(AVISO, { detail: { sesionId } }));
}

/** Lo elegido para este workout, y se actualiza si cambia en otra pantalla. */
export function useEntrenasCon(sesionId) {
  const [, setCambios] = useState(0);
  useEffect(() => {
    const cambio = () => setCambios((n) => n + 1);
    window.addEventListener(AVISO, cambio);
    return () => window.removeEventListener(AVISO, cambio);
  }, []);
  return entrenasCon(sesionId);
}

/** ¿Hay un Apple Watch emparejado? (En la web, no.) El botón de «Entrenas con» solo sale con reloj. */
export function useRelojEmparejado() {
  const [emparejado, setEmparejado] = useState(false);
  useEffect(() => {
    let vivo = true;
    const revisa = () => { estadoDelReloj().then((e) => { if (vivo) setEmparejado(!!e?.emparejado); }); };
    revisa();
    window.addEventListener(AVISO_RELOJ_CAMBIO, revisa);
    return () => { vivo = false; window.removeEventListener(AVISO_RELOJ_CAMBIO, revisa); };
  }, []);
  return emparejado;
}
