/* AVISOS DEL SERVIDOR AL TELÉFONO (1 dic 2026, Andrés: «que el atleta reciba notificaciones cuando se agregó su plan o cuando se modificó por algún entrenador»).
   Solo en la app de iPhone (en la web no hay avisos del servidor).

   Esto solo deja al teléfono listo para recibirlos:
     · pide el permiso de notificaciones de iOS (una vez; si dijo que no, no se vuelve a preguntar: se cambia en Ajustes del iPhone, decisión de Andrés: no hay
       interruptor propio en la app);
     · Apple le da a este iPhone una dirección para avisos («token») y se guarda con la cuenta (`registra_dispositivo`, tabla `dispositivos_push`);
     · al cerrar sesión se borra (`olvidaDispositivo`), para que quien entre después en este teléfono no reciba los avisos de la otra cuenta.
   Quien manda los avisos es el servidor (`supabase/functions/avisos-push`), cuando un entrenador crea o cambia el plan (`docs/sql/2026-12-01-avisos-push.sql`).
   Al dueño le llega además la de «Almacenamiento», que al tocarla abre su sección (22 dic 2026, `alTocarUnAviso`).

   Ninguna promesa del complemento se resuelve con `.then` directo (la trampa de los plugins de Capacitor, ver `lib/tiempoLimite.js`): todo con tiempo límite. */

import { Capacitor } from '@capacitor/core';
import { supabase } from './supabase';
import { conTiempoLimite } from './tiempoLimite.js';
import { APP_ID } from './laApp.js';

const enLaApp = () => Capacitor.isNativePlatform();
const LLAVE = 'tl.avisos.token';
const leeToken = () => { try { return localStorage.getItem(LLAVE); } catch { return null; } };
const guardaToken = (t) => { try { if (t) localStorage.setItem(LLAVE, t); else localStorage.removeItem(LLAVE); } catch { /* sin almacenamiento */ } };

let enCurso = null;

/** `haz(datos)` cada vez que se toca una notificación del servidor (también la que abrió la app: iOS la guarda hasta que alguien escuche). Devuelve cómo dejar de escuchar. */
export function alTocarUnAviso(haz) {
  if (!enLaApp()) return () => {};
  let quita = null;
  let vivo = true;
  (async () => {
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      const oyente = await PushNotifications.addListener('pushNotificationActionPerformed', (a) => { if (vivo) haz(a?.notification?.data ?? {}); });
      if (vivo) quita = () => oyente.remove(); else oyente.remove();
    } catch { /* sin el complemento, la notificación solo abre la app */ }
  })();
  return () => { vivo = false; quita?.(); };
}

/** Deja este iPhone listo para recibir avisos de la cuenta que entró. Callado: si algo falla, se intenta la próxima vez que abra la app. */
export function preparaAvisos({ pide = true } = {}) {
  if (!enLaApp()) return Promise.resolve();
  if (enCurso) return enCurso;
  enCurso = (async () => {
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      let permiso = (await conTiempoLimite(PushNotifications.checkPermissions(), 5000))?.receive;
      if (pide && (permiso === 'prompt' || permiso === 'prompt-with-rationale')) {
        permiso = (await PushNotifications.requestPermissions())?.receive; // sin tope: espera a que la persona conteste
      }
      if (permiso !== 'granted') return;
      // La dirección llega por un evento (no como respuesta de register): se espera hasta 20 s.
      const token = await new Promise((ok) => {
        let listo = false;
        const fin = (t) => { if (!listo) { listo = true; ok(t); } };
        PushNotifications.addListener('registration', (r) => fin(r?.value ?? null));
        PushNotifications.addListener('registrationError', () => fin(null));
        PushNotifications.register().catch(() => fin(null));
        setTimeout(() => fin(null), 20000);
      });
      if (!token) return;
      // Se dice de qué app es la dirección (Training Lab o TL Completa): Apple solo entrega el aviso si se manda a la app correcta (17 dic 2026).
      let { error } = await supabase.rpc('registra_dispositivo_de_app', { p_token: token, p_plataforma: Capacitor.getPlatform(), p_app: APP_ID });
      if (error && APP_ID !== 'com.traininglabapp.pruebas') ({ error } = await supabase.rpc('registra_dispositivo', { p_token: token, p_plataforma: Capacitor.getPlatform() }));
      if (!error) guardaToken(token);
    } catch { /* la próxima vez */ } finally {
      enCurso = null;
    }
  })();
  return enCurso;
}

/** Al cerrar sesión: este iPhone deja de recibir los avisos de esa cuenta. Con tope corto: sin señal no detiene la salida. */
export async function olvidaDispositivo() {
  const token = leeToken();
  if (!enLaApp() || !token) return;
  try {
    await conTiempoLimite(supabase.rpc('olvida_dispositivo', { p_token: token }), 3000);
  } catch { /* sin señal: el servidor lo quita solo cuando Apple diga que esa dirección ya no sirve */ }
  guardaToken(null);
}
