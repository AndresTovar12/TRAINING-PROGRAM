/* LO QUE SOLO EXISTE DENTRO DE LA APP DE IPHONE (Capacitor). En la web nada de esto corre: `iniciaNativo()` regresa de inmediato.

   Qué hace al abrir la app (una sola vez, desde `main.jsx`):
     1. Barra de estado (hora, batería) con letras oscuras sobre la app clara.
     2. Teclado: sin la barra gris de «anterior / siguiente» que tapa campos.
     3. Quita la pantalla de arranque en cuanto la web está lista.
     4. Cambia el GPS del navegador por el del teléfono, que SÍ sigue midiendo con la pantalla bloqueada (`usaFuenteDeUbicacion`).
     5. Los links de invitación y los QR (`https://app.traininglabapp.com/?invitacion=…`, `?unirse=…`) abren la app y la dejan en esa pantalla.
   Cada paso va en su propio `try`: si un plugin falla, la app sigue abriendo igual que la web. */

import { Capacitor } from '@capacitor/core';
import { usaFuenteDeUbicacion } from './ubicacion.js';

export const enLaApp = () => Capacitor.isNativePlatform();

/* El GPS del teléfono, COMPARTIDO.
   El plugin nativo solo atiende UNA escucha a la vez, pero en la app la piden varias pantallas (la señal de «antes de salir», la ruta del entreno, cada sprint, el mapa). Con una escucha
   por pantalla, cada una al abrirse reiniciaba el GPS (arranque en frío) y al cerrarse podía apagar la de otra. Aquí hay UNA sola escucha viva y todas se cuelgan de ella:
   · se enciende con la primera pantalla que la pide y se apaga un minuto DESPUÉS de que la última la suelta (así el paso de «antes» a «corriendo», una pausa
     o un descanso entre sprints no la reinicia: con 8 s, al volver se perdían los primeros segundos mientras el GPS «encontraba» la señal otra vez);
   · a quien llega le entrega al instante el último punto si es reciente: «dónde estoy» sale sin esperar;
   · cada pantalla pide su PRECISIÓN (28 oct 2026, la ruta en silencio de los stickers): 'baja' (un entreno que no es cardio, mientras no te mueves) o 'alta'
     (cardio, o cuando ya te moviste). El teléfono usa la más alta que alguien pida (`setAccuracy` del parche del plugin): baja cuida la batería. */
const GRACIA_MS = 60000;
const PUNTO_VIGENTE_MS = 20000;
const escuchas = new Set();
let ultimo = null; // { punto, en }
let encendido = false;
let apagar = null;
let plugin = null;
let nivelPuesto = null; // 'high' | 'low': el que tiene el GPS ahora

const nivelPedido = () => ([...escuchas].some((e) => e.precision !== 'baja') ? 'high' : 'low');
function ajustaPrecision() {
  if (!encendido || !plugin || escuchas.size === 0) return;
  const nivel = nivelPedido();
  if (nivel === nivelPuesto) return;
  nivelPuesto = nivel;
  plugin.setAccuracy?.({ level: nivel }).catch?.(() => {});
}

const aTodas = (f) => { for (const e of [...escuchas]) { try { f(e); } catch { /* una pantalla que falla no apaga a las demás */ } } };

async function enciende() {
  if (encendido) return;
  encendido = true;
  try {
    plugin ??= (await import('@capgo/background-geolocation')).BackgroundGeolocation;
    nivelPuesto = nivelPedido();
    await plugin.start(
      { backgroundTitle: 'Training Lab', backgroundMessage: 'Midiendo tu entreno', requestPermissions: true, stale: false, distanceFilter: 0, accuracy: nivelPuesto },
      (p, error) => {
        if (error) { aTodas((e) => e.alError?.(error.code === 'NOT_AUTHORIZED' ? 'negado' : 'sin_senal')); return; }
        if (!p) return;
        // `vel` (m/s) y `rumbo` (grados) los mide el iPhone: el ritmo de ahora sale de la velocidad, mucho más estable que distancia entre tiempo.
        const punto = {
          lat: p.latitude, lon: p.longitude, precision: p.accuracy,
          ...(typeof p.altitude === 'number' ? { alt: p.altitude } : {}),
          ...(typeof p.speed === 'number' && p.speed >= 0 ? { vel: p.speed } : {}),
          ...(typeof p.bearing === 'number' && p.bearing >= 0 ? { rumbo: p.bearing } : {}),
        };
        ultimo = { punto, en: Date.now() };
        aTodas((e) => e.alPunto(punto));
      },
    );
  } catch {
    encendido = false;
    aTodas((e) => e.alError?.('sin_senal'));
  }
}

