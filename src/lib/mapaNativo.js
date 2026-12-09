/* LO PURO DEL MAPA NATIVO DE APPLE (25 oct 2026). Aquí no hay plugin ni pantalla: solo las cuentas y las decisiones, para poder probarlas con datos falsos
   (`scripts/prueba-mapa-nativo.mjs`). Lo que sí toca el teléfono vive en `features/libre/MapaNativo.jsx`.

   El mapa nativo SOLO existe dentro de la app de iPhone. En la web y si algo falla se queda el mapa de siempre (MapLibre), porque Andrés quiere la app nativa
   pero la web no puede quedarse sin mapa. */

import { Capacitor } from '@capacitor/core';

/* LA LÍNEA DEL RECORRIDO «CON BRILLO» (pantalla de carrera, 2 nov 2026; maqueta WVcKiJ2JhyChJqLwP3bhHD). Tres capas, de abajo hacia arriba: el halo (el azul,
   ancho y translúcido), el borde oscuro que la despega del mapa y la línea, con degradado de claro en la salida a fuerte en la punta. Las mismas medidas en el mapa
   de Apple (`capasDeRuta`, el parche del plugin) y en el de la web (`MapaDeCarrera.jsx`). En el de Apple el halo va sin difuminar (MapKit no difumina líneas). */
export const AZUL_DE_ACCION = '#2F55F0';
export const LINEA_CON_BRILLO = {
  halo: { color: AZUL_DE_ACCION, opacidad: 0.45, grosor: 18, difuminado: 5 },
  borde: { color: '#0B0C12', opacidad: 0.9, grosor: 12 },
  linea: { grosor: 7.5, salida: '#7FA0FF', punta: AZUL_DE_ACCION },
};

/** Lo que se le manda a `addPolylines` del mapa de Apple: las tres capas en orden (la última queda encima) con la misma ruta, y el punto blanco de la salida en la de
    arriba. `ruta: true` le da a cada capa su margen (lo ancho no se corta en la orilla). Un iPhone con la app vieja ignora lo nuevo y dibuja tres líneas lisas. */
export function capasDeRuta(path) {
  const { halo, borde, linea } = LINEA_CON_BRILLO;
  return [
    { path, ruta: true, strokeColor: halo.color, strokeOpacity: halo.opacidad, strokeWeight: halo.grosor },
    { path, ruta: true, strokeColor: borde.color, strokeOpacity: borde.opacidad, strokeWeight: borde.grosor },
    { path, ruta: true, strokeColor: linea.punta, strokeWeight: linea.grosor, gradientColors: [linea.salida, linea.punta], startDot: true },
  ];
}
export const ZOOM_INICIAL = 17.5;
/** Al seguir al corredor el mapa se acerca más y se inclina en 3D (como Aura); en el resumen se ve plano y encuadrado. */
export const ZOOM_SIGUE = 18.8; // 25 oct 2026: a 17.5 el punto se veía «muy lejos» en el iPhone de Andrés (se cuentan ~150 m de ancho de pantalla)
export const ANGULO_3D = 45;
/** Sin ninguna ubicación conocida: todo México, no una calle al azar del Zócalo. */
export const CENTRO_SIN_DATOS = { lat: 23.6, lng: -102.5 };
export const ZOOM_SIN_DATOS = 5;
/** Si el mapa nativo no avisa que está listo en este tiempo, se usa el de siempre (con 4 s fallaba en frío, la primera vez que se abría). */
export const ESPERA_MAXIMA_MS = 8000;
/** La ruta se vuelve a mandar al mapa como mucho una vez por segundo. */
export const INTERVALO_RUTA_MS = 1000;
/** Una carrera larga junta miles de puntos; al mapa le basta con unos cientos para dibujar la misma línea. */
export const MAX_PUNTOS_RUTA = 700;
/** Lo más pequeño que puede ser el encuadre del resumen (en grados, ≈ 650 m): una salida corta no se acerca hasta ver un solo edificio. */
export const MINIMO_ENCUADRE_GRADOS = 0.006;

