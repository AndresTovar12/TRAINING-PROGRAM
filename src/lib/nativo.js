/* LO QUE SOLO EXISTE DENTRO DE LA APP DE IPHONE (Capacitor). En la web nada de esto corre: `iniciaNativo()` regresa de inmediato.

   Qué hace al abrir la app (una sola vez, desde `main.jsx`):
     1. Barra de estado (hora, batería) con letras oscuras sobre la app clara.
     2. Teclado: sin la barra gris de «anterior / siguiente» que tapa campos.
     3. Quita la imagen de arranque en cuanto la pantalla azul de la web, que es idéntica, ya está pintada (`cargaDeArranque.js`).
     4. Cambia el GPS del navegador por el del teléfono, que SÍ sigue midiendo con la pantalla bloqueada (`usaFuenteDeUbicacion`).
     5. Los links de invitación y los QR (`https://app.traininglabapp.com/?invitacion=…`, `?unirse=…`) abren la app y la dejan en esa pantalla.
   Cada paso va en su propio `try`: si un plugin falla, la app sigue abriendo igual que la web. */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { usaFuenteDeUbicacion } from './ubicacion.js';
import { carreraNativaDisponible, cierraCarreraNativa } from './carreraNativa.js';
import { cargaPintada, esperaLaCarga } from './cargaDeArranque.js';

export const enLaApp = () => Capacitor.isNativePlatform();

/** La imagen de arranque que pone `MainViewController.swift` (ver `iniciaNativo`). */
const ImagenDeArranque = registerPlugin('ImagenDeArranque');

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
let fondoPuesto = null; // true | false: si el GPS sigue en segundo plano (lo pide un entreno en curso)

/* SOLO CON UN ENTRENO EN CURSO EL GPS SIGUE CON LA APP EN EL FONDO (10 dic 2026, como Aura). Cada escucha dice si es de un entreno en curso (`enCurso`: la ruta
   de la carrera, aunque esté en pausa; un paso con GPS del plan; la sesión del plan con GPS; la ruta en silencio de los stickers) o solo de antes de salir (la
   señal, el punto azul). Sin ninguna en curso, el GPS no va en segundo plano (con el permiso «Al usar la app», al salir no sale la pastilla azul) y, cuando la
   app se va al fondo de verdad, el propio plugin detiene las lecturas y las retoma al volver (su parche, `didEnterBackground` / `willEnterForeground`: no con
   «inactiva», que también es el centro de control o el aviso del permiso, y sin depender de que la página siga despierta). El punto azul sale al instante con
   la última ubicación del iPhone (`ultimaUbicacionDelTelefono`). Sigue siendo UN solo GPS: el del plugin (que adopta el que encendió la app al abrir). */
const hayEnCurso = () => [...escuchas].some((e) => e.enCurso);
function ajustaFondo() {
  if (!encendido || !plugin) return;
  const quiere = hayEnCurso();
  if (quiere === fondoPuesto) return;
  fondoPuesto = quiere;
  plugin.setBackground?.({ enabled: quiere }).catch?.(() => {});
}

const nivelPedido = () => ([...escuchas].some((e) => e.precision !== 'baja') ? 'high' : 'low');
function ajustaPrecision() {
  if (!encendido || !plugin || escuchas.size === 0) return;
  const nivel = nivelPedido();
  if (nivel === nivelPuesto) return;
  nivelPuesto = nivel;
  plugin.setAccuracy?.({ level: nivel }).catch?.(() => {});
}

const aTodas = (f) => { for (const e of [...escuchas]) { try { f(e); } catch { /* una pantalla que falla no apaga a las demás */ } } };

