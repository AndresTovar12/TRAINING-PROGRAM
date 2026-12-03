/**
 * EDITAR ETIQUETAS (3 dic 2026, aprobado por Andrés; prueba interactiva https://claude.ai/artifact/BcE3U8wwLd7rNDKzgSTAL9). Lo puro, sin pantalla:
 *
 *   · `tonosDeEtiqueta(hex)`: los cuatro tonos de la tarjeta de «Hoy te toca» en la hoja de la etiqueta (toma TODO el color elegido).
 *   · `reetiqueta(valor, cambio)`: cambia la copia de la etiqueta en cada sesión de un plan (o de cualquier cosa que traiga sesiones). Es la MISMA regla que
 *     la función de la base `tl_reetiqueta` (docs/sql/2026-12-03-editar-etiquetas.sql): la base cambia lo guardado y esto cambia lo que un editor tiene abierto,
 *     para que al guardar no regrese el nombre viejo.
 *
 * Cada sesión guarda una COPIA de su etiqueta (`cat`, `catNombre`, `catColor`, `catIcono`; desde hoy también `catTipoId` en las propias). Editar una etiqueta
 * reescribe esa copia en las sesiones del coach.
 */
import { normaliza } from './iconosDeTipo.js';

/* ---------------- Los tonos de la tarjeta ---------------- */

const ES_HEX = /^#[0-9a-f]{6}$/i;

function hexAHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslARgb(h, s, l) {
  const hh = (((h % 360) + 360) % 360) / 360;
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canal = (t0) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [canal(hh + 1 / 3), canal(hh), canal(hh - 1 / 3)];
}

const aHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
const luz = ([r, g, b]) => {
  const c = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};
/** El contraste de la letra BLANCA sobre un color [r, g, b] (0 a 1). */
export const contrasteConBlanco = (rgb) => 1.05 / (luz(rgb) + 0.05);

/**
 * `{ c1, c2, c3, sh, contraste }` para un color #RRGGBB, o `null` si no lo es (ahí la tarjeta se queda azul como antes).
 *   c2 arriba · c1 abajo · c3 el brillo de la esquina · sh la sombra (con su alfa) · contraste el de la letra blanca sobre c2.
 * El cálculo es el de la spec, tal cual (probado con los 10 `COLORES_TIPO`): en naranja y amarillo el contraste pedido es 3.6, porque el nombre es letra
 * grande (WCAG pide 3); con 4.5 se veían café. Andrés lo aprobó así.
 */
export function tonosDeEtiqueta(hex) {
  if (!ES_HEX.test(hex || '')) return null;
  const [h, s0] = hexAHsl(hex);
  const calido = h >= 18 && h <= 62;
  const s = s0 < 0.15 ? s0 : (calido ? 1 : Math.min(0.92, Math.max(0.62, s0)));
  const meta = calido ? 3.6 : 4.6;
  let L = 0.6;
  while (L > 0.05 && contrasteConBlanco(hslARgb(h, s, L)) < meta) L = Math.round((L - 0.01) * 100) / 100;
  const c2 = hslARgb(h, s, L);
  const c1 = hslARgb(calido ? h - 14 : h + 8, Math.min(1, s + 0.05), Math.max(0.1, L - (calido ? 0.1 : 0.13)));
  const c3 = hslARgb(calido ? h + 6 : h, Math.min(1, s + 0.05), calido ? 0.66 : 0.7);
  const sombra = hslARgb(h, s, L * 0.6);
  const [r, g, b] = sombra.map((v) => Math.round(v * 255));
  return { c1: aHex(c1), c2: aHex(c2), c3: aHex(c3), sh: `rgba(${r},${g},${b},0.4)`, contraste: contrasteConBlanco(c2) };
}

/**
 * Los tonos del BOTÓN DE LA FLECHA del editor (3 dic 2026, «Encabezado de sesión · acabado»): el mismo cálculo de `tonosDeEtiqueta`, pero menos saturado
 * para un botón chico. `{ c1, c2, sh, contraste }` o `null` si el color no es #RRGGBB (ahí el botón va en el azul de la app). Gym ≈ #8062CB → #6A3EBB.
 */
