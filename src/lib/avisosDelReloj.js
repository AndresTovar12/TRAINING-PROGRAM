/* LOS AVISOS DEL RELOJ DURANTE EL ENTRENO (24 dic 2026, encargo «el entreno nunca se traba», puntos 5, 6 y 7) y CUÁNDO sale cada uno. Puro.

   El aviso informa: no pide tocar nada ni detiene el entreno. El nombre sale de `nombreDelDispositivo`; aquí ninguna frase lleva una marca escrita
   (`scripts/prueba-avisos-del-reloj.mjs` falla si alguien la escribe). */
import { nombreDelDispositivo } from './nombreDelDispositivo.js';

/** Los tres avisos y `sinConexion`, la pastilla gris de un tramo largo mientras el teléfono sigue sin él. `nombre`: solo para las pruebas. */
export const avisosDelReloj = (nombre = nombreDelDispositivo()) => ({
  noResponde: `${nombre} no responde. Tu entreno continúa en el teléfono.`,
  conectado: `${nombre} conectado. Tu entreno se registra en ambos dispositivos.`,
  perdido: `Se perdió la conexión con ${nombre}. Tu entreno continúa en el teléfono.`,
  sinConexion: `${nombre} sin conexión`,
});

/** Al empezar: sin ninguna señal en este tiempo, con la app a la vista, el reloj no responde. */
export const ESPERA_AL_EMPEZAR_MS = 10000;
/** A mitad del entreno: el tiempo sin señal para darlo por perdido (regla del 4 dic 2026). */
export const ESPERA_A_MITAD_MS = 30000;

/* El estado: `hubo` (el reloj ya dio señal alguna vez en este entreno), `desde` (desde cuándo se cuenta el silencio, con la app a la vista; `null` = todavía no) y
   `apagado` (el teléfono sigue sin él). Cada función devuelve `{ estado, aviso }`: `aviso` es 'noResponde' | 'conectado' | 'perdido' | `null`. */
export const SENAL_AL_EMPEZAR = Object.freeze({ hubo: false, desde: null, apagado: false });

/** Se ve el primer paso, o se volvió a la app: se cuenta otra vez desde aquí. Con el teléfono dormido no llega nada, y eso no dice que el reloj no esté. */
export const cuentaDesde = (estado, t) => ({ ...estado, desde: t });

/** Llegó algo del reloj: el pulso, los metros, un toque o su «aquí sigo». */
export function llegoSenal(estado, t) {
  return { estado: { hubo: true, desde: t, apagado: false }, aviso: estado.apagado ? 'conectado' : null };
}

/** La revisión de cada segundo, solo con la app a la vista. */
export function revisaSenal(estado, t) {
  if (estado.apagado || estado.desde === null) return { estado, aviso: null };
  if (t - estado.desde <= (estado.hubo ? ESPERA_A_MITAD_MS : ESPERA_AL_EMPEZAR_MS)) return { estado, aviso: null };
  return { estado: { ...estado, apagado: true }, aviso: estado.hubo ? 'perdido' : 'noResponde' };
}

/** El reloj contestó que no pudo abrir su app. Si nunca dio señal, no hace falta esperar los 10 segundos. Si ya la dio, ese «no» no dice nada. */
export function noAbrio(estado) {
  if (estado.hubo || estado.apagado) return { estado, aviso: null };
  return { estado: { ...estado, apagado: true }, aviso: 'noResponde' };
}
