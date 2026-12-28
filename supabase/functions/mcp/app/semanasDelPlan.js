/* EL PLAN EN EL CALENDARIO (12 dic 2026, canvas «Entrenos y métricas · propuesta», tablero «Ficha»): qué semana del plan fue cada semana del calendario y,
   día por día, qué le tocaba y cómo le fue. Es lo que enseña la pestaña Entrenos: el selector de semana, la fila de 7 días y el calendario.

   EL PLAN NO GUARDA FECHAS. Solo se sabe dónde va HOY (`wr:cursor`) y cuándo se terminó cada sesión (`completedAt`). Con eso se arma el pasado, sin inventar:
     · la semana de hoy es la del puntero (igual que la ficha del coach y la app del atleta);
     · una semana pasada con sesiones hechas es la semana del plan de esas sesiones (su llave dice cuál: `f1-w2-d3`);
     · las semanas que quedan entre dos conocidas se llenan solo si la cuenta cuadra (3 semanas después, 3 semanas más adelante en el plan);
     · antes de la primera semana del plan: «Antes del plan»;
     · lo demás NO SE SABE (movió el plan, lo pausó, o empezó a media fase sin marcar nada) y se dice así: nunca se marca una sesión como saltada por adivinar.

   Las fechas son `AAAA-MM-DD` y las semanas se nombran por su lunes. Puro: se prueba con `scripts/prueba-semanas-del-plan.mjs`. No importa nada de la app (`@/`). */
import { cursorAlDia, defaultCursor, esDescanso, expandeMicrociclos, isValidCursor, reparaCursor, sessionIdFor, sinDuracion } from './training-utils.js';
import { cambiosDeDia } from './cambiosDeDia.js';
import { lugarDeSesion } from './entrenosDelPlan.js';
import { avanceSinTerminar, seriesDeLaSesion } from './entreno.js';
import { diaLocal, diasEntre, lunesDe, sumaDias } from './metricas/forma.js';

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DE_DIA = { Mie: 'Mié', Sab: 'Sáb' };
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** El día local de una hora (milisegundos o ISO), en la hora de este aparato (o en la de `desfaseMin`, minutos contra UTC: la del conector, que corre en otra hora). */
export const diaDe = (cuando, desfaseMin) => {
  const ms = typeof cuando === 'number' ? cuando : Date.parse(cuando);
  return Number.isFinite(ms) ? diaLocal(ms, desfaseMin ?? -new Date(ms).getTimezoneOffset()) : null;
};
/** Un `AAAA-MM-DD` como `Date` local a mediodía (lejos de los cambios de horario). */
const aFecha = (dia) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d, 12); };

/** Cuándo se terminó una sesión cada vez que se hizo: `['AAAA-MM-DD', …]` (la de ahora primero, luego las anteriores). */
const diasHecha = (registro, desfaseMin) => [registro, ...(Array.isArray(registro?.anteriores) ? registro.anteriores : [])]
  .filter((r) => esObjeto(r) && (r.completed || r.completedAt) && r.completedAt).map((r) => diaDe(r.completedAt, desfaseMin)).filter(Boolean);

/** El lunes de una clave de semana ISO («2026-W50»), o `null`. */
export function lunesDeSemanaIso(clave) {
  const [anio, sem] = String(clave ?? '').split('-W').map(Number);
  if (!anio || !sem) return null;
  // El 4 de enero siempre cae en la semana 1.
  return sumaDias(lunesDe(`${anio}-01-04`), (sem - 1) * 7);
}

