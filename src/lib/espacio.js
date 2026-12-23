/* CUÁNTO PESA UN VIDEO, en palabras, y el máximo de UN archivo. Sin red ni React (se prueba en `scripts/prueba-espacio.mjs`).
   No hay límite total por coach (22 dic 2026; antes 10 GB + 7 GB por cliente): ver `docs/espacio-de-videos.md`. */

export const GB = 1e9;

/** Lo más que cabe en UN archivo: R2 acepta ~5 GB en una sola subida. Debe coincidir con `TOPE_POR_ARCHIVO_BYTES` de la función `r2-upload`. */
export const TOPE_POR_ARCHIVO_MB = 4800;

const redondea = (n) => Math.round(n * 10) / 10;

/** «2.1 GB», «350 MB»: lo que se le muestra a una persona. */
export function pesoDeVideo(bytes) {
  const b = Number(bytes) || 0;
  if (b >= GB) return `${redondea(b / GB).toLocaleString('es-MX')} GB`;
  return `${Math.round(b / 1e6).toLocaleString('es-MX')} MB`;
}

/** Aviso de un archivo que supera el tope de UNA subida; `null` si cabe. */
export function avisoSiEsMuyGrande(bytes) {
  const tope = TOPE_POR_ARCHIVO_MB * 1048576;
  if ((Number(bytes) || 0) <= tope) return null;
  return `Este archivo pesa ${pesoDeVideo(bytes)} y el máximo por archivo es ${pesoDeVideo(tope)} (una clase de ~80 minutos en 1080p). Grábala en 1080p o divídela en dos partes.`;
}
