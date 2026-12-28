/* ¿HAY UNA PANTALLA ENCIMA? (16 dic 2026). Cuántas `PantallaCompleta` están abiertas ahora (la guía del entreno, la ficha de un ejercicio, una hoja). La cápsula
   del entreno en curso (`CapsulaDelEntreno`) no se dibuja mientras haya una: taparla no basta, VoiceOver la seguiría encontrando detrás. */
import { useSyncExternalStore } from 'react';

let abiertas = 0;
const quienes = new Set();
const avisa = () => quienes.forEach((f) => f());

/** Lo llama `PantallaCompleta` al aparecer; devuelve lo que la quita. */
export function abrePantalla() {
  abiertas += 1;
  avisa();
  return () => { abiertas = Math.max(0, abiertas - 1); avisa(); };
}

const suscribe = (f) => { quienes.add(f); return () => quienes.delete(f); };
/** ¿Hay alguna pantalla completa abierta? */
export const useHayPantallaEncima = () => useSyncExternalStore(suscribe, () => abiertas > 0, () => false);
/** Lo mismo, para preguntarlo fuera de una pantalla (un temporizador). */
export const hayPantallasEncima = () => abiertas > 0;