/**
 * `fases`: las del plan. `kind`: 'weekly' (una rutina que se repite) o 'periodized'. `estructura`: 'fases' | 'semanas' | 'rutina' (cómo se nombra la semana).
 * `cursor`: el `wr:cursor` del atleta. `sesiones`: su `wr:sessions` de ESTE plan. `hoy`: `AAAA-MM-DD`. `creado`: cuándo se creó el plan (ISO), si se sabe.
 *
 * `cambios`: las sesiones que el atleta pasó a otro día (`cambiosDeDia`, `lib/cambiosDeDia.js`): salen en su día nuevo, con `era` (el que le tocaba), y en el viejo ya no cuentan.
 *
 * Devuelve `null` sin plan, o `{ semana(lunes) }`: `{ lunes, estado, etiqueta, etiquetaLarga, dias }`.
 *   `estado`: 'plan' (se sabe qué semana era) · 'antes' (antes del plan) · 'pausa' (el plan estaba en pausa) · 'futura' · 'despues' (ya no hay más plan) · 'sinDato'.
 *   `dias`: 7 (de lunes a domingo), `{ dia, sesiones: [{ id, nombre, estado, hechaEl }], nombre, estado }`; `estado` del día y de cada sesión:
 *   'hecha' · 'saltada' · 'hoy' · 'viene' · 'pausa' · 'libre' (no le tocaba nada). Con avance sin finalizar (16 dic 2026, `avanceSinTerminar`): un día que ya pasó es
 *   'sinTerminar' y hoy 'enCurso', con `series` (`{ hechas, total }`): nunca 'saltada'.
 */