/** ¿Estamos dentro de la app de iPhone? (el mapa de Apple solo existe ahí) */
export const usaMapaNativo = () => {
  try { return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'; } catch { return false; }
};

const esNumero = (n) => typeof n === 'number' && Number.isFinite(n);

/** Las muestras de la carrera (`{lat, lon}`, ver `lib/ubicacion.js`) como puntos del mapa (`{lat, lng}`), con la velocidad y el rumbo del GPS si los traen
    (`vel`, `rumbo`: el cono del corredor apunta con el rumbo cuando va rápido) y su error (`precision`, metros: el círculo de precisión del punto).
    Lo que no sea una coordenada válida se descarta. */
export const puntosDeMuestras = (muestras) => (muestras ?? [])
  .filter((m) => m && esNumero(m.lat) && esNumero(m.lon) && Math.abs(m.lat) <= 90 && Math.abs(m.lon) <= 180)
  .map((m) => ({ lat: m.lat, lng: m.lon, ...(esNumero(m.vel) ? { vel: m.vel } : {}), ...(esNumero(m.rumbo) ? { rumbo: m.rumbo } : {}), ...(esNumero(m.pre) ? { precision: m.pre } : {}) }));

/** Deja a lo mucho `max` puntos repartidos parejo, siempre con el primero y el último (el final de la ruta no se pierde). */
export function adelgazaRuta(puntos, max = MAX_PUNTOS_RUTA) {
  if (puntos.length <= max || max < 3) return puntos;
  const salida = [];
  const paso = (puntos.length - 1) / (max - 1);
  for (let i = 0; i < max - 1; i += 1) salida.push(puntos[Math.round(i * paso)]);
  salida.push(puntos[puntos.length - 1]);
  return salida;
}

/** Dónde se guarda la última ubicación conocida (la deja `useUbicacionActual`): `{ lat, lon, en }` (`en`: la hora en ms, desde el 8 dic 2026). Solo centra el
    mapa al abrir: el puntito nunca va ahí (sale cuando llega el GPS real). */
export const LLAVE_ULTIMA_UBICACION = 'tl:ultima-ubicacion';

/** La última ubicación guardada como `{lat, lng, en?}` (`en`: cuándo, en ms; las guardadas antes del 8 dic 2026 no la traen), o null. Recibe el texto tal cual
    (puro, para probarse). */
export function ubicacionGuardada(texto) {
  try {
    const g = JSON.parse(texto ?? 'null');
    return g && esNumero(g.lat) && esNumero(g.lon) ? { lat: g.lat, lng: g.lon, ...(esNumero(g.en) ? { en: g.en } : {}) } : null;
  } catch { return null; }
}

/** La última ubicación guardada en este teléfono (`{lat, lng}` o null). La ÚNICA que leen los mapas y el «antes de salir». */
export const leeUbicacionGuardada = () => {
  try { return ubicacionGuardada(localStorage.getItem(LLAVE_ULTIMA_UBICACION)); } catch { return null; }
};

/* EL TIPO DE MAPA (estándar, satelital o híbrido) que eligió la última vez, en este teléfono. Se cambia desde el botón de capas del mapa o desde «Ajustes» de la
   carrera (2 nov 2026): los dos avisan con `AVISO_TIPO_DE_MAPA` y el mapa abierto lo pone en el acto. */
export const AVISO_TIPO_DE_MAPA = 'tl:tipo-de-mapa';
export const TIPOS_DE_MAPA = [['Normal', 'Estándar'], ['Satellite', 'Satelital'], ['Hybrid', 'Híbrido']];
export const leeTipoDeMapa = () => { try { return localStorage.getItem('tl:tipo-de-mapa') || 'Normal'; } catch { return 'Normal'; } };
export function guardaTipoDeMapa(tipo) {
  try { localStorage.setItem('tl:tipo-de-mapa', tipo); } catch { /* sin almacenamiento: solo se olvida la elección */ }
  window.dispatchEvent(new CustomEvent(AVISO_TIPO_DE_MAPA, { detail: { tipo } }));
}

/** Dónde abre el mapa: la última muestra de la ruta, si no la última ubicación conocida, y solo si no hay nada, todo México (con `conocido: false`). */
export function inicioDelMapa(puntos, guardada, zoom = ZOOM_INICIAL) {
  const centro = puntos.at(-1) ?? guardada ?? null;
  if (centro) return { centro, zoom, conocido: true };
  return { centro: CENTRO_SIN_DATOS, zoom: ZOOM_SIN_DATOS, conocido: false };
}

/** Cómo encuadrar la ruta entera (resumen): un punto → centrar; varios → la caja que los contiene, nunca más chica que `minimo` grados. */
export function encuadre(puntos, minimo = MINIMO_ENCUADRE_GRADOS) {
  if (!puntos.length) return null;
  let sur = Infinity; let norte = -Infinity; let oeste = Infinity; let este = -Infinity;
  for (const p of puntos) {
    if (p.lat < sur) sur = p.lat;
    if (p.lat > norte) norte = p.lat;
    if (p.lng < oeste) oeste = p.lng;
    if (p.lng > este) este = p.lng;
  }
  const centro = { lat: (sur + norte) / 2, lng: (oeste + este) / 2 };
  if (puntos.length === 1) return { tipo: 'punto', centro };
  const mitadLat = Math.max((norte - sur) / 2, minimo / 2);
  const mitadLng = Math.max((este - oeste) / 2, minimo / 2);
  return {
    tipo: 'caja', centro,
    southwest: { lat: centro.lat - mitadLat, lng: centro.lng - mitadLng },
    northeast: { lat: centro.lat + mitadLat, lng: centro.lng + mitadLng },
  };
}

/** ¿Hay que mandar la ruta al mapa ahora, esperar o nada? `clave` resume lo que se dibuja (cuántos puntos, el último y si sigue al corredor): si no cambió, no hay nada que mandar. */
export function planDeEnvio({ ahora, ultimoEnvioMs, claveActual, claveEnviada, intervaloMs = INTERVALO_RUTA_MS }) {
  if (claveActual === claveEnviada) return { accion: 'nada', esperaMs: 0 };
  const falta = (ultimoEnvioMs ?? 0) + intervaloMs - ahora;
  return falta <= 0 ? { accion: 'ahora', esperaMs: 0 } : { accion: 'esperar', esperaMs: falta };
}

export const claveDeRuta = (puntos, sigue) => {
  const u = puntos.at(-1);
  return `${puntos.length}|${u ? `${u.lat},${u.lng}` : '-'}|${sigue ? 1 : 0}`;
};

// Una promesa con tiempo límite. Vive en `lib/tiempoLimite.js` (también la usan el almacén del teléfono y el reloj); aquí se sigue exportando para el mapa.
export { conTiempoLimite } from './tiempoLimite.js';

/** Pone en fila las operaciones del mapa nativo (crear y destruir) para que nunca haya dos a la vez: React, en desarrollo, monta y desmonta rápido. Una que falle no detiene la fila. */
export function creaFila() {
  let cola = Promise.resolve();
  return (tarea) => {
    const mia = cola.then(() => tarea());
    cola = mia.catch(() => {});
    return mia;
  };
}

/** Distancia aproximada en metros entre dos puntos `{lat, lng}` (suficiente para unos cuantos metros de carrera). */
export function metrosEntre(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

/** Hacia dónde va el corredor (grados desde el norte, en el sentido del reloj): del último punto que quede al menos a `minimoM` metros, al último. Parado o sin
    ruta: `null` (el mapa se queda como está). Con esto el mapa gira con la dirección de la carrera, sin depender del seguimiento de MapKit. */
export function rumboDeRuta(puntos, minimoM = 8) {
  const ultimo = puntos.at(-1);
  if (!ultimo) return null;
  for (let i = puntos.length - 2; i >= 0; i -= 1) {
    const p = puntos[i];
    if (metrosEntre(p, ultimo) >= minimoM) {
      const rad = Math.PI / 180;
      const y = Math.sin((ultimo.lng - p.lng) * rad) * Math.cos(ultimo.lat * rad);
      const x = Math.cos(p.lat * rad) * Math.sin(ultimo.lat * rad) - Math.sin(p.lat * rad) * Math.cos(ultimo.lat * rad) * Math.cos((ultimo.lng - p.lng) * rad);
      return (Math.atan2(y, x) / rad + 360) % 360;
    }
  }
  return null;
}

/* La clase que esconde la app de abajo (#root) mientras un mapa a pantalla completa está a la vista. Se lleva la cuenta de QUIÉN la pidió: la clase solo está
   puesta mientras haya al menos un mapa vivo que la pidió. Antes era un interruptor suelto y un mapa que se cerraba a medio arrancar la dejaba puesta: la app de
   abajo se quedaba escondida y con ella el aviso «¿Descartar esta salida?» (vive en #root), así que «Descartar» parecía no hacer nada. */
const CLASE_PANTALLA = 'mapa-nativo-pantalla';
const conClase = new Set();
const pintaClase = () => { try { document.documentElement.classList.toggle(CLASE_PANTALLA, conClase.size > 0); } catch { /* sin documento */ } };
export const ponClase = (quien) => { conClase.add(quien); pintaClase(); };
export const quitaClase = (quien) => { conClase.delete(quien); pintaClase(); };
/** Por si acaso: una pantalla SIN mapa grande (el resumen) se asegura de que la app de abajo se vea. */
export const limpiaPantallaDeMapa = () => { conClase.clear(); pintaClase(); };

/** La diferencia más corta entre dos rumbos (grados): de -180 a 180. */
export const diferenciaDeRumbo = (a, b) => (((b - a + 540) % 360) + 360) % 360 - 180;

/** Suaviza la brújula: se acerca al valor nuevo una fracción `k` por vez, por el camino corto (355° → 5° no da la vuelta entera). Sin valor previo, el nuevo. */
export const suavizaRumbo = (actual, nuevo, k = 0.35) => (actual == null ? nuevo : (actual + k * diferenciaDeRumbo(actual, nuevo) + 360) % 360);
