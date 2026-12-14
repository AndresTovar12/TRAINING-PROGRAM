/* «CAMBIAR DE DÍA» (14 dic 2026, diseño https://claude.ai/artifact/JAKCM1LML16THWtVD1i5vp): el atleta mueve UN entreno a otro día. No mueve el plan (para eso está
   «Ajustar», que cambia el puntero) ni lo de otros programas.

   QUÉ SE GUARDA. En `wr:dias` (o `wr:dias@<clave>`, como `wr:sessions`): `{ [llave de la sesión]: { de, a } }`, dos fechas `AAAA-MM-DD`. `a` es el día nuevo y `de` el que
   le tocaba. Lo que anota el atleta sigue en `wr:sessions` bajo la MISMA llave de siempre: el historial no se entera.

   POR QUÉ TAMBIÉN `de`. El plan no guarda fechas: qué día le toca a una sesión sale del puntero y del calendario. Un cambio solo vale mientras `de` siga siendo el día que le
   toca. Si el plan se mueve o se edita, o se pausa (lo haga el atleta, su coach desde la app o la IA), `de` ya no cuadra y el cambio deja de contar solo, sin que nadie tenga
   que acordarse de borrarlo. La app del atleta además lo quita (`cambiosQueYaNoValen`).

   Puro y sin nada de la app (`@/`): lo cargan igual el teléfono, la ficha del coach, el conector y las pruebas (`scripts/prueba-cambiar-de-dia.mjs`). */
import { claveDeDia, esDescanso, expandeMicrociclos, isoWeekKey, lugarDeSesion, lunesDeSemanaIso } from './training-utils.js';
import { diasEntre, lunesDe, sumaDias } from './metricas/forma.js';

const LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const LUGAR_DEL_DIA = { Lun: 0, Mar: 1, 'Mié': 2, Mie: 2, Jue: 3, Vie: 4, 'Sáb': 5, Sab: 5, Dom: 6 };
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const ES_DIA = /^\d{4}-\d{2}-\d{2}$/;

/** Un `AAAA-MM-DD` como `Date` local a mediodía (lejos de los cambios de horario). */
export const aFecha = (dia) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d, 12); };

/* ---- Fechas en palabras ---- */
const posicionDelDia = (dia) => diasEntre(lunesDe(dia), dia);
/** «martes 8». */
export const diaYNumero = (dia) => `${LARGOS[posicionDelDia(dia)]} ${Number(dia.slice(8))}`;
/** «martes 15 dic». */
export const diaConMes = (dia) => `${diaYNumero(dia)} ${MESES[Number(dia.slice(5, 7)) - 1]}`;
const CORTOS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
/** La marca de un entreno que el atleta cambió de día, igual en toda la app: «Reprogramado – sáb 19» (`dia`: el otro día, el de antes o el nuevo). */
export const textoReprogramado = (dia) => `Reprogramado – ${CORTOS[posicionDelDia(dia)]} ${Number(dia.slice(8))}`;
/** «28 dic». */
export const fechaCorta = (dia) => `${Number(dia.slice(8))} ${MESES[Number(dia.slice(5, 7)) - 1]}`;
/** «7 – 13 dic» o «30 nov – 6 dic», de la semana que empieza ese lunes. */
export function fechasDeSemana(lunes) {
  const fin = sumaDias(lunes, 6);
  return lunes.slice(5, 7) === fin.slice(5, 7) ? `${Number(lunes.slice(8))} – ${fechaCorta(fin)}` : `${fechaCorta(lunes)} – ${fechaCorta(fin)}`;
}

/* ---- El plan sobre el calendario ---- */

/**
 * Las semanas de un plan con su lugar en el calendario: `{ semanal, pausa, semanas: [{ phase, week }], pos, lunes }`. `pos` es la semana del puntero y `lunes` el lunes en que iba
 * ahí (`fijadoEn`). `plan`: `{ phases, kind, cursor }`, con el puntero guardado (no hace falta ponerlo al día: la cuenta sale igual). `null` si no se puede contar.
 */
export function lineaDelPlan({ phases, kind, cursor }) {
  const semanas = (expandeMicrociclos(phases) ?? []).flatMap((phase) => (phase.weekData ?? []).map((week) => ({ phase, week })));
  if (!semanas.length) return null;
  if (kind === 'weekly') return { semanal: true, pausa: !!cursor?.pausa, semanas, pos: 0, lunes: null };
  const pos = semanas.findIndex((x) => x.phase.id === cursor?.phaseId && x.week.num === cursor?.weekNum);
  if (pos < 0) return null;
  const fijado = lunesDeSemanaIso(cursor.fijadoEn ?? isoWeekKey());
  return fijado ? { semanal: false, pausa: !!cursor.pausa, semanas, pos, lunes: fijado.toISOString().slice(0, 10) } : null;
}

/** Qué semana del plan (su posición) cae en la semana de `dia`. Puede salir de la lista: negativa si aún no empezaba, o más allá del final si ya se acabó. */
export const posicionEnFecha = (linea, dia) => (linea.semanal ? 0 : linea.pos + diasEntre(linea.lunes, lunesDe(dia)) / 7);

/** El lunes de una semana del plan por su posición (no hay en una rutina que se repite: todas las semanas son la misma). */
export const lunesDePosicion = (linea, pos) => (linea.semanal ? null : sumaDias(linea.lunes, 7 * (pos - linea.pos)));