export function calendarioDelPlan({ fases, kind = 'periodized', estructura = 'fases', cursor = null, sesiones = {}, hoy, creado = null, cambios = new Map(), desfaseMin }) {
  const plan = expandeMicrociclos(fases ?? []) ?? [];
  const lista = plan.flatMap((fase, faseIdx) => (fase.weekData ?? []).map((semana, semanaIdx) => ({ fase, faseIdx, semana, semanaIdx })));
  if (!lista.length) return null;
  const semanal = kind === 'weekly';
  const fechaDeHoy = aFecha(hoy);
  const lunesDeHoy = lunesDe(hoy);
  const posicion = (c) => lista.findIndex((x) => x.fase.id === c?.phaseId && x.semana.num === c?.weekNum);
  const acotada = (p) => Math.min(lista.length - 1, Math.max(0, p));

  const base = isValidCursor(plan, cursor) ? cursor : defaultCursor(plan);
  const posDeHoy = semanal ? 0 : Math.max(0, posicion(cursorAlDia(plan, base, fechaDeHoy)));
  const pausaDesde = base?.pausa ? lunesDe(String(base.pausa).slice(0, 10)) : null;

  /* 1. LAS SEMANAS QUE SE SABEN: la de hoy, las que el puntero ya contó solo y las que tienen sesiones hechas. */
  const conocidas = new Map([[lunesDeHoy, posDeHoy]]);
  if (!semanal && !pausaDesde && isValidCursor(plan, cursor) && cursor.fijadoEn) {
    const fijado = lunesDeSemanaIso(cursor.fijadoEn);
    if (fijado && fijado < lunesDeHoy) conocidas.set(fijado, posicion(cursor));
  }
  if (pausaDesde && pausaDesde < lunesDeHoy) conocidas.set(pausaDesde, posDeHoy);
  const hechasPorSemana = new Map(); // lunes → Map(posición → cuántas)
  Object.entries(esObjeto(sesiones) ? sesiones : {}).forEach(([id, registro]) => {
    const lugar = lugarDeSesion(id);
    if (!lugar || !!lugar.semanal !== semanal) return;
    const p = semanal ? 0 : posicion({ phaseId: lugar.phaseId, weekNum: lugar.weekNum });
    if (p < 0) return; // de otro plan
    diasHecha(registro, desfaseMin).forEach((d) => {
      const l = lunesDe(d);
      if (l >= lunesDeHoy) return;
      if (!hechasPorSemana.has(l)) hechasPorSemana.set(l, new Map());
      const cuenta = hechasPorSemana.get(l);
      cuenta.set(p, (cuenta.get(p) ?? 0) + 1);
    });
  });
  // De la más nueva a la más vieja: si en una semana hizo sesiones de dos semanas del plan (una atrasada), manda la que cuadra con lo que ya se sabe; si no, la de más sesiones.
  let anterior = { lunes: lunesDeHoy, pos: posDeHoy };
  [...hechasPorSemana.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).forEach(([lunes, cuenta]) => {
    const esperada = anterior.pos - diasEntre(lunes, anterior.lunes) / 7;
    const pos = cuenta.has(esperada) ? esperada : [...cuenta.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
    conocidas.set(lunes, pos);
    anterior = { lunes, pos };
  });

  /* 2. LAS DE EN MEDIO, solo si la cuenta cuadra. En una rutina que se repite todas las semanas son la misma. */
  const enOrden = [...conocidas.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  enOrden.slice(1).forEach(([hasta, p2], i) => {
    const [desde, p1] = enOrden[i];
    const n = diasEntre(desde, hasta) / 7;
    if (!semanal && acotada(p1 + n) !== p2) return;
    for (let k = 1; k < n; k += 1) conocidas.set(sumaDias(desde, 7 * k), semanal ? 0 : acotada(p1 + k));
  });
  const [primerLunes, primeraPos] = enOrden[0];
  const lunesDeCreado = creado ? lunesDe(diaDe(creado, desfaseMin) ?? hoy) : null;
  // ¿En cuántas semanas del calendario cayó cada semana del plan? Si se repitió (la regresaron una semana), cada sesión cuenta solo en la semana en que se hizo.
  const veces = new Map();
  conocidas.forEach((p) => veces.set(p, (veces.get(p) ?? 0) + 1));

  const nombreDeSemana = (p) => {
    if (estructura === 'rutina' || semanal) return { corta: 'Rutina', larga: 'Rutina semanal' };
    if (estructura === 'semanas') return { corta: `Sem ${p + 1}`, larga: `Semana ${p + 1}` };
    const { faseIdx, semanaIdx } = lista[p];
    return { corta: `F${faseIdx + 1} · S${semanaIdx + 1}`, larga: `Fase ${faseIdx + 1} · semana ${semanaIdx + 1}` };
  };

  const diasVacios = (lunes) => DIAS.map((_, i) => ({ dia: sumaDias(lunes, i), sesiones: [], nombre: null, estado: 'libre' }));
  const diasDe = (lunes, pos, enPausa) => {
    const { fase, semana } = lista[pos];
    return DIAS.map((clave, i) => {
      const dia = sumaDias(lunes, i);
      const tocan = (semana.days ?? []).map((day, dayIdx) => ({ day, dayIdx }))
        .filter(({ day }) => (DE_DIA[day?.day] ?? day?.day) === clave && !esDescanso(day))
        .map(({ day, dayIdx }) => ({ day, id: sessionIdFor(semanal ? 'weekly' : 'periodized', fase.id, semana.num, dayIdx, aFecha(dia)) }))
        .filter(({ id }) => cambios.get(id)?.de !== dia)
        .concat([...cambios.values()].filter((c) => c.a === dia).map((c) => ({ day: c.day, id: c.id, era: c.de })))
        .map(({ day, id, era }) => {
          const registro = sesiones?.[id];
          const cuando = diasHecha(registro, desfaseMin);
          const deEstaSemana = cuando.find((d) => lunesDe(d) === lunes) ?? null;
          // De hoy en adelante, una vez anterior solo cuenta si fue esta misma semana: al volver a empezar el plan, lo de la vuelta pasada no marca la nueva.
          const hecha = lunes === lunesDeHoy || semanal || (veces.get(pos) ?? 1) < 2 ? !!registro?.completed || (lunes < lunesDeHoy ? cuando.length > 0 : !!deEstaSemana) : !!deEstaSemana;
          // Lo anotado sin finalizar solo cuenta en la semana en que se hizo (la de hoy, o una rutina que se repite: la misma llave toda la semana).
          const series = !hecha && (lunes === lunesDeHoy || !semanal) ? avanceSinTerminar(day, registro) : null;
          const estado = hecha ? 'hecha' : series && dia < hoy ? 'sinTerminar' : series && dia === hoy ? 'enCurso' : enPausa ? 'pausa' : dia < hoy ? 'saltada' : dia === hoy ? 'hoy' : 'viene';
          // Se cerró sola por abandonada (17 dic 2026, `cierreSolo`): es hecha, y se dice cuánto hizo.
          const cerradaSola = hecha && registro?.completed && registro?.entreno?.cerradaSola === true;
          const susSeries = cerradaSola ? seriesDeLaSesion(day, registro) : series;
          return { id, nombre: sinDuracion(day.name || '') || 'Sesión', estado, hechaEl: hecha ? deEstaSemana ?? cuando[0] ?? null : null, ...(era ? { era } : null), ...(susSeries ? { series: susSeries } : null), ...(cerradaSola ? { cerradaSola: true } : null) };
        });
      const estado = !tocan.length ? 'libre' : tocan.every((s) => s.estado === 'hecha') ? 'hecha' : tocan.find((s) => s.estado !== 'hecha').estado;
      return { dia, sesiones: tocan, nombre: tocan.map((s) => s.nombre).join(' + ') || null, estado };
    });
  };

  const cache = new Map();
  const arma = (lunes) => {
    const sin = (estado, etiqueta, etiquetaLarga) => ({ lunes, estado, etiqueta, etiquetaLarga, dias: diasVacios(lunes) });
    if (lunes > lunesDeHoy) {
      const p = semanal ? 0 : posDeHoy + diasEntre(lunesDeHoy, lunes) / 7;
      if (pausaDesde || p >= lista.length) return sin('despues', '', '');
      const n = nombreDeSemana(p);
      return { lunes, estado: 'futura', etiqueta: n.corta, etiquetaLarga: n.larga, dias: diasDe(lunes, p, false) };
    }
    if (conocidas.has(lunes)) {
      const p = conocidas.get(lunes);
      const n = nombreDeSemana(p);
      const enPausa = !!pausaDesde && lunes >= pausaDesde;
      return { lunes, estado: enPausa ? 'pausa' : 'plan', etiqueta: enPausa ? 'En pausa' : n.corta, etiquetaLarga: enPausa ? 'Plan en pausa' : n.larga, dias: diasDe(lunes, p, enPausa) };
    }
    const antes = lunes < primerLunes && ((!semanal && primeraPos === 0) || (lunesDeCreado && lunes < lunesDeCreado));
    return antes ? sin('antes', 'Antes del plan', 'Antes del plan') : sin('sinDato', '—', 'No se sabe qué semana del plan era');
  };
  return { semana: (lunes) => { if (!cache.has(lunes)) cache.set(lunes, arma(lunes)); return cache.get(lunes); } };
}

/** Dónde viven las sesiones de un programa: `wr:sessions` (el del coach principal) o `wr:sessions@<clave>`. */
export const almacenDelPrograma = (clave) => (clave ? `wr:sessions@${clave}` : 'wr:sessions');

/**
 * El calendario de UN programa con lo que el atleta tiene guardado (`estado`: `user_app_state.data`). Lo usan Entrenos y métricas y el conector de IA.
 * `programa`: `{ clave, phases, kind, estructura, creado, vistaDeRegistros? }`.
 */
export function calendarioDelPrograma(programa, estado, { hoy, desfaseMin } = {}) {
  if (!programa || !estado) return null;
  const { clave } = programa;
  // Lo pegado al programa del coach no tiene puntero propio: sigue al del coach.
  const cursor = estado[clave && !String(clave).endsWith(':sobre') ? `wr:cursor@${clave}` : 'wr:cursor'] ?? null;
  // Lo que el atleta pasó a otro día («Cambiar de día», 14 dic 2026): cuenta en su día nuevo y en el viejo no sale como saltada.
  const guardados = estado[clave ? `wr:dias@${clave}` : 'wr:dias'];
  const cambios = cambiosDeDia({ phases: programa.phases, kind: programa.kind, cursor: reparaCursor(programa.phases, cursor).cursor }, programa.vistaDeRegistros ? programa.vistaDeRegistros(guardados) : guardados);
  return calendarioDelPlan({
    fases: programa.phases, kind: programa.kind, estructura: programa.estructura, creado: programa.creado, hoy, sesiones: estado[almacenDelPrograma(clave)] ?? {}, cursor, cambios, desfaseMin,
  });
}

/**
 * LOS ENTRENOS HECHOS, por día: `Map('AAAA-MM-DD' → [{ clave, ms, a, sesion, delPlan }])`, cada día por hora. `a`: el entreno del reloj (o la sesión guiada vestida de entreno,
 * `comoEntreno`). `almacen`: dónde viven las sesiones del plan que se mira (`wr:sessions`, o `wr:sessions@x`): solo esas son «de su plan»; las de su fisio, otro
 * profesional o un plan comprado van aparte, como lo que hace por su cuenta. `sinSesiones`: no se pudieron leer sus sesiones; entonces `delPlan` es `null` (no se sabe).
 */
export function entrenosPorDia({ actividades = [], sesionDe = new Map(), sueltas = [], almacen = 'wr:sessions', comoEntreno, sinSesiones = false, desfaseMin }) {
  const dias = new Map();
  const mete = (dia, x) => { if (!dia) return; if (!dias.has(dia)) dias.set(dia, []); dias.get(dia).push(x); };
  actividades.forEach((a) => {
    const sesion = sesionDe.get(a.id) ?? null;
    mete(diaLocal(a.inicio, a.desfase_min), { clave: `a:${a.id}`, ms: Date.parse(a.inicio), a, sesion, delPlan: sinSesiones ? null : sesion?.almacen === almacen });
  });
  sueltas.forEach((s) => mete(diaDe(s.inicio, desfaseMin), { clave: `s:${s.almacen}:${s.id}`, ms: s.inicio, a: comoEntreno(s, desfaseMin), sesion: s, delPlan: s.almacen === almacen }));
  dias.forEach((lista) => lista.sort((x, y) => x.ms - y.ms));
  return dias;
}

/** Cómo se dice el estado de un día o de una sesión. */
export const NOMBRE_DEL_ESTADO = { hecha: 'hecha', saltada: 'saltada', hoy: 'toca hoy', viene: 'por hacer', pausa: 'plan en pausa', sinTerminar: 'sin terminar', enCurso: 'en curso' };
// «Sin terminar · 7 de 18 series» / «En curso · …» (16 dic 2026): lo anotado sin finalizar. Nunca «Saltada».
export const textoAMedias = (s) => `${s.estado === 'enCurso' ? 'En curso' : 'Sin terminar'}${s.series?.total ? ` · ${s.series.hechas} de ${s.series.total} series` : ''}`;
/** Cuántas sesiones tenía una semana del plan y cómo le fue: `{ total, hechas, saltadas, sinTerminar, porHacer, texto }` («6 de 8, 1 saltada»). `null` si no se sabe qué semana era. */
export function cuentaDeLaSemana(semana) {
  if (!semana || ['sinDato', 'antes', 'despues'].includes(semana.estado)) return null;
  const s = semana.dias.flatMap((d) => d.sesiones);
  const de = (...estados) => s.filter((x) => estados.includes(x.estado)).length;
  const n = { total: s.length, hechas: de('hecha'), saltadas: de('saltada'), sinTerminar: de('sinTerminar', 'enCurso'), porHacer: de('hoy', 'viene', 'pausa') };
  const texto = [`${n.hechas} de ${n.total}`, n.saltadas && `${n.saltadas} ${n.saltadas === 1 ? 'saltada' : 'saltadas'}`, n.sinTerminar && `${n.sinTerminar} sin terminar`, n.porHacer && `${n.porHacer} por hacer`].filter(Boolean).join(', ');
  return { ...n, texto: n.total ? texto : 'sin sesiones' };
}

/** El último día de la semana que tiene algo (una sesión hecha o un entreno). Sin nada: hoy si es esta semana; si no, el lunes. */
export function diaQueSeAbre(lunes, semana, porDia, hoy) {
  for (let i = 6; i >= 0; i -= 1) {
    const dia = sumaDias(lunes, i);
    if (dia <= hoy && ((porDia.get(dia) ?? []).length || semana?.dias?.[i]?.sesiones.some((s) => s.estado === 'hecha'))) return dia;
  }
  return lunesDe(hoy) === lunes ? hoy : lunes;
}

/** Las filas de un mes: los lunes de las semanas que lo tocan. `mes`: `AAAA-MM`. */
export function semanasDelMes(mes) {
  const salida = [];
  const primero = `${mes}-01`;
  for (let l = lunesDe(primero); l.slice(0, 7) <= mes; l = sumaDias(l, 7)) salida.push(l);
  return salida;
}
/** El mes anterior (`n` = −1) o siguiente (`n` = 1) de `AAAA-MM`. */
export const otroMes = (mes, n) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };
