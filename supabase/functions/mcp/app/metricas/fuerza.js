/* FUERZA SIN APARATO: lo que se puede saber del trabajo de fuerza de un atleta solo con lo que anotó en el entreno guiado de la app, sin reloj de pulsera.

   Andrés (10 oct 2026): «hay métricas del entrenamiento que valga la pena agregar de la app descargable sin el Apple Watch» → los kilos totales de la semana, el
   máximo estimado de cada levantamiento, los récords y cuántas series del plan se cumplieron. Todo sale de las series de `filasPorSerie` (kilos, reps y de dónde
   salen: lo que el atleta escribió o lo que dejó del plan).

   Los kilos van siempre en KILOS (como se guardan); quien dibuja los convierte a la unidad del atleta.

   Todo es puro y no importa nada de la app (ni `@/`). */
import { diaLocal, lunesDe, sumaDias } from './forma.js';
import { filasPorSerie } from './porSerie.js';
import { desdeKilos } from '../unidades.js';

/* LO QUE ENSEÑA «PROGRESO», con sus palabras y su redondeo (27 dic 2026): lo usan la pestaña y el conector de IA. */
export const PERIODOS_DE_PROGRESO = [{ id: 4, titulo: '4 semanas' }, { id: 13, titulo: '3 meses' }, { id: 26, titulo: '6 meses' }];
export const MEDIDAS_DE_PROGRESO = [{ id: 'peso', titulo: 'Peso más alto' }, { id: 'e1rm', titulo: 'Máximo estimado' }];
/** `{ texto, tono }` de cómo va un ejercicio (lo de `progresoPorEjercicio`). */
export function estadoDelProgreso(e) {
  if (e.estado === 'sube') return { texto: 'Subiendo', tono: 'verde' };
  if (e.estado === 'baja') return { texto: 'Bajó', tono: 'ambar' };
  if (e.estado === 'igual') return { texto: e.semanasIgual >= 2 ? `Igual hace ${e.semanasIgual} semanas` : 'Igual', tono: 'neutro' };
  return { texto: 'Sin base para comparar', tono: 'neutro' };
}
/** Unos kilos del progreso en la unidad de la persona (libras enteras; kilos con un decimal). */
export const pesoDelProgreso = (kg, unidadPeso) => (unidadPeso === 'lb' ? Math.round(desdeKilos(kg, 'lb')) : Math.round(kg * 10) / 10);
/** Los de un récord, sin decimales. */
export const pesoDelRecord = (kg, unidadPeso) => (unidadPeso === 'lb' ? Math.round(desdeKilos(kg, 'lb')) : Math.round(kg));

