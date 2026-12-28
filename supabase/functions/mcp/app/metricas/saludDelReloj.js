/* LO QUE EL RELOJ MIDE CUANDO NO ENTRENA (27 dic 2026): los números de la pestaña «Salud» de Entrenos y métricas, y los que dice el conector de IA. Las dos piden lo mismo
   aquí. Puro: no importa nada de la app (ni `@/`). `recuperacion`: las filas de `recuperacion_diaria`, de la más vieja a la más nueva. */
import { sumaDias } from './forma.js';

/** Los periodos que se pueden pedir, en días. */
export const PERIODOS_DE_SALUD = [{ id: 30, titulo: '30 días' }, { id: 90, titulo: '3 meses' }, { id: 180, titulo: '6 meses' }];
/** La franja de «lo normal» de cada línea, alrededor de su mediana. */
export const FRANJA_NORMAL = { fc_reposo: (b) => [b - 3, b + 3], hrv_ms: (b) => [b * 0.9, b * 1.1] };
/** Las demás medidas: `[campo, etiqueta, unidad, decimales]`. */
export const OTRAS_MEDIDAS = [
  ['vo2max', 'VO₂ máx', 'ml/kg/min', 1], ['pasos', 'pasos al día (7 d)', '', 0], ['peso_kg', 'peso', 'kg', 1], ['spo2', 'oxígeno en sangre', '%', 0], ['frec_respiratoria', 'respiraciones', 'por min', 1],
];
/** Cuántas noches se enseñan, como mucho. */
const NOCHES = 14;

const media = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
export const mediana = (v) => { const o = [...v].sort((a, b) => a - b); const m = Math.floor(o.length / 2); return o.length ? (o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2) : null; };

/** `[desde, hasta]` de lo normal de un campo en esas filas, o `null`. */
export function loNormalDe(filas, campo) {
  const valores = filas.filter((f) => typeof f[campo] === 'number' && f[campo] > 0).map((f) => f[campo]);
  const base = FRANJA_NORMAL[campo] ? mediana(valores) : null;
  return base ? FRANJA_NORMAL[campo](base) : null;
}

/**
 * `{ desde, filas, sueno7, noches, otras }` de los últimos `dias`:
 *   filas    las del periodo
 *   sueno7   horas de sueño por noche, promedio de los últimos 7 días con fila (`null` sin datos)
 *   noches   las últimas 14 con dato: `{ dia, total, profundo, rem, resto, conFases }`, en horas
 *   otras    `{ c, etiqueta, unidad, valor }`: el último dato (los pasos, el promedio de 7)
 */
export function saludDelPeriodo(recuperacion, { hoy, dias }) {
  const desde = sumaDias(hoy, -dias);
  const filas = (recuperacion ?? []).filter((f) => f.dia >= desde && f.dia <= hoy);
  const noches = filas.filter((f) => f.sueno_s > 0).slice(-NOCHES).map((f) => {
    const profundo = f.sueno_profundo_s ?? 0;
    const rem = f.sueno_rem_s ?? 0;
    return { dia: f.dia, total: f.sueno_s / 3600, profundo: profundo / 3600, rem: rem / 3600, resto: Math.max(0, f.sueno_s - profundo - rem) / 3600, conFases: !!(profundo || rem) };
  });
  const sueno7 = media(filas.slice(-7).filter((f) => f.sueno_s > 0).map((f) => f.sueno_s / 3600));
  const otras = OTRAS_MEDIDAS.map(([c, etiqueta, unidad, dec]) => {
    const vals = filas.filter((f) => typeof f[c] === 'number' && f[c] > 0);
    if (!vals.length) return null;
    const v = c === 'pasos' ? media(vals.slice(-7).map((f) => f[c])) : vals[vals.length - 1][c];
    return { c, etiqueta, unidad, valor: (Math.round(v * 10 ** dec) / 10 ** dec).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) };
  }).filter(Boolean);
  return { desde, filas, sueno7, noches, otras };
}

/** «+0.4 vs lo normal»: los últimos 7 días contra lo de siempre de esa persona. `enPorciento`: la HRV y el sueño se comparan en por ciento. `''` sin diferencia. */
export const contraLoNormal = (medida, enPorciento = false) => (medida?.diferencia
  ? `${medida.diferencia > 0 ? '+' : '−'}${enPorciento ? `${Math.abs(Math.round(medida.diferencia * 100))} %` : Math.abs(medida.diferencia)} vs lo normal` : '');
