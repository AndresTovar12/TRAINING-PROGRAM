/* EL GPS DENTRO DEL ENTRENO GUIADO (23 oct 2026, maqueta aprobada: https://claude.ai/artifact/XKxchXFgxojtxHj8yk7RHY). Dos cosas distintas:
     1. EL PASO CON GPS: un paso que pide 200 m o más (un sprint, un 400, un 1 km) se hace con mapa, como la carrera del registro libre. Menos de eso (un broad
        jump de 2 m, un drill de conos) es un paso normal: el GPS del teléfono se equivoca de 5 a 10 m y ahí estorba más de lo que ayuda.
     2. EL RECORRIDO: si la persona dijo que sí (se pregunta UNA vez), todo el entreno guarda por dónde se movió, aunque nunca vea un mapa, para que la activity
        card pueda llevar la línea (Andrés: «nada más por mero morbo, mera curiosidad»). La línea va completa (él decidió no recortar el principio ni el final)
        y nada en pantalla avisa que se graba (él decidió quitar la pastilla «guardando tu recorrido»).
   Todo lo de aquí es puro (sin pantalla ni navegador) para poder probarse: `scripts/prueba-recorrido.mjs`. */
import { agregaPunto, metrosEntrePuntos } from './ubicacion.js';
import { DEPORTES } from './metricas/deportes.js';

/** Desde cuántos metros un paso se hace con mapa y GPS. */
export const METROS_PARA_GPS = 200;

/** ¿Este paso del entreno se hace con GPS? Un ejercicio que termina por distancia y pide al menos `METROS_PARA_GPS` (de un rango, el menor). */
export function esPasoConGps(paso) {
  // `sinGps`: un paso de la lista en la alberca, la bici fija o la caminadora (ver `pasosDeLaLista.js`): el teléfono no se mueve con el atleta.
  return !!paso && paso.tipo === 'ejercicio' && !paso.sinGps && paso.termina?.por === 'distancia' && Number(paso.termina.min) >= METROS_PARA_GPS;
}

/** Los metros que pide el paso (de un rango, el menor: «400-600 m» se da por hecho a los 400). */
export const metrosDelPaso = (paso) => (esPasoConGps(paso) ? Number(paso.termina.min) : null);

/** Con más puntos que esto, la línea se adelgaza: para una tarjeta de Instagram sobran, y todo lo de la persona se guarda junto (cuidar el peso). */
export const MAX_PUNTOS = 300;
const cinco = (v) => Math.round(v * 1e5) / 1e5;

/**
 * La ruta lista para guardarse en el entreno (`entreno.ruta`), con la forma que ya usan los stickers (`{ lat: [], lon: [] }`), o `null` si no hay
 * ningún punto. Un solo punto también se guarda (3 dic 2026): el sticker lo pinta como un puntito (caminadora, bici fija, alberca).
 * Si son muchos, se toma uno de cada N y SIEMPRE el último (la línea termina donde terminó).
 */
export function rutaParaGuardar(muestras, max = MAX_PUNTOS) {
  const pts = (muestras ?? []).filter((m) => typeof m?.lat === 'number' && typeof m?.lon === 'number');
  if (pts.length < 1) return null;
  const paso = Math.max(1, Math.ceil(pts.length / max));
  const elegidos = pts.filter((_, i) => i % paso === 0);
  if (elegidos[elegidos.length - 1] !== pts[pts.length - 1]) elegidos.push(pts[pts.length - 1]);
  return { lat: elegidos.map((p) => cinco(p.lat)), lon: elegidos.map((p) => cinco(p.lon)) };
}

/** Los metros entre los puntos de `muestras` (`[{ lat, lon }]`), en línea recta de uno a otro. */
export function largoDeMuestras(muestras) {
  const pts = (muestras ?? []).filter((m) => typeof m?.lat === 'number' && typeof m?.lon === 'number');
  let m = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const k = Math.cos(((pts[i].lat + pts[i - 1].lat) / 2) * (Math.PI / 180));
    m += Math.hypot(pts[i].lat - pts[i - 1].lat, (pts[i].lon - pts[i - 1].lon) * k) * 111320;
  }
  return m;
}

/**
 * LA LÍNEA DEL ENTRENO, SIEMPRE SIN PREGUNTAR (3 dic 2026). Lo que se guarda en `registro.ruta`, o `null`:
 *   · 200 m o más EN TOTAL: la línea, en cualquier entreno.
 *   · Menos de 200 m y la sesión NO trae cardio: nada (es el temblor del GPS dentro de un gimnasio).
 *   · Menos de 200 m y SÍ trae cardio (de cualquier tipo): lo que haya; sin moverse (caminadora, bici fija, alberca), un solo punto: el puntito.
 */