/** Dónde vive una sesión por su llave de posición y qué día le toca según el plan: `{ phase, week, idx, day, dia }` o `null`. */
export function sesionEnElPlan(linea, id) {
  const lugar = lugarDeSesion(id);
  if (!linea || !lugar || !!lugar.semanal !== linea.semanal) return null;
  const pos = linea.semanal ? 0 : linea.semanas.findIndex((x) => x.phase.id === lugar.phaseId && x.week.num === lugar.weekNum);
  const s = linea.semanas[pos];
  const day = s?.week.days?.[lugar.dayIdx];
  const k = LUGAR_DEL_DIA[day?.day];
  if (!day || k === undefined) return null;
  const lunes = linea.semanal ? lunesDeSemanaIso(lugar.semanaIso)?.toISOString().slice(0, 10) : lunesDePosicion(linea, pos);
  return lunes ? { phase: s.phase, week: s.week, idx: lugar.dayIdx, day, dia: sumaDias(lunes, k), pos } : null;
}

/* ---- Los cambios ---- */

const SIN_CAMBIOS = new Map();
const bienEscrito = (x) => esObjeto(x) && ES_DIA.test(x.de) && ES_DIA.test(x.a) && x.de !== x.a;

/** Los cambios que valen hoy: `Map(llave → { id, phase, week, idx, day, de, a })`. `guardado`: lo de `wr:dias`, ya con llaves de posición. */
export function cambiosDeDia(plan, guardado) {
  if (!esObjeto(guardado) || !Object.keys(guardado).length) return SIN_CAMBIOS;
  const linea = lineaDelPlan(plan);
  if (!linea || linea.pausa) return SIN_CAMBIOS;
  const salida = new Map();
  Object.entries(guardado).forEach(([id, x]) => {
    if (!bienEscrito(x)) return;
    const s = sesionEnElPlan(linea, id);
    if (!s || s.dia !== x.de || s.week.bloqueada || esDescanso(s.day)) return;
    salida.set(id, { id, phase: s.phase, week: s.week, idx: s.idx, day: s.day, de: x.de, a: x.a });
  });
  return salida;
}

/** Las llaves de los cambios que ya no valen (el plan se movió, se pausó o cambió) y no son de una sesión hecha: se pueden borrar. */
export function cambiosQueYaNoValen(plan, guardado, sesiones = {}) {
  const valen = cambiosDeDia(plan, guardado);
  return Object.keys(esObjeto(guardado) ? guardado : {}).filter((id) => !valen.has(id) && !sesiones?.[id]?.completed);
}

/** Los que salen de un día y los que llegan a él: `{ salen: Set(llave), llegan: [cambio] }`. */
export function cambiosDelDia(cambios, dia) {
  const salen = new Set();
  const llegan = [];
  cambios.forEach((c) => { if (c.de === dia) salen.add(c.id); if (c.a === dia) llegan.push(c); });
  return { salen, llegan };
}

/** ¿Ya la empezó (o la terminó)? Abrir el entreno y cerrarlo sin hacer nada no cuenta, igual que en su botón. */
export const yaEmpezada = (registro) => !!registro?.completed
  || Object.keys(registro?.entreno?.hechos ?? {}).length > 0 || Object.keys(registro?.entreno?.saltados ?? {}).length > 0;

/**
 * A qué días se puede mover UNA sesión: `{ id, nombre?, de, ahora, desde, hasta }` o `null` si no se puede. `de`: su día del plan. `ahora`: donde está hoy (si ya se movió, el
 * nuevo). `desde`: hoy (nunca a un día que ya pasó). `hasta`: donde se ve el plan: su última semana o, en uno comprado, la última que la ventana ya abrió (nunca una `bloqueada`).
 * Una rutina que se repite no tiene final: ahí, hasta el domingo de su semana (la que sigue trae otra vez la misma sesión).
 */
export function movimientoDe(plan, guardado, id, { registro = null, hoy = claveDeDia() } = {}) {
  const linea = lineaDelPlan(plan);
  if (!linea || linea.pausa || yaEmpezada(registro)) return null;
  const s = sesionEnElPlan(linea, id);
  if (!s || s.week.bloqueada || esDescanso(s.day)) return null;
  let hasta = sumaDias(lunesDe(s.dia), 6);
  if (!linea.semanal) {
    let pos = Math.max(0, Math.floor(posicionEnFecha(linea, hoy)));
    if (pos >= linea.semanas.length) return null; // el plan ya se acabó
    while (linea.semanas[pos + 1] && !linea.semanas[pos + 1].week.bloqueada) pos += 1;
    hasta = sumaDias(lunesDePosicion(linea, pos), 6);
  }
  const ahora = cambiosDeDia(plan, guardado).get(id)?.a ?? s.dia;
  if (hasta < hoy || (hasta === hoy && ahora === hoy)) return null; // no queda ningún día a donde moverla
  return { id, de: s.dia, ahora, desde: hoy, hasta };
}

/** Lo que se guarda para mover una sesión a `dia`; `null` = quitar el cambio (volvió a su día). `undefined` si ese día no se puede. */
export function cambioPara(movimiento, dia) {
  if (!movimiento || !ES_DIA.test(dia) || dia < movimiento.desde || dia > movimiento.hasta) return undefined;
  return dia === movimiento.de ? null : { de: movimiento.de, a: dia };
}