async function enciende(reintento = false) {
  if (encendido && !reintento) return;
  encendido = true;
  try {
    plugin ??= (await import('@capgo/background-geolocation')).BackgroundGeolocation;
    // Mientras bajaba el plugin se apagó (se soltó la última escucha): no se arranca nada que luego nadie apague (revisión de la tanda 2, 10 dic 2026).
    if (!encendido) return;
    nivelPuesto = nivelPedido();
    fondoPuesto = null;
    // Sin `backgroundMessage`: el segundo plano lo decide `ajustaFondo` (la página y el plugin viajan juntos en la misma versión de la app).
    const arranque = plugin.start(
      { requestPermissions: true, stale: false, distanceFilter: 0, accuracy: nivelPuesto },
      (p, error) => {
        if (error) {
          /* «Ya estaba encendido» (ALREADY_STARTED, revisión de la Entrega 2, punto 11): el plugin lo contesta POR AQUÍ (`callback(null, error)`), no como
             excepción: el `catch` de abajo nunca lo veía. Una escucha que quedó de antes (la página se recargó): se suelta y se arranca otra vez, una sola vez.
             Si vuelve a pasar, se dice «sin señal» como cualquier otro error. */
          if (error.code === 'ALREADY_STARTED' && !reintento) { reinicia(); return; }
          aTodas((e) => e.alError?.(error.code === 'NOT_AUTHORIZED' ? 'negado' : 'sin_senal'));
          return;
        }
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
    ajustaFondo();
    await arranque;
  } catch {
    encendido = false;
    aTodas((x) => x.alError?.('sin_senal'));
  }
}

/** Suelta la escucha que quedó de antes y arranca otra (`ALREADY_STARTED`). Si mientras tanto se soltó la última pantalla, no arranca nada. */
async function reinicia() {
  await plugin?.stop?.().catch?.(() => {});
  if (encendido) enciende(true);
}

/** La última ubicación que ya tiene el iPhone, si es de hace 30 s o menos (`{ lat, lon, precision }`), o `null`. Para el punto azul al instante; nunca la de la app. */
export async function ultimaUbicacionDelTelefono() {
  try {
    plugin ??= (await import('@capgo/background-geolocation')).BackgroundGeolocation;
    const r = await plugin.ultimaUbicacion?.();
    return typeof r?.latitude === 'number' && typeof r?.longitude === 'number' ? { lat: r.latitude, lon: r.longitude, precision: r.accuracy } : null;
  } catch { return null; }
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
  // La última ubicación del iPhone (de hace 30 s o menos) para el punto azul al instante (10 dic 2026).
  ultimoConocido: () => ultimaUbicacionDelTelefono(),
  // `precision`: 'alta' (la de siempre) o 'baja'. Lo que devuelve para la escucha y, con `.precision(nivel)`, la cambia sin soltar el GPS.
  // `enCurso` (10 dic 2026): esta escucha es de un entreno en curso; con ella el GPS sigue con la app en el fondo (ver `ajustaFondo`).
  sigue(alPunto, alError, { precision = 'alta', enCurso = false } = {}) {
    const yo = { alPunto, alError, precision, enCurso };
    escuchas.add(yo);
    clearTimeout(apagar);
    if (ultimo && Date.now() - ultimo.en < PUNTO_VIGENTE_MS) Promise.resolve().then(() => { if (escuchas.has(yo)) alPunto(ultimo.punto); });
    enciende();
    ajustaPrecision();
    ajustaFondo();
    const parar = () => {
      escuchas.delete(yo);
      // Se fue la última escucha en curso: el segundo plano se quita YA, no hasta que se apague el GPS un minuto después (revisión de la tanda 2).
      ajustaFondo();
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

  /* La carrera con mapa nativa (Entrega 2, `lib/carreraNativa.js`): se pregunta desde ya si la trae esta app (así la pantalla de carrera sabe cuál usar sin
     esperar), y si la página se recargó con la pantalla nativa a la vista, se cierra (una carrera en curso sigue; la página la vuelve a abrir cuando toque). */
  if (Capacitor.getPlatform() === 'ios') carreraNativaDisponible().then((ok) => { if (ok) cierraCarreraNativa(); }).catch(() => {});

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
  /* La imagen de arranque del iPhone (FALLA 1, 16 dic 2026): la pone `MainViewController.swift` desde el primer cuadro y se quita aquí, sin animación,
     cuando debajo ya está pintada la misma pantalla en la web, más 100 ms (son idénticas: esperar no se nota). Ya no es la del plugin
     `@capacitor/splash-screen` (`launchShowDuration: 0`): ponía la suya tarde y por un momento se veía la web gris. Se repite por si una llamada no llega;
     si nada llega, la imagen se quita sola a los 10 s. */
  const sueltaLaCarga = esperaLaCarga(); // la salida no empieza hasta que se ve la web
  setTimeout(sueltaLaCarga, 1500);
  aparte(async () => {
    await cargaPintada();
    await new Promise((r) => { setTimeout(r, 100); });
    const quita = () => ImagenDeArranque.quita().catch(() => {});
    for (const ms of [250, 1000, 3000]) setTimeout(quita, ms);
    await quita();
    sueltaLaCarga();
  }, sueltaLaCarga);
}