export function rutaDelEntreno(muestras, { conCardio = false } = {}) {
  const ruta = rutaParaGuardar(muestras);
  if (!ruta) return null;
  if (largoDeMuestras(muestras) >= METROS_PARA_GPS) return ruta;
  // La marca `cardio` le dice a los stickers que esta línea corta (o el puntito) sí va (`rutaDe` en `lib/stickers/ficha.js`).
  return conCardio ? { ...ruta, cardio: true } : null;
}

/* LOS TRAMOS: NUNCA UNA RECTA ENTRE DOS LUGARES (16 dic 2026). Caminar 60 m en un lugar, salir y reabrir el entreno a 5 km sumaba 5,127 m y dibujaba una recta de
   5,009 m: los puntos nuevos se pegaban a los viejos. Ahora, en el teléfono, el recorrido va en tramos (`{ tramos: [[muestras], …] }`). Un tramo nuevo empieza
   si el punto queda a más de `SALTO_M` del lugar REAL de la última muestra y además es el primero desde que se abrió la pantalla, o pasaron más de `SALTO_S`
   desde la última. A la sesión (`registro.ruta`) va solo el tramo más largo. La regla de los 200 m caminados (ida y vuelta cuenta) no cambia. */
export const SALTO_M = 200;
export const SALTO_S = 60;
const realDe = (x) => (x.r ? { lat: x.r[0], lon: x.r[1] } : x);

/** ¿La sesión trae cardio (de cualquier tipo)? Decide si una línea de menos de 200 m se guarda (ver `rutaDelEntreno`). `plan`: el de `pasosDeLaSesion`. */
export const sesionConCardio = (plan) => !!DEPORTES[plan?.deporte]?.distancia
  || (plan?.pasos ?? []).some((p) => p.tipo === 'ejercicio' && (p.deLaLista || p.termina?.por === 'distancia'));

/** Los tramos de lo guardado en el teléfono. Una lista suelta (el formato de antes) es un tramo. */
export function leeTramos(guardado) {
  if (Array.isArray(guardado)) return guardado.length ? [guardado] : [];
  return Array.isArray(guardado?.tramos) ? guardado.tramos.filter((t) => Array.isArray(t) && t.length) : [];
}

/** Suma un punto al tramo actual (con `agregaPunto`), o empieza uno nuevo (ver arriba). Devuelve los mismos `tramos` si el punto no entró. */
export function agregaAlRecorrido(tramos, punto, t, { recienAbierto = false } = {}) {
  const actual = tramos[tramos.length - 1] ?? [];
  const ultima = actual[actual.length - 1];
  if (ultima && typeof punto?.lat === 'number' && typeof punto?.lon === 'number') {
    const lejos = metrosEntrePuntos(realDe(ultima), punto) > SALTO_M;
    if (lejos && (recienAbierto || Math.floor(t) - ultima.t > SALTO_S)) {
      const nuevo = agregaPunto([], punto, t); // como primer punto: exige la precisión de arranque
      return nuevo.length ? [...tramos, nuevo] : tramos;
    }
  }
  const nuevas = agregaPunto(actual, punto, t);
  if (nuevas === actual) return tramos;
  return tramos.length ? [...tramos.slice(0, -1), nuevas] : [nuevas];
}

/** El tramo que se guarda: el más largo en metros caminados (si empatan, el último). */
export function tramoPrincipal(tramos) {
  let mejor = null; let largo = -1;
  for (const tr of tramos ?? []) { const m = largoDeMuestras(tr); if (m >= largo) { mejor = tr; largo = m; } }
  return mejor ?? [];
}

/** La ruta guardada, en muestras otra vez (`[{ t, lat, lon }]`), para seguir sumándole puntos si el entreno se retoma. */
export function muestrasDeRuta(ruta) {
  if (!ruta || !Array.isArray(ruta.lat) || !Array.isArray(ruta.lon)) return [];
  const n = Math.min(ruta.lat.length, ruta.lon.length);
  return Array.from({ length: n }, (_, i) => ({ t: i * 2, lat: ruta.lat[i], lon: ruta.lon[i] }));
}

/**
 * Lo que se ve mientras corre el paso: cuántos metros faltan, la parte hecha (0 a 1) y si ya llegó.
 * `recorridos`: los metros que lleva (del GPS). `meta`: los metros que pide el paso.
 */
export function avanceDelPaso(recorridos, meta) {
  const hechos = Math.max(0, Math.round(Number(recorridos) || 0));
  const total = Math.max(1, Math.round(Number(meta) || 0));
  return { faltan: Math.max(0, total - hechos), parte: Math.min(1, hechos / total), llego: hechos >= total };
}

