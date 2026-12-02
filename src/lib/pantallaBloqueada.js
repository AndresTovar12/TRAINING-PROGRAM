/* EL ENTRENO EN LA PANTALLA BLOQUEADA Y EN LA ISLA DINÁMICA (Live Activity). Solo en la app de iPhone; en la web no hace nada.

   El dibujo vive en la extensión nativa `EntrenoWidget`; aquí solo se le dicen los datos. Los tiempos van como HORAS (fin de un descanso, inicio de un cronómetro) y
   el reloj del teléfono los cuenta solo: no hace falta mandar una actualización por segundo (el JavaScript duerme con la pantalla bloqueada). Se actualiza solo al CAMBIAR
   algo: de paso, de descanso, de kilómetro. Si algo falla (iOS viejo, actividades apagadas en Ajustes), todo sigue como si nada. */

import { Capacitor, registerPlugin } from '@capacitor/core';

const EntrenoLive = registerPlugin('EntrenoLive');
const enLaApp = () => Capacitor.isNativePlatform();

let viva = false;
let ultima = '';
// La tarjeta del final ya se dejó (se queda unos minutos y se quita sola): el cierre del entreno no la quita antes.
let conFinal = false;

/** `datos`: `{ nombre, titulo, detalle, tipo: 'trabajo'|'descanso'|'cardio'|'pausa', finMs?, inicioMs?, distancia?, ritmo?, pulso? }`. Empieza la actividad o la actualiza si ya había.
    Con `distancia`, la pantalla bloqueada dibuja la tarjeta de la carrera: además `simbolo` (el ícono, de SF Symbols), `etiquetaRitmo` y, en pausa, `transcurridoS`. */
export async function muestraEnPantallaBloqueada(datos) {
  if (!enLaApp()) return;
  conFinal = false;
  const llave = JSON.stringify(datos);
  if (llave === ultima) return;
  ultima = llave;
  try {
    if (!viva) {
      const r = await EntrenoLive.empieza(datos);
      viva = !!r?.disponible;
    } else {
      const r = await EntrenoLive.actualiza(datos);
      viva = !!r?.disponible;
    }
  } catch { /* sin pantalla bloqueada: el entreno sigue igual */ }
}

/** El botón redondo de la tarjeta de la carrera (iOS 17 o más): `alAccion('pausa' | 'reanuda')`. Los botones de la tarjeta de entreno avisan
    `alAccion('cola')`: hay algo que leer con `leePendientes`. Devuelve cómo dejar de escuchar. */
export function escuchaPantallaBloqueada(alAccion) {
  if (!enLaApp()) return () => {};
  let manejador = null;
  let vivo = true;
  EntrenoLive.addListener('accion', (e) => alAccion?.(e?.accion)).then((h) => { if (vivo) manejador = h; else h?.remove?.(); }).catch(() => {});
  return () => { vivo = false; manejador?.remove?.(); };
}

/** Quita la actividad (el entreno terminó o se cerró). */
export async function quitaDePantallaBloqueada() {
  if (!enLaApp() || conFinal || (!viva && !ultima)) return;
  viva = false;
  ultima = '';
  try { await EntrenoLive.termina(); } catch { /* ya no estaba */ }
}

/** Abre los Ajustes de Training Lab en el iPhone (ahí se prenden los avisos que se negaron). */
export async function abreAjustesDeLaApp() {
  if (!enLaApp()) return;
  try { await EntrenoLive.abreAjustes(); } catch { /* sin Ajustes */ }
}

/** La tarjeta del final («Entreno terminado · 52 min · 18 series»): se queda unos minutos en la pantalla bloqueada y se quita sola. */
export async function terminaConResumen(datos) {
  if (!enLaApp() || (!viva && !ultima)) return;
  viva = false;
  ultima = '';
  conFinal = true;
  try { await EntrenoLive.termina(datos); } catch { /* ya no estaba */ }
}

/** Lo que se tocó en la tarjeta de entreno con el teléfono bloqueado y la página aún no aplica: `[{ accion, clave, t }]`. Al leerlo, se borra. */
export async function leePendientes() {
  if (!enLaApp()) return [];
  try {
    const r = await Promise.race([EntrenoLive.pendientes(), new Promise((_, no) => { setTimeout(() => no(new Error('tope')), 3000); })]);
    // Lo leído cambió la tarjeta por su lado: la próxima vez se manda aunque la página crea que es igual.
    if (r?.acciones?.length) ultima = '';
    return Array.isArray(r?.acciones) ? r.acciones : [];
  } catch { return []; }
}
