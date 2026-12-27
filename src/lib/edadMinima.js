/* EDAD MÍNIMA: 13 AÑOS (26 dic 2026, encargo App Store, punto 5; los Términos la piden). Un solo lugar para la pantalla y para las funciones que crean cuentas (`signup` y
   `activar-invitacion` importan este mismo archivo). La base tiene la última palabra con la misma cuenta (`tiene_la_edad_minima`, disparador `profiles_edad_minima`).
   «Hoy» es el día de México, no el del teléfono. Lo prueba `scripts/prueba-edad-minima.mjs`. */
export const EDAD_MINIMA = 13;
export const TEXTO_MENOR = 'Debes tener al menos 13 años para usar Training Lab.';

export const hoyEnMexico = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);

/** ¿`AAAA-MM-DD` es un día que existe, de 1900 a hoy? */
export function fechaValida(fecha, hoy = hoyEnMexico()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha ?? ''))) return false;
  const d = new Date(`${fecha}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === fecha && fecha >= '1900-01-01' && fecha <= hoy;
}

/** ¿Ya cumplió 13? Quien nació un 29 de febrero los cumple el 1 de marzo si ese año no es bisiesto (igual que la base). */
export function tieneLaEdadMinima(fecha, hoy = hoyEnMexico()) {
  if (!fechaValida(fecha, hoy)) return false;
  return `${Number(fecha.slice(0, 4)) + EDAD_MINIMA}${fecha.slice(4)}` <= hoy;
}

/** Lo que mandó la app al crear la cuenta. Sin fecha (una app ya instalada) → se sigue como antes. */
export function revisaFecha(cruda) {
  const fecha = String(cruda ?? '').trim();
  if (!fecha) return { fecha: null, error: null };
  if (!fechaValida(fecha)) return { fecha: null, error: { error: 'La fecha de nacimiento no es válida.', codigo: 'FECHA_INVALIDA' } };
  if (!tieneLaEdadMinima(fecha)) return { fecha: null, error: { error: TEXTO_MENOR, codigo: 'MENOR_DE_EDAD' } };
  return { fecha, error: null };
}