export function tonosDelBoton(hex) {
  if (!ES_HEX.test(hex || '')) return null;
  const [h, s0] = hexAHsl(hex);
  const calido = h >= 18 && h <= 62;
  const s = s0 < 0.15 ? s0 : (calido ? 0.9 : Math.min(0.5, s0));
  const meta = calido ? 3.6 : 4.6;
  let L = 0.6;
  while (L > 0.05 && contrasteConBlanco(hslARgb(h, s, L)) < meta) L = Math.round((L - 0.01) * 100) / 100;
  const c2 = hslARgb(h, s, L);
  const c1 = hslARgb(calido ? h - 12 : h + 4, s, Math.max(0.1, L - 0.1));
  const [r, g, b] = hslARgb(h, s, L * 0.6).map((v) => Math.round(v * 255));
  return { c1: aHex(c1), c2: aHex(c2), sh: `rgba(${r},${g},${b},0.45)`, contraste: contrasteConBlanco(c2) };
}

/* ---------------- Cambiar la copia en las sesiones ---------------- */

// Una sesión (un día de un plan, un workout de Mis planes): trae `cat` y algo de día. Así no se toca un objeto que solo se llame igual.
const esSesion = (o) => o && typeof o === 'object' && !Array.isArray(o) && 'cat' in o
  && ('day' in o || 'name' in o || 'exercises' in o || 'tramos' in o || 'hibrido' in o || 'deporte' in o);

/**
 * ¿Esta sesión lleva la etiqueta que cambia? `cambio`:
 *   { modo: 'propio', tipoId, viejo }   la del coach: por `catTipoId`, o (sesiones de antes, sin él) por cat 'otro' y el nombre ANTERIOR normalizado;
 *   { modo: 'app', slug }               la de la app: por `cat === slug`.
 */
export function llevaLaEtiqueta(dia, cambio) {
  if (!esSesion(dia)) return false;
  if (cambio.modo === 'app') return dia.cat === cambio.slug;
  if (dia.cat !== 'otro') return false;
  if (dia.catTipoId) return dia.catTipoId === cambio.tipoId;
  return normaliza(dia.catNombre) === normaliza(cambio.viejo);
}

/** La sesión con su copia nueva. `cambio.nuevo` = { nombre, color, icono }, o `null` («Volver al original» de una de la app: se quita la copia). */
export function sesionReetiquetada(dia, cambio) {
  if (cambio.modo === 'app' && !cambio.nuevo) {
    const { catNombre: _n, catColor: _c, catIcono: _i, ...resto } = dia;
    return resto;
  }
  const { nombre, color, icono = null } = cambio.nuevo;
  return {
    ...dia, catNombre: nombre, catColor: color, catIcono: icono,
    ...(cambio.modo === 'propio' ? { catTipoId: cambio.tipoId } : null),
  };
}

/** Recorre lo que sea (un plan, sus fases, un workout) y cambia la copia en cada sesión que lleve la etiqueta. Lo que no cambia se devuelve tal cual. */
export function reetiqueta(valor, cambio) {
  if (Array.isArray(valor)) {
    let cambio2 = false;
    const lista = valor.map((x) => { const y = reetiqueta(x, cambio); if (y !== x) cambio2 = true; return y; });
    return cambio2 ? lista : valor;
  }
  if (!valor || typeof valor !== 'object') return valor;
  let otro = valor;
  for (const [k, v] of Object.entries(valor)) {
    if (v && typeof v === 'object') {
      const w = reetiqueta(v, cambio);
      if (w !== v) { if (otro === valor) otro = { ...valor }; otro[k] = w; }
    }
  }
  return llevaLaEtiqueta(otro, cambio) ? sesionReetiquetada(otro, cambio) : otro;
}

/** El aviso que reciben los editores abiertos cuando se edita una etiqueta (ver `PlanBuilder` y `EditorDeWorkout`). */
export const EVENTO_ETIQUETA = 'tl-etiqueta-editada';
export const avisaEtiquetaEditada = (cambio) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENTO_ETIQUETA, { detail: cambio }));
};