/** Un máximo estimado a partir de una serie: la fórmula de Epley (kilos × (1 + reps / 30)). Con una rep es el propio peso; de 13 reps para arriba no es confiable. */
export function maximoEstimado(kg, reps) {
  if (!(kg > 0) || !(reps >= 1) || reps > 12) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

const quitaAcentos = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const repsNumero = (r) => {
  const n = parseFloat(String(r ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const redondea = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Las series hechas de todas las sesiones (cada una con su día) y, por sesión, cuántas se hicieron y cuántas se saltaron. Lo comparten el análisis y el progreso. */
function seriesDeSesiones(sesiones, desfaseMin) {
  const series = []; // cada serie hecha, con su día
  const sesionesPorDia = new Map();
  (sesiones ?? []).forEach((s) => {
    const dia = diaLocal(s.inicio, desfaseMin ?? -new Date(s.inicio).getTimezoneOffset());
    if (!dia) return;
    const { filas } = filasPorSerie(s);
    let hechas = 0;
    let saltadas = 0;
    filas.forEach((f) => {
      if (f.tipo === 'saltada') { saltadas += 1; return; }
      if (f.tipo !== 'serie') return;
      hechas += 1;
      series.push({ dia, nombre: f.nombre, kg: f.kg > 0 ? f.kg : null, reps: repsNumero(f.reps), fuente: f.fuente });
    });
    if (hechas + saltadas > 0) sesionesPorDia.set(`${s.id}`, { dia, hechas, saltadas });
  });
  return { series, sesionesPorDia };
}

/**
 * El análisis completo de fuerza a partir de las sesiones guiadas (`sesionesGuiadas`).
 *   hoy        `AAAA-MM-DD` de quien mira
 *   desfaseMin cuántos minutos de diferencia con UTC tiene la hora de quien mira (para saber en qué DÍA cayó cada sesión); por defecto el del equipo
 *
 * Devuelve `{ hay, semana, semanas, maximos, records }`:
 *   semana    esta semana (de lunes a hoy): `{ lunes, kilos, series, hechas, saltadas, sesiones }` y `anterior`: la semana pasada HASTA el mismo día de la semana,
 *             para comparar a la misma altura; `cambio` es el por ciento de diferencia en kilos (o `null` si no hay con qué comparar)
 *   semanas   las últimas `semanas` semanas (8 por defecto; `[{ lunes, kilos, series }]`), de la más vieja a la más nueva, para las barras
 *   maximos   por levantamiento (nombre sin distinguir mayúsculas ni acentos): `{ nombre, e1rm, kg, reps, dia, fuente, record }`, de más a menos reciente
 *   records   los máximos que se estrenaron en los últimos 30 días: la mejor marca de ese levantamiento es de entonces y superó a la anterior
 * `hay` es falso si el atleta no tiene ninguna serie con kilos.
 */
export function analisisDeFuerza(sesiones, { hoy, desfaseMin, semanas: cuantasSemanas = 8 } = {}) {
  const { series, sesionesPorDia } = seriesDeSesiones(sesiones, desfaseMin);
  if (!series.some((x) => x.kg !== null)) return { hay: false, semana: null, semanas: [], maximos: [], records: [] };

  const lunesHoy = lunesDe(hoy);
  const kilosDe = (x) => (x.kg !== null && x.reps !== null ? x.kg * x.reps : 0);
  const entre = (desde, hasta) => series.filter((x) => x.dia >= desde && x.dia <= hasta);
  const totales = (lista) => ({ kilos: Math.round(lista.reduce((s, x) => s + kilosDe(x), 0)), series: lista.length });

  // Esta semana y la pasada hasta el mismo día.
  const lunesPasado = sumaDias(lunesHoy, -7);
  // Toda LA SEMANA, no solo hasta `hoy`: la gráfica de abajo cuenta la semana entera, y un entreno con la fecha un día adelantada (zona horaria) dejaba «0 kg levantados» sobre una
  // barra que sí lo mostraba (auditoría p27). Un entreno futuro de verdad no existe, así que no hay nada que cuidar.
  const finDeSemana = sumaDias(lunesHoy, 6);
  const actual = entre(lunesHoy, finDeSemana);
  const anterior = entre(lunesPasado, sumaDias(hoy, -7));
  const sesDe = (desde, hasta) => [...sesionesPorDia.values()].filter((s) => s.dia >= desde && s.dia <= hasta);
  const dActual = sesDe(lunesHoy, finDeSemana);
  const ta = totales(actual);
  const tp = totales(anterior);
  const semana = {
    lunes: lunesHoy, ...ta,
    hechas: dActual.reduce((s, x) => s + x.hechas, 0), saltadas: dActual.reduce((s, x) => s + x.saltadas, 0), sesiones: dActual.length,
    anterior: { lunes: lunesPasado, ...tp },
    cambio: tp.kilos > 0 ? Math.round(((ta.kilos - tp.kilos) / tp.kilos) * 100) : null,
  };

  const semanas = [];
  for (let i = cuantasSemanas - 1; i >= 0; i -= 1) {
    const lunes = sumaDias(lunesHoy, -7 * i);
    semanas.push({ lunes, ...totales(entre(lunes, sumaDias(lunes, 6))) });
  }

  // El máximo estimado de cada levantamiento, y si el último es un récord (superó a todo lo anterior).
  const porNombre = new Map();
  series.forEach((x) => {
    const e1rm = maximoEstimado(x.kg, x.reps);
    if (e1rm === null) return;
    const k = quitaAcentos(x.nombre);
    if (!porNombre.has(k)) porNombre.set(k, []);
    porNombre.get(k).push({ ...x, e1rm });
  });
  const maximos = [];
  porNombre.forEach((lista) => {
    const mejor = lista.reduce((m, x) => (x.e1rm > m.e1rm || (x.e1rm === m.e1rm && x.dia > m.dia) ? x : m), lista[0]);
    const antes = lista.filter((x) => x.dia < mejor.dia);
    const previo = antes.length ? Math.max(...antes.map((x) => x.e1rm)) : null;
    const reciente = lista.reduce((m, x) => (x.dia > m ? x.dia : m), '');
    maximos.push({
      nombre: mejor.nombre, e1rm: redondea(mejor.e1rm), kg: mejor.kg, reps: mejor.reps, dia: mejor.dia, fuente: mejor.fuente,
      previo: previo === null ? null : redondea(previo), record: previo !== null && mejor.e1rm > previo, ultimoDia: reciente,
    });
  });
  maximos.sort((a, b) => (a.ultimoDia < b.ultimoDia ? 1 : a.ultimoDia > b.ultimoDia ? -1 : b.e1rm - a.e1rm));
  const limite = sumaDias(hoy, -30);
  const records = maximos.filter((m) => m.record && m.dia >= limite).sort((a, b) => (a.dia < b.dia ? 1 : -1));
  return { hay: true, semana, semanas, maximos, records };
}

/** Cuánto tiene que cambiar una marca para decir que «subió» o «bajó»: menos de esto es «igual» (2 %). */
export const UMBRAL_DE_CAMBIO = 0.02;

/**
 * LA SERIE SEMANA POR SEMANA DE CADA EJERCICIO (pestaña Progreso): un punto por semana con la mejor marca de esa semana.
 *   hoy        `AAAA-MM-DD` de quien mira
 *   semanas    cuántas semanas hacia atrás (4, 13 o 26)
 *   medir      `'e1rm'` (máximo estimado, por defecto) o `'peso'` (el peso más alto de la semana, con cualquier número de reps)
 *   desfaseMin como en `analisisDeFuerza`
 *
 * Devuelve `[{ nombre, puntos, mejor, cambio, estado, semanasIgual }]`, el que más se entrenó primero:
 *   puntos   `[{ lunes, valor, kg, reps, dia, fuente, record }]` solo de las semanas con marca, de la más vieja a la más nueva; `record`: esa marca superó
 *            a todo lo anterior DEL PERIODO (la primera del periodo no cuenta como récord: no hay con qué compararla)
 *   mejor    la mejor serie del periodo (`{ valor, kg, reps, dia, fuente }`)
 *   cambio   por ciento entre la primera y la última marca del periodo (`null` con un solo punto)
 *   estado   la regla de Andrés/canvas: las ÚLTIMAS 2 SEMANAS contra las 2 de hace un mes (días hoy−13…hoy contra hoy−41…hoy−28), por la mejor marca de cada
 *            ventana: `'sube'` (+2 % o más), `'baja'` (−2 % o más), `'igual'` o `'sin-base'` si una de las dos ventanas no tiene ninguna marca
 *   semanasIgual  con `'igual'`: cuántas semanas lleva sin superar su mejor marca (para «Igual hace 5 semanas»)
 * Solo cuentan series con kilos. Con `medir: 'e1rm'` las de más de 12 reps no cuentan (no se estima); con `'peso'` sí.
 */
export function progresoPorEjercicio(sesiones, { hoy, semanas = 13, medir = 'e1rm', desfaseMin } = {}) {
  const todas = seriesDeSesiones(sesiones, desfaseMin).series.filter((x) => x.kg !== null);
  const lunesHoy = lunesDe(hoy);
  const desde = sumaDias(lunesHoy, -7 * (semanas - 1));
  const valorDe = (x) => (medir === 'peso' ? x.kg : maximoEstimado(x.kg, x.reps));
  const porNombre = new Map();
  todas.forEach((x) => {
    const valor = valorDe(x);
    if (valor === null || valor === undefined) return;
    const k = quitaAcentos(x.nombre);
    if (!porNombre.has(k)) porNombre.set(k, []);
    porNombre.get(k).push({ ...x, valor });
  });
  const lista = [];
  porNombre.forEach((marcas) => {
    const delPeriodo = marcas.filter((x) => x.dia >= desde && x.dia <= sumaDias(lunesHoy, 6));
    if (!delPeriodo.length) return;
    // La mejor marca de cada semana.
    const porSemanaMap = new Map();
    delPeriodo.forEach((x) => {
      const l = lunesDe(x.dia);
      const a = porSemanaMap.get(l);
      if (!a || x.valor > a.valor || (x.valor === a.valor && x.dia > a.dia)) porSemanaMap.set(l, x);
    });
    let techo = -Infinity;
    const puntos = [...porSemanaMap.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([lunes, x], i) => {
      const record = i > 0 && x.valor > techo;
      techo = Math.max(techo, x.valor);
      return { lunes, valor: redondea(x.valor), kg: x.kg, reps: x.reps, dia: x.dia, fuente: x.fuente, record };
    });
    const mejorMarca = delPeriodo.reduce((m, x) => (x.valor > m.valor || (x.valor === m.valor && x.dia > m.dia) ? x : m), delPeriodo[0]);
    const mejor = { valor: redondea(mejorMarca.valor), kg: mejorMarca.kg, reps: mejorMarca.reps, dia: mejorMarca.dia, fuente: mejorMarca.fuente };
    const primero = puntos[0].valor;
    const ultimo = puntos[puntos.length - 1].valor;
    const cambio = puntos.length > 1 && primero > 0 ? Math.round(((ultimo - primero) / primero) * 100) : null;

    // El estado: las últimas 2 semanas contra las 2 de hace un mes, con TODAS las marcas del ejercicio (no solo las del periodo elegido).
    const mejorEn = (d0, d1) => {
      const v = marcas.filter((x) => x.dia >= d0 && x.dia <= d1).map((x) => x.valor);
      return v.length ? Math.max(...v) : null;
    };
    const reciente = mejorEn(sumaDias(hoy, -13), hoy);
    const antes = mejorEn(sumaDias(hoy, -41), sumaDias(hoy, -28));
    let estado = 'sin-base';
    if (reciente !== null && antes !== null) {
      const r = (reciente - antes) / antes;
      estado = r >= UMBRAL_DE_CAMBIO ? 'sube' : r <= -UMBRAL_DE_CAMBIO ? 'baja' : 'igual';
    }
    // Desde cuándo está en su mejor marca: la PRIMERA vez que llegó a ese valor (si la repitió, sigue sin superarla desde entonces).
    const primeraVez = marcas.filter((x) => x.valor >= mejorMarca.valor).reduce((m, x) => (x.dia < m ? x.dia : m), mejorMarca.dia);
    const semanasIgual = Math.max(0, Math.round((Date.parse(`${lunesHoy}T00:00:00Z`) - Date.parse(`${lunesDe(primeraVez)}T00:00:00Z`)) / (7 * 86400000)));
    lista.push({ nombre: mejorMarca.nombre, puntos, mejor, cambio, estado, semanasIgual, veces: delPeriodo.length });
  });
  lista.sort((a, b) => b.veces - a.veces || (a.nombre < b.nombre ? -1 : 1));
  return lista;
}
