/* AVISOS DEL TELÉFONO (solo dentro de la app de iPhone; en la web no hacen nada).

   Con la pantalla bloqueada o la app en segundo plano, iOS congela el JavaScript: ni el reloj ni los pitidos corren. Lo único que sí suena es un AVISO LOCAL que
   se dejó programado de antemano en el teléfono. Por eso, al empezar un descanso (o un cronómetro con tiempo) se programa un aviso para la hora exacta en que
   termina (3 s antes, con su cuenta regresiva: `ADELANTO_MS`), y se quita si el atleta avanza antes. Con la app abierta y a la vista, el aviso no se muestra: ya
   suenan los pitidos de la página.

   También la vibración (Taptic Engine): `navigator.vibrate` no existe en iPhone. */

import { Capacitor } from '@capacitor/core';
import { abreAjustesDeLaApp } from './pantallaBloqueada.js';

const enLaApp = () => Capacitor.isNativePlatform();

/** Los números de aviso: uno por tipo de cosa que se espera, para poder cambiarlo o quitarlo sin tocar otros. */
export const AVISO_DE_DESCANSO = 41001;
export const AVISO_DE_CRONOMETRO = 41002;

/* EL PERMISO (Andrés, 1 dic 2026: «nunca me ha salido "Terminó el descanso"»). Antes, `conPermiso` devolvía el plugin desde una función `async`: una promesa
   que se resuelve con un plugin de Capacitor se queda colgada para siempre (el plugin «parece» promesa: ver memoria «Plugin de Capacitor en una promesa»).
   El aviso nunca se programaba. Ahora el plugin viaja envuelto (`{ LN }`), cada llamada tiene un tope de tiempo y el permiso YA NO se pide a media
   rutina: se pide directo, con la pregunta del iPhone, en el primer descanso con tiempo (3 dic 2026; ver `EntrenoDelDia`). Aquí solo se revisa. Solo se recuerda el «sí»: si lo
   prende después en Ajustes, sirve sin reiniciar la app. */
const TOPE_MS = 4000;
const conTope = (promesa) => Promise.race([promesa, new Promise((_, no) => { setTimeout(() => no(new Error('tope')), TOPE_MS); })]);
const plugin = async () => ({ LN: (await import('@capacitor/local-notifications')).LocalNotifications });

let concedido = false;
async function conPermiso() {
  const { LN } = await plugin();
  if (!concedido) concedido = (await conTope(LN.checkPermissions()))?.display === 'granted';
  return concedido ? { LN } : null;
}

/** Cómo está el permiso de avisos: 'si' | 'no' (lo negó: solo se cambia en Ajustes) | 'preguntar' | 'web' (no es la app). */
export async function permisoDeAvisos() {
  if (!enLaApp()) return 'web';
  try {
    const { LN } = await plugin();
    const r = (await conTope(LN.checkPermissions()))?.display;
    if (r === 'granted') { concedido = true; return 'si'; }
    return r === 'denied' ? 'no' : 'preguntar';
  } catch { return 'preguntar'; }
}

/** Pide el permiso (sale la pregunta de iOS). Devuelve lo mismo que `permisoDeAvisos`. Va dentro de un toque del atleta («Activar avisos»). */
export async function pidePermisoDeAvisos() {
  if (!enLaApp()) return 'web';
  try {
    const { LN } = await plugin();
    // Sin tope: la pregunta de iOS espera a que el atleta conteste.
    const r = (await LN.requestPermissions())?.display;
    concedido = r === 'granted';
    return concedido ? 'si' : r === 'denied' ? 'no' : 'preguntar';
  } catch { return 'preguntar'; }
}

/** Abre los Ajustes de la app en el iPhone (para prender los avisos que se negaron). */
export function abreAjustes() { return abreAjustesDeLaApp(); }

/** El sonido del aviso: 3 pitidos cortos, uno por segundo, y uno largo (4 s; `ios/App/App/cuenta-regresiva.caf`). */
export const SONIDO_DE_CUENTA = 'cuenta-regresiva.caf';
/** El aviso sale 3 segundos ANTES del fin: sus 3 pitidos son el 3, 2, 1 y el largo cae en el cero. */
export const ADELANTO_MS = 3000;

/** Deja un aviso para la hora `fin` (milisegundos): suena 3 s antes, con la cuenta regresiva. Si ya había uno con ese `id`, lo cambia. Silencioso si algo falla.
    SOLO SUENA (Andrés, 2 dic 2026: «las notificaciones de que quedan 3 segundos no sirven, ya hay un cuadro de seguimiento… lo que sirve es el sonido»): sin título
    ni texto, iOS no enseña globo; solo los pitidos. Lo que pasa se ve en la tarjeta en vivo.
    `silent`: con la app abierta y a la vista no suena (ya suenan los pitidos de la página); solo con el teléfono bloqueado o la app atrás. */
export async function avisaCuandoTermine({ id, fin, titulo = '', cuerpo = '' }) {
  if (!enLaApp() || !(fin - ADELANTO_MS > Date.now() + 1000)) return;
  try {
    const listo = await conPermiso();
    if (!listo) return;
    const { LN } = listo;
    await conTope(LN.cancel({ notifications: [{ id }] }));
    await conTope(LN.schedule({ notifications: [{
      id, title: titulo, body: cuerpo, sound: SONIDO_DE_CUENTA, silent: true, schedule: { at: new Date(fin - ADELANTO_MS), allowWhileIdle: true },
    }] }));
  } catch { /* sin aviso: el reloj sigue funcionando con la app abierta */ }
}

/** Quita un aviso que ya no hace falta (el atleta avanzó antes de que terminara). */
export async function quitaAviso(id) {
  if (!enLaApp()) return;
  try {
    const { LN } = await plugin();
    await conTope(LN.cancel({ notifications: [{ id }] }));
  } catch { /* nada que quitar */ }
}

/** Una vibración corta. `tipo`: 'toque' (cambio de paso), 'fin' (se acabó el descanso o el reloj), 'listo' (marcaste algo). En la web usa `navigator.vibrate` si existe. */
export async function vibra(tipo = 'toque') {
  try {
    if (enLaApp()) {
      const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
      if (tipo === 'fin') await Haptics.notification({ type: NotificationType.Success });
      else await Haptics.impact({ style: tipo === 'listo' ? ImpactStyle.Medium : ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(tipo === 'fin' ? [60, 40, 60] : 15);
    }
  } catch { /* sin vibración */ }
}
