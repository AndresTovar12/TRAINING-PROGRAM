/* LAS SEMANAS EN NÚMEROS (27 dic 2026): lo que enseña la pestaña «Semanas» de Entrenos y métricas, y lo que dice el conector de IA. Las dos piden lo mismo aquí, para que
   nunca digan números distintos. Puro: no importa nada de la app (ni `@/`). `desfaseMin`: la hora de las sesiones sin reloj (por omisión, la de este aparato). */
import { desdeKilos, etiquetaUnidad } from '../unidades.js';
import { cambioEnPorCiento, diaLocal, porSemana, sumaDias } from './forma.js';
import { distanciaTexto, duracionTexto } from './formato.js';
import { analisisDeFuerza } from './fuerza.js';

/** Los periodos que se pueden pedir, en semanas. */
export const PERIODOS_DE_SEMANAS = [{ id: 8, titulo: '8 semanas' }, { id: 12, titulo: '12 semanas' }, { id: 26, titulo: '6 meses' }];

/** Unos kilos en la unidad de la persona, sin decimales («Kilos» de una semana). */
export const kilosEnteros = (kg, unidadPeso) => (unidadPeso === 'lb' ? Math.round(desdeKilos(kg, 'lb')) : Math.round(kg));
const miles = (n) => Math.round(n).toLocaleString('es-MX');

/** El día de una sesión sin reloj. */
const diaDeSesion = (s, desfaseMin) => diaLocal(s.inicio, desfaseMin ?? -new Date(s.inicio).getTimezoneOffset());

/** Lo de una semana de lunes a `hasta`: entrenos (del reloj y workouts del plan sin reloj), tiempo, carga y distancia. */
export function sumasDe(lista, sinReloj, { lunes, hasta, desfaseMin }) {
  let entrenos = 0; let duracion_s = 0; let carga = 0; let distancia_m = 0;
  (lista ?? []).forEach((a) => {
    const dia = diaLocal(a.inicio, a.desfase_min);
    if (!dia || dia < lunes || dia > hasta) return;
    entrenos += 1; duracion_s += a.duracion_s ?? 0; carga += a.carga ?? 0; distancia_m += a.distancia_m ?? 0;
  });
  (sinReloj ?? []).forEach((s) => {
    const dia = diaDeSesion(s, desfaseMin);
    if (dia && dia >= lunes && dia <= hasta) entrenos += 1;
  });
  return { entrenos, duracion_s, carga: Math.round(carga), distancia_m };
}

/**
 * «Esta semana contra la pasada», de lunes a hoy en las dos: `[{ id, nombre, ahora, antes, cambio }]`, ya con sus unidades. `lunes`: el de esta semana.
 * `fuerza`: lo de `analisisDeFuerza`.
 */
export function semanaContraLaPasada({ lista, sinReloj, fuerza, hoy, lunes, unidadPeso = 'kg', desfaseMin }) {
  const ahora = sumasDe(lista, sinReloj, { lunes, hasta: hoy, desfaseMin });
  const antes = sumasDe(lista, sinReloj, { lunes: sumaDias(lunes, -7), hasta: sumaDias(hoy, -7), desfaseMin });
  const f = fuerza?.hay ? fuerza.semana : null;
  const u = etiquetaUnidad(unidadPeso);
  const kilos = (kg) => `${miles(kilosEnteros(kg, unidadPeso))} ${u}`;
  return [
    { id: 'entrenos', nombre: 'Entrenos', ahora: ahora.entrenos, antes: antes.entrenos, cambio: cambioEnPorCiento(ahora.entrenos, antes.entrenos) },
    { id: 'tiempo', nombre: 'Tiempo', ahora: duracionTexto(ahora.duracion_s), antes: duracionTexto(antes.duracion_s), cambio: cambioEnPorCiento(ahora.duracion_s, antes.duracion_s) },
    { id: 'carga', nombre: 'Carga', ahora: ahora.carga, antes: antes.carga, cambio: cambioEnPorCiento(ahora.carga, antes.carga) },
    (ahora.distancia_m >= 100 || antes.distancia_m >= 100) && { id: 'distancia', nombre: 'Distancia', ahora: distanciaTexto(ahora.distancia_m), antes: distanciaTexto(antes.distancia_m), cambio: cambioEnPorCiento(ahora.distancia_m, antes.distancia_m) },
    f && { id: 'kilos', nombre: 'Kilos', ahora: kilos(f.kilos), antes: kilos(f.anterior.kilos), cambio: f.cambio },
    f && { id: 'series', nombre: 'Series', ahora: f.series, antes: f.anterior.series, cambio: cambioEnPorCiento(f.series, f.anterior.series) },
  ].filter(Boolean);
}

/** Las últimas `semanas`: lo de `porSemana` de cada una, con sus `kilos` (en kg) y sus series. `hayKilos`: hay series con peso anotadas. */
export function semanasDelPeriodo({ lista, guiadas, hoy, semanas, desfaseMin }) {
  const fuerza = analisisDeFuerza(guiadas, { hoy, semanas, ...(desfaseMin === undefined ? null : { desfaseMin }) });
  return {
    hayKilos: fuerza.hay,
    semanas: porSemana(lista, { semanas, hoy }).map((s, i) => { const { lunes: _l, ...f } = fuerza.semanas?.[i] ?? {}; return { ...s, kilos: 0, ...f }; }),
  };
}
