import { useCallback, useRef } from 'react';
import { fuenteDeUbicacion } from '@/lib/ubicacion';
import { useRutaEnSilencio } from '@/lib/useRutaEnSilencio';
import { agregaAlRecorrido, leeTramos, muestrasDeRuta, rutaDelEntreno, tramoPrincipal } from '@/lib/recorrido';

/* EL RECORRIDO DEL ENTRENO, EN SILENCIO (23 oct 2026, ver `lib/recorrido.js`). Mientras el entreno guiado está abierto se guarda por dónde se mueve, para la
   línea de sus stickers (sea o no de cardio: sección 8b). Nada en pantalla lo anuncia (Andrés lo decidió).
   SIN PREGUNTAR (3 dic 2026): se quitó «¿Guardamos tu recorrido?»; se guarda siempre. Lo único que no se puede saltar es el permiso de ubicación del iPhone,
   que sale una vez, la primera vez que un entreno usa el GPS; si dice que no, no llega ningún punto y no se guarda nada.
   Los puntos se van guardando en este teléfono (por sesión) para no perderlos si se cierra la app; a la sesión (`registro.ruta`) se pasan al salir o al terminar,
   ya adelgazados: escribir cada punto en la base sería una escritura por segundo.
   `disponible`: el teléfono tiene GPS. `ruta()`: la línea lista para guardarse, o `null` (la regla de los 200 m y el cardio: `rutaDelEntreno`).
   SOLO CON EL ENTRENO EN CURSO Y EN TRAMOS (16 dic 2026): el GPS escucha solo con `activo` (el entreno tiene `inicio` y no está completo), y lo guardado va en
   tramos: reabrir lejos, o un hueco largo lejos, empieza uno nuevo en vez de unir los dos lugares con una recta (`agregaAlRecorrido` en `lib/recorrido.js`).
   A la sesión va el tramo más largo. */

const llaveDeSesion = (sesionId) => `tl:recorrido:${sesionId}`;
const lee = (k) => { try { return window.localStorage.getItem(k); } catch { return null; } };
const escribe = (k, v) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* sin almacenamiento: vale mientras dure la pantalla */ } };

/** Borra la copia de este teléfono (la sesión se terminó o se deshizo). Se puede llamar sin que el entreno esté abierto. */
export const borraRecorrido = (sesionId) => escribe(llaveDeSesion(sesionId), null);

/** La línea que quedó en este teléfono de una sesión, sin abrir el entreno (al cerrarse sola, 17 dic 2026), o `null`. */
export function rutaDelTelefono(sesionId, { conCardio = false } = {}) {
  let guardado;
  try { guardado = JSON.parse(lee(llaveDeSesion(sesionId)) ?? 'null'); } catch { return null; }
  const tramos = leeTramos(guardado);
  return tramos.length ? rutaDelEntreno(tramoPrincipal(tramos), { conCardio }) : null;
}

export function useRecorrido({ sesionId, rutaGuardada, conCardio = false, activo = true, alPunto = null }) {
  const fuente = fuenteDeUbicacion();
  const disponible = fuente.disponible();
  const tramos = useRef(null);
  const terminado = useRef(false);
  // Hasta el primer punto que entra desde que se abrió la pantalla: si cae lejos de lo de antes, empieza un tramo nuevo.
  const recienAbierto = useRef(true);
  if (tramos.current === null) {
    let previas;
    try { previas = JSON.parse(lee(llaveDeSesion(sesionId)) ?? '[]'); } catch { previas = []; }
    const guardados = leeTramos(previas);
    tramos.current = guardados.length ? guardados : leeTramos(muestrasDeRuta(rutaGuardada));
  }

  /* En precisión baja hasta que hay movimiento de verdad (sección 8b, `useRutaEnSilencio`): un entreno de gimnasio casi no gasta batería. Los pasos de cardio
     del entreno (correr 2 km) piden su propia escucha en alta, y el teléfono usa la más alta. */
  const base = useRef(null);
  useRutaEnSilencio(disponible && activo, (p) => {
    // El reloj de las muestras sigue desde donde se quedó (una sesión retomada no empieza en cero): desde la última muestra del último tramo.
    base.current ??= Date.now() - ((tramos.current.at(-1)?.at(-1)?.t ?? -2) + 2) * 1000;
    const nuevos = agregaAlRecorrido(tramos.current, p, (Date.now() - base.current) / 1000, { recienAbierto: recienAbierto.current });
    if (terminado.current || nuevos === tramos.current) return;
    recienAbierto.current = false;
    tramos.current = nuevos;
    alPunto?.(); // una señal de vida del entreno: el GPS avanza (`latidoDelEntreno`)
    escribe(llaveDeSesion(sesionId), JSON.stringify({ tramos: nuevos }));
  });

  const ruta = useCallback(() => rutaDelEntreno(tramoPrincipal(tramos.current), { conCardio }), [conCardio]);
  // Al TERMINAR la sesión la línea ya vive en ella (`registro.ruta`): se borra la copia de este teléfono. Si no, al «Marcar como no hecha» o «Hacerla otra vez» y volver a hacer la sesión
  // (misma llave) la línea de la vez anterior reaparecía y se mezclaba con la nueva.
  const limpia = useCallback(() => { terminado.current = true; tramos.current = []; borraRecorrido(sesionId); }, [sesionId]);
  return { disponible, ruta, limpia };
}
