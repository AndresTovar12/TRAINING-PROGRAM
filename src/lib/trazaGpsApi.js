/* LA TRAZA DEL GPS SUBE SOLA (8 dic 2026). Toda carrera con mapa graba su traza (`lib/trazaGps.js`); al guardar la carrera, la traza se comprime (gzip) y sube al
   bucket PRIVADO `trazas` como `<cuenta>/<id del entreno>.json.gz`. Sirve para ajustar la pausa automática y el ritmo con carreras reales de muchos teléfonos.

   REGLAS:
     · NUNCA BLOQUEA NADA. El entreno se guarda igual si la traza falla. En la app va a la MISMA cola del teléfono que el entreno (detrás de él): sin señal se
       reintenta con las mismas esperas. Si el servidor la rechaza (no es falta de señal), se tira en silencio: nunca sale «no se pudo guardar».
     · INVISIBLE. No cuenta en «N cosas por subir» ni sale en la lista (`TIPOS_QUE_NO_SE_VEN` en `lib/colaDelTelefono.js`).
     · Al quedar en la cola se borra la copia de `localStorage`; al subir, la cola la quita. En la web (sin cola) sube directo y, si falla, se pierde.
     · Quién la ve: subir, cada cuenta solo a su carpeta; leer, solo el dueño (políticas de la migración `trazas_del_gps`). Se borra a los 90 días
       (`supabase/functions/limpia-trazas`, `DIAS_DE_TRAZA`).
   Se prueba con `scripts/prueba-traza-sube.mjs`. */
import { gzipSync, gunzipSync, strFromU8, strToU8 } from 'fflate';
import { esFaltaDeSenal, TodaviaNo } from './senal.js';

/** El tipo de cosa de la cola. */
export const TIPO_TRAZA_GPS = 'traza-gps';
export const BUCKET_DE_TRAZAS = 'trazas';

/** La ruta en el bucket: `<cuenta>/<id del entreno>.json.gz`. */
export const rutaDeTraza = (usuario, entrenoId) => `${usuario}/${entrenoId}.json.gz`;

// Base64 de bytes y de regreso, sin `Buffer` (en el teléfono no hay).
const aBase64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const deBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** La traza comprimida, en base64 (así cabe en la cola del teléfono: una carrera de una hora pesa ~100-200 KB en vez de ~1 MB). Puro. */
export const empacaTraza = (traza) => aBase64(gzipSync(strToU8(JSON.stringify(traza)), { level: 9 }));
/** Al revés (para las pruebas y `scripts/baja-trazas.mjs`). */
export const desempacaTraza = (b64) => JSON.parse(strFromU8(gunzipSync(deBase64(b64))));

/** La cosa de la cola de la traza de un entreno. `id` propio (`traza:<entreno>`): subirla dos veces no hace dos. */
export const cosaDeTraza = ({ usuario, entrenoId, traza, ahora = Date.now() }) => ({
  id: `traza:${entrenoId}`, tipo: TIPO_TRAZA_GPS, usuario, creadoEn: ahora, datos: { entrenoId, gz: empacaTraza(traza) },
});

const yaEstaba = (e) => String(e?.statusCode ?? e?.status ?? '') === '409' || /already exists|duplicate/i.test(String(e?.message ?? e?.error ?? ''));

/**
 * Sube una traza de la cola. `cliente`: el de Supabase (las pruebas ponen uno falso). Sin señal LANZA (la cola reintenta); con la sesión de otra cuenta lanza
 * `TodaviaNo` (espera a que vuelva); si el servidor la rechaza por otra cosa, devuelve `{ subida: false }` sin lanzar (se tira en silencio). Si ya estaba
 * (se reintentó tras una respuesta perdida), cuenta como subida.
 */
export async function subeTraza(cosa, { cliente, desdeLaCola = true } = {}) {
  const { entrenoId, gz } = cosa?.datos ?? {};
  if (!entrenoId || !gz) return { subida: false };
  if (desdeLaCola) {
    const { data: s } = await cliente.auth.getSession();
    const quien = s?.session?.user?.id;
    if (quien && quien !== cosa.usuario) throw new TodaviaNo('La sesión es de otra cuenta');
  }
  let error;
  try {
    ({ error } = await cliente.storage.from(BUCKET_DE_TRAZAS).upload(rutaDeTraza(cosa.usuario, entrenoId), deBase64(gz), { contentType: 'application/gzip', upsert: false }));
  } catch (e) { error = e; }
  if (!error || yaEstaba(error)) return { subida: true };
  if (esFaltaDeSenal(error, Number(error?.statusCode ?? error?.status) || undefined)) throw error;
  console.warn('traza del GPS: el servidor no la aceptó (se tira):', error?.message ?? error);
  return { subida: false };
}

/**
 * Al guardar la carrera: su traza (si grabó) a la cola, detrás del entreno; o, sin cola (la web, «Ver como»), directo y sin esperar. Nunca lanza.
 * `enLaCola`: `agregaALaCola` (devuelve `true` si quedó en el teléfono). `borra`: quita la copia de `localStorage`.
 */
export async function guardaTraza({ usuario, entrenoId, traza, enLaCola, cliente, borra = () => {} }) {
  try {
    if (!usuario || !entrenoId || !traza?.filas?.length) return false;
    const cosa = cosaDeTraza({ usuario, entrenoId, traza });
    if (enLaCola && await enLaCola(cosa)) { borra(); return true; }
    subeTraza(cosa, { cliente, desdeLaCola: false }).then((r) => { if (r?.subida) borra(); }).catch(() => {});
    return true;
  } catch (e) {
    console.warn('traza del GPS: no se pudo preparar', e?.message ?? e);
    return false;
  }
}