/** ¿Se perdió la señal? Pasaron más de `limiteS` segundos desde el último punto bueno mientras se corre. */
export const SEGUNDOS_SIN_SENAL = 5;
export const sinSenal = (ultimoPuntoMs, ahoraMs, limiteS = SEGUNDOS_SIN_SENAL) => Number.isFinite(ultimoPuntoMs) && ahoraMs - ultimoPuntoMs > limiteS * 1000;

const A_METROS = { m: 1, km: 1000, yd: 0.9144 };
/** Los metros medidos, dichos en la unidad del paso (1 km se anota «1.02», no «1020»), como texto para el registro. */
export function cantidadEnUnidad(metros, unidad = 'm') {
  const k = A_METROS[unidad] ?? 1;
  const v = (Number(metros) || 0) / k;
  return String(k === 1 ? Math.round(v) : Math.round(v * 100) / 100);
}

/**
 * El ritmo que pidió el coach, en segundos por kilómetro: «4:30 min/km» o un rango «4:25-4:35 min/km». `{ min, max }` (min = el más rápido), o `null` si lo que
 * pidió no es un ritmo («100% intensidad»). Un ritmo suelto se acepta con 5 segundos de margen a cada lado, como en el diseño del coach (4:30 → 4:25–4:35).
 */
const MARGEN_DE_RITMO = 5;
export function ritmoObjetivo(texto) {
  const m = /(\d{1,2}):(\d{2})(?:\s*[-–]\s*(\d{1,2}):(\d{2}))?\s*min\s*\/\s*km/i.exec(String(texto ?? ''));
  if (!m) return null;
  const a = Number(m[1]) * 60 + Number(m[2]);
  const b = m[3] !== undefined ? Number(m[3]) * 60 + Number(m[4]) : a;
  const min = Math.min(a, b); const max = Math.max(a, b);
  return min === max ? { min: min - MARGEN_DE_RITMO, max: max + MARGEN_DE_RITMO } : { min, max };
}

/**
 * LA META DE TIEMPO DE UN TRAMO (4 dic 2026, pantalla del tramo): lo que el atleta ve como «meta» junto al tiempo de este tramo.
 *   · el coach puso «en menos de» (`limiteSeg`): esa;
 *   · puso un ritmo («4:30 min/km», o un rango «4:20-4:30 min/km»): el lado LENTO × la distancia (4:30/km en 400 m = 1:48), sin margen;
 *   · nada: `null` (entonces se ven el tiempo del tramo y el ritmo).
 */
export function segundosDeMeta({ limiteSeg = null, carga = '', metros = null } = {}) {
  if (Number(limiteSeg) > 0) return Math.round(Number(limiteSeg));
  const m = /(\d{1,2}):(\d{2})(?:\s*[-–]\s*(\d{1,2}):(\d{2}))?\s*min\s*\/\s*km/i.exec(String(carga ?? ''));
  if (!m || !(Number(metros) > 0)) return null;
  const a = Number(m[1]) * 60 + Number(m[2]);
  const b = m[3] !== undefined ? Number(m[3]) * 60 + Number(m[4]) : a;
  return Math.round((Math.max(a, b) * Number(metros)) / 1000);
}

/**
 * Cómo va el ritmo de ahora contra lo que pidió el coach: `estado` ('bien' | 'rapido' | 'lento'), `pos` (0 = lento … 1 = rápido, para el marcador del medidor) y
 * `zona` (de dónde a dónde va lo bueno en ese mismo eje). `null` sin ritmo medido o sin objetivo.
 */
export function estadoDeRitmo(sKm, objetivo) {
  if (!(sKm > 0) || !objetivo) return null;
  const ancho = Math.max(objetivo.max - objetivo.min, 10);
  const lento = objetivo.max + ancho * 0.75;
  const rapido = objetivo.min - ancho * 0.75;
  const eje = lento - rapido;
  const en = (v) => Math.min(1, Math.max(0, (lento - v) / eje));
  return {
    estado: sKm < objetivo.min ? 'rapido' : (sKm > objetivo.max ? 'lento' : 'bien'),
    pos: en(sKm),
    zona: [en(objetivo.max), en(objetivo.min)],
  };
}

/** Lo que pide un paso en una línea, como la dice el coach: «400 m a 4:30 min/km» (un ritmo va con «a»; otra carga, con «·»). */
export function pedidoEnUnaLinea(cantidad, carga) {
  const c = String(carga ?? '').trim();
  if (!c) return String(cantidad ?? '');
  return `${cantidad} ${ritmoObjetivo(c) ? 'a' : '·'} ${c}`.trim();
}