function programaApagado() {
  clearTimeout(apagar);
  apagar = setTimeout(() => {
    if (escuchas.size > 0 || !encendido) return;
    encendido = false;
    plugin?.stop?.().catch?.(() => {});
  }, GRACIA_MS);
}

const fuenteDelTelefono = {
  nombre: 'telefono',
  segundoPlano: true,
  disponible: () => true,
  // `precision`: 'alta' (la de siempre) o 'baja'. Lo que devuelve para la escucha y, con `.precision(nivel)`, la cambia sin soltar el GPS.
  sigue(alPunto, alError, { precision = 'alta' } = {}) {
    const yo = { alPunto, alError, precision };
    escuchas.add(yo);
    clearTimeout(apagar);
    if (ultimo && Date.now() - ultimo.en < PUNTO_VIGENTE_MS) Promise.resolve().then(() => { if (escuchas.has(yo)) alPunto(ultimo.punto); });
    enciende();
    ajustaPrecision();
    const parar = () => {
      escuchas.delete(yo);
      if (escuchas.size === 0) programaApagado();
      else ajustaPrecision();
    };
    parar.precision = (nivel) => { yo.precision = nivel; ajustaPrecision(); };
    return parar;
  },
};

/** Un link de la web (`https://app.traininglabapp.com/ruta?x=1`) → la misma pantalla dentro de la app (que vive en `capacitor://localhost`). */
const alLink = (url) => {
  try {
    const u = new URL(url);
    if (u.hostname !== 'app.traininglabapp.com') return;
    window.location.assign(`${u.pathname}${u.search}${u.hash}` || '/');
  } catch { /* link raro: se ignora */ }
};

export async function iniciaNativo() {
  if (!enLaApp()) return;

  // La página llega hasta debajo de la hora y de la barra de inicio del iPhone (`contentInset: never` en capacitor.config.json); sin `viewport-fit=cover`
  // `env(safe-area-inset-*)` vale 0 y los encabezados quedan debajo del notch. Sin zoom (errores visuales, 3 dic 2026): con varios toques seguidos la
  // pantalla quedaba agrandada y corrida de lado, y no regresaba sola. La misma etiqueta va en `index.html` para la web.
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
  document.documentElement.classList.add('en-app');

  // Antes de cualquier `await`: las pantallas de entreno leen la fuente al dibujarse.
  try { usaFuenteDeUbicacion(fuenteDelTelefono); } catch { /* se queda el GPS del navegador */ }

  // El código del mapa de Apple se baja desde ya (en iPhone): así, al abrir un mapa, no se gastan segundos del tiempo de espera en descargarlo.
  if (Capacitor.getPlatform() === 'ios') import('@capgo/capacitor-native-map').catch(() => {});

  /* Cada paso por su lado (2 nov 2026): antes iban uno detrás de otro, y si un plugin no contestaba, los de después (los links que abren la app, quitar la
     pantalla de inicio) se quedaban esperándolo. Nadie espera a estos pasos: la app se dibuja sin ellos. */
  const aparte = (paso, siFalla) => { paso().catch(siFalla); };
  aparte(async () => {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Light });
  }, () => { /* sin barra de estado propia: no pasa nada */ });
  aparte(async () => {
    const { Keyboard } = await import('@capacitor/keyboard');
    await Keyboard.setAccessoryBarVisible({ isVisible: false });
  }, () => { /* igual */ });
  aparte(async () => {
    const { App } = await import('@capacitor/app');
    await App.addListener('appUrlOpen', (e) => alLink(e?.url ?? ''));
  }, () => { /* sin links que abran la app */ });
  aparte(async () => {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  }, () => { /* igual */ });
}
