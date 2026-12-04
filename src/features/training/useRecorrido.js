import { useCallback, useRef } from 'react';
import { agregaPunto, fuenteDeUbicacion } from '@/lib/ubicacion';
import { useRutaEnSilencio } from '@/lib/useRutaEnSilencio';
import { muestrasDeRuta, rutaDelEntreno } from '@/lib/recorrido';

/* EL RECORRIDO DEL ENTRENO, EN SILENCIO (23 oct 2026, ver `lib/recorrido.js`). Mientras el entreno guiado está abierto se guarda por dónde se mueve, para la
   línea de sus stickers (sea o no de cardio: sección 8b). Nada en pantalla lo anuncia (Andrés lo decidió).
   SIN PREGUNTAR (3 dic 2026): se quitó «¿Guardamos tu recorrido?»; se guarda siempre. Lo único que no se puede saltar es el permiso de ubicación del iPhone,
   que sale una vez, la primera vez que un entreno usa el GPS; si dice que no, no llega ningún punto y no se guarda nada.
   Los puntos se van guardando en este teléfono (por sesión) para no perderlos si se cierra la app; a la sesión (`registro.ruta`) se pasan al salir o al terminar,
   ya adelgazados: escribir cada punto en la base sería una escritura por segundo.
   `disponible`: el teléfono tiene GPS. `ruta()`: la línea lista para guardarse, o `null` (la regla de los 200 m y el cardio: `rutaDelEntreno`). */

const llaveDeSesion = (sesionId) => `tl:recorrido:${sesionId}`;
const lee = (k) => { try { return window.localStorage.getItem(k); } catch { return null; } };
const escribe = (k, v) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* sin almacenamiento: vale mientras dure la pantalla */ } };

/** Borra la copia de este teléfono (la sesión se terminó o se deshizo). Se puede llamar sin que el entreno esté abierto. */
export const borraRecorrido = (sesionId) => escribe(llaveDeSesion(sesionId), null);

export function useRecorrido({ sesionId, rutaGuardada, conCardio = false }) {
  const fuente = fuenteDeUbicacion();
  const disponible = fuente.disponible();
  const muestras = useRef(null);
  const terminado = useRef(false);
  if (muestras.current === null) {
    let previas;
    try { previas = JSON.parse(lee(llaveDeSesion(sesionId)) ?? '[]'); } catch { previas = []; }
    muestras.current = Array.isArray(previas) && previas.length ? previas : muestrasDeRuta(rutaGuardada);
  }

  /* En precisión baja hasta que hay movimiento de verdad (sección 8b, `useRutaEnSilencio`): un entreno de gimnasio casi no gasta batería. Los pasos de cardio
     del entreno (correr 2 km) piden su propia escucha en alta, y el teléfono usa la más alta. */
  const base = useRef(null);
  useRutaEnSilencio(disponible, (p) => {
    // El reloj de las muestras sigue desde donde se quedó (una sesión retomada no empieza en cero).
    base.current ??= Date.now() - ((muestras.current.at(-1)?.t ?? -2) + 2) * 1000;
    const nuevas = agregaPunto(muestras.current, p, (Date.now() - base.current) / 1000);
    if (terminado.current || nuevas === muestras.current) return;
    muestras.current = nuevas;
    escribe(llaveDeSesion(sesionId), JSON.stringify(nuevas));
  });

  const ruta = useCallback(() => rutaDelEntreno(muestras.current, { conCardio }), [conCardio]);
  // Al TERMINAR la sesión la línea ya vive en ella (`registro.ruta`): se borra la copia de este teléfono. Si no, al «Marcar como no hecha» o «Hacerla otra vez» y volver a hacer la sesión
  // (misma llave) la línea de la vez anterior reaparecía y se mezclaba con la nueva.
  const limpia = useCallback(() => { terminado.current = true; muestras.current = []; borraRecorrido(sesionId); }, [sesionId]);
  return { disponible, ruta, limpia };
}
