// Helpers de logica del plan (operan sobre los datos, no los modifican).
// El plan llega como parametro (array de fases desde la tabla `plans`).
import { Sunrise, Sun, Moon } from './lucide-vacio.js';
import { avanceSinTerminar, seriesDeLaSesion } from './entreno.js';

const sessionId = (phaseId, weekNum, dayIdx) => `${phaseId}-w${weekNum}-d${dayIdx}`;
const calc1RM = (weight, reps) => {
  if (!weight || !reps || reps < 1) return null;
  const w = parseFloat(weight); const r = parseInt(reps);
  if (isNaN(w) || isNaN(r)) return null;
  if (r === 1) return { brzycki: w, epley: w, avg: w };
  const brzycki = w * (36 / (37 - r));
  const epley = w * (1 + r / 30);
  return { brzycki: Math.round(brzycki * 10) / 10, epley: Math.round(epley * 10) / 10, avg: Math.round((brzycki + epley) / 2 * 10) / 10 };
};
// El día de HOY en la hora del teléfono (no la de Greenwich: de 6 de la tarde a medianoche en México «hoy» ya era mañana y el dolor del día se guardaba en otro día).
const today = () => claveDeDia();
const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return { text: 'Buenos días', icon: Sunrise };
  if (h < 19) return { text: 'Buenas tardes', icon: Sun };
  return { text: 'Buenas noches', icon: Moon };
};
/**
 * ¿Este ejercicio lleva peso, o sea: hay que mostrarle al atleta el campo para
 * anotar con cuánto lo hizo?
 *
 * Manda el coach. Si marcó `carga` al armar la sesión, esa decisión gana y no
 * se discute. Solo cuando NO la marcó se recurre a adivinar por el nombre.
 *
 * Por qué el orden es ese: adivinar por el nombre choca de frente con que la
 * app sirva para cualquier actividad física. Un drill nuevo con un nombre que
 * la lista no contempla se quedaba sin campo de peso —o lo mostraba cuando no
 * tocaba— y el coach no tenía forma de corregirlo. Ahora la lista de palabras
 * es solo una sugerencia inicial.
 */
const isLoadedExercise = (ex) => {
  if (!ex || ex.isNote) return false;
  if (ex.carga === true || ex.carga === 'si') return true;
  if (ex.carga === false || ex.carga === 'no') return false;
  return adivinaSiLlevaCarga(ex);
};

/**
 * La vieja lista de palabras. Ya no decide: solo propone un valor por defecto.
 *
 * ANTE LA DUDA, SÍ LLEVA PESO. Andrés, 18 sep 2026: "no entiendo por qué aquí
 * solo deja poner el progreso de las reps, si la mayoría del tiempo es más
 * importante el del peso". Era un Back Squat. La causa: esta función traía un
 * `if (!ex.intensity) return false`, así que cualquier ejercicio al que el
 * coach no le escribió la intensidad quedaba como peso corporal y la ficha del
 * atleta le escondía el campo del peso. Un campo de peso de más en una plancha
 * no cuesta nada; uno de menos en una sentadilla pierde el dato.
 */
const adivinaSiLlevaCarga = (ex) => {
  if (!ex || ex.isNote) return false;
  const name = (ex.name || '').toLowerCase();
  const intensity = (ex.intensity || '').toLowerCase();
  if (name.includes('sprint')) return false;
  if (name.includes('salto') || name.includes('jump') || name.includes('throw')) return false;
  if (name.includes('plio')) return false;
  if (name.includes('movilidad') || name.includes('mobility')) return false;
  if (name.includes('catch') || name.includes('routes') || name.includes('rutas')) return false;
  if (name.includes('pallof') || name.includes('plancha') || name.includes('hanging') || name.includes('balance')) return false;
  if (name.includes('tobillo')) return false;
  if (name.includes('caminata') || name.includes('walk')) return false;
  if (name.includes('core') || name.includes('mcgill')) return false;
  if (intensity === 'bw' || intensity.includes('bajo') || intensity === 'máximo' || intensity === 'maximo') return false;
  return true;
};
/* UN MICROCICLO es una fase con UNA semana modelo en `weekData` y `weeks` que dice cuántas veces se repite (en el plan de Andrés, Camp son 4 semanas y Temporada 11).
   Para el calendario son `weeks` semanas de verdad: cada una con su número, así lo que anota el atleta en la semana 3 no pisa lo de la 1. Auditoría 23 oct 2026: «las
   fases tipo microciclo no se repiten». Todas las cuentas del puntero pasan por aquí; el editor sigue viendo la semana modelo. Si nada es un microciclo devuelve el mismo plan. */
const expandeMicrociclos = (plan) => {
  if (!Array.isArray(plan) || !plan.some((f) => f?.mode === 'microcycle' && Array.isArray(f.weekData) && f.weekData.length === 1 && Number(f.weeks) > 1)) return plan;
  return plan.map((f) => {
    if (!(f?.mode === 'microcycle' && Array.isArray(f.weekData) && f.weekData.length === 1 && Number(f.weeks) > 1)) return f;
    const [modelo] = f.weekData;
    const base = Number.isFinite(modelo.num) ? modelo.num : 1;
    return { ...f, weekData: Array.from({ length: Math.min(Number(f.weeks), 60) }, (_, i) => ({ ...modelo, num: base + i })) };
  });
};

/* Validar que un cursor apunte a una semana que existe.
   Antes también exigía que existiera el DÍA (`week.days[dayIdx]`). Una semana sin sesiones, o un coach que borra una sesión de la semana en curso, dejaba la marca «inválida» y la app
   regresaba al atleta a Fase 1 · Semana 1 sin avisar (auditoría 23 oct 2026: «semana sin días», «el plan nunca arranca solo»). Lo que dice dónde va el atleta es la fase y la semana;
   el día sale del calendario. Si el día ya no existe, `cursorAlDia` lo acota. */
const isValidCursor = (plan, cursor) => {
  plan = expandeMicrociclos(plan);
  if (!plan?.length || !cursor) return false;
  const phase = plan.find(p => p.id === cursor.phaseId);
  if (!phase) return false;
  return !!phase.weekData?.some(w => w.num === cursor.weekNum);
};

// Resolver cursor a la sesión completa. Si la semana no tiene ese día, `day` e `id` van en null (la semana sí se resuelve).
const resolveCursor = (plan, cursor) => {
  plan = expandeMicrociclos(plan);
  if (!isValidCursor(plan, cursor)) return null;
  const phase = plan.find(p => p.id === cursor.phaseId);
  const week = phase.weekData.find(w => w.num === cursor.weekNum);
  const day = week.days?.[cursor.dayIdx] ?? null;
  return { phase, week, dayIdx: cursor.dayIdx, day, id: day ? sessionId(phase.id, week.num, cursor.dayIdx) : null };
};

// Avanzar cursor: siguiente día no completado a partir de la posición actual (siguiente día del cursor)
const advanceCursor = (plan, cursor, sessionsData) => {
  plan = expandeMicrociclos(plan);
  if (!isValidCursor(plan, cursor)) return null;
  let passed = false;
  for (const phase of plan) {
    for (const week of phase.weekData) {
      for (let di = 0; di < week.days.length; di++) {
        if (passed) {
          const id = sessionId(phase.id, week.num, di);
          if (!sessionsData[id]?.completed) {
            return { phaseId: phase.id, weekNum: week.num, dayIdx: di };
          }
        }
        if (phase.id === cursor.phaseId && week.num === cursor.weekNum && di === cursor.dayIdx) {
          passed = true;
        }
      }
    }
  }
  return null; // plan terminado
};

/* ------------------------- Calendario (día real) -------------------------
   La app muestra lo que toca HOY según la fecha del dispositivo del atleta,
   no según lo que haya marcado como completado. Así nadie queda desubicado
   por faltar un día.
------------------------------------------------------------------------- */

const WEEKDAY_KEYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const WEEKDAY_LABELS = {
  Lun: 'lunes', Mar: 'martes', Mié: 'miércoles', Jue: 'jueves',
  Vie: 'viernes', Sáb: 'sábado', Dom: 'domingo',
};

// 'Lun' … 'Dom' según la fecha local del dispositivo
const weekdayToday = (date = new Date()) => WEEKDAY_KEYS[date.getDay()];

/* UNA SEMANA SIN DÍAS ES VÁLIDA (6 dic 2026, la «Semana inicial» de Mariane): la app nunca truena por la forma de un plan.
   `diasDeLaSemana`: los días siempre como lista (vacía si la semana no trae `days`).
   `diaQueAbre`: qué día abre la semana: el que pidió la hoja del programa si existe; si no, el de hoy; si no, el primero.
   `null` si la semana no tiene días: la pantalla enseña el aviso «Esta semana no tiene sesiones». Prueba: `scripts/prueba-semana-sin-dias.mjs`. */
const diasDeLaSemana = (week) => (Array.isArray(week?.days) ? week.days : []);
function diaQueAbre(week, dayIdx, hoy = weekdayToday()) {
  const dias = diasDeLaSemana(week);
  if (!dias.length) return null;
  if (dayIdx != null && dias[dayIdx]) return dayIdx;
  const i = dias.findIndex((d) => d?.day === hoy);
  return i === -1 ? 0 : i;
}

/**
 * El día de hoy como texto, '2026-09-24', en la hora del teléfono.
 *
 * Sirve para sellar "hoy elegí hacer este día". Va en hora LOCAL a propósito:
 * con `toISOString()` sería la de Greenwich, y a las 8 de la noche en México
 * ya sería "mañana" y el día elegido caducaría antes de tiempo.
 */
const claveDeDia = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// Nombre largo en minúsculas ('miércoles') para textos tipo "Siguiente: …"
const weekdayLabel = (key) => WEEKDAY_LABELS[key] ?? key;

// Semana ISO del calendario: '2026-W31'. Da identidad temporal a las rutinas
// que se repiten (marcar el lunes de esta semana no marca el de la próxima).
const isoWeekKey = (date = new Date()) => {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); // jueves de esa semana
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
};

/**
 * El puntero, ya puesto al día con el calendario.
 *
 * EL PROBLEMA QUE RESUELVE. El puntero (`wr:cursor`) guarda en qué fase, qué
 * semana y qué día va el atleta. Se escribía una vez y no lo movía NADIE:
 * `advanceCursor` existía pero no se llamaba desde ningún sitio. Andrés llevaba
 * semanas viendo "Semana 6 de 8" y creía que era por no marcar las sesiones
 * como hechas. No era eso: marcar tampoco lo movía. Nada lo movía.
 *
 * CÓMO FUNCIONA AHORA. Junto al puntero se guarda la semana del calendario en
 * que se fijó (`fijadoEn`, tipo '2026-W37'). Cada semana real que pasa, el plan
 * avanza una semana. Sin marcar nada y sin fecha de inicio del plan, que no
 * existe.
 *
 * SE PUEDE REGRESAR. Decisión de Andrés: "avanza con el calendario pero si
 * quieres regrésalo, puedes". Cuando el atleta elige otra semana a mano, se
 * vuelve a sellar `fijadoEn` con la semana de hoy: se queda donde la puso, y a
 * partir de ahí vuelve a avanzar sola.
 *
 * Si el puntero guardado es viejo y no trae `fijadoEn`, se le pone la semana de
 * hoy en vez de avanzar de golpe: nadie debe abrir la app y encontrarse diez
 * semanas más adelante por un dato que faltaba.
 */
const cursorAlDia = (plan, cursor, hoy = new Date()) => {
  plan = expandeMicrociclos(plan);
  if (!isValidCursor(plan, cursor)) return cursor;
  // Si el coach borró sesiones de esa semana y el día guardado ya no existe, se acota al último que queda (la semana no cambia).
  const diasDeLaSemana = plan.find((f) => f.id === cursor.phaseId).weekData.find((w) => w.num === cursor.weekNum).days?.length ?? 0;
  if ((cursor.dayIdx ?? 0) > Math.max(0, diasDeLaSemana - 1)) cursor = { ...cursor, dayIdx: Math.max(0, diasDeLaSemana - 1) };
  // En pausa el plan no avanza: se queda donde está hasta que se reanude (ver `reanudarPlan`).
  if (cursor.pausa) return cursor;
  const semanaHoy = isoWeekKey(hoy);
  if (!cursor.fijadoEn) return { ...cursor, fijadoEn: semanaHoy };
  if (cursor.fijadoEn === semanaHoy) return cursor;

  const pasadas = semanasEntre(cursor.fijadoEn, semanaHoy);
  if (pasadas <= 0) return cursor; // el reloj fue hacia atrás: no se toca

  // Se avanza semana a semana por el plan, saltando de fase cuando toca.
  let fase = plan.findIndex((f) => f.id === cursor.phaseId);
  let semana = plan[fase].weekData.findIndex((w) => w.num === cursor.weekNum);
  for (let i = 0; i < pasadas; i += 1) {
    semana += 1;
    if (semana >= plan[fase].weekData.length) {
      if (fase + 1 >= plan.length) {   // se acabó el plan: se queda al final
        fase = plan.length - 1;
        semana = plan[fase].weekData.length - 1;
        break;
      }
      fase += 1;
      semana = 0;
    }
  }

  const destino = plan[fase].weekData[semana];
  const dia = Math.min(cursor.dayIdx, Math.max(0, (destino.days?.length ?? 1) - 1));
  // Lo marcado «solo hoy» (día elegido, sesiones agregadas) ya no vale; el aviso del coach sí se queda hasta que se acepte.
  return { ...(cursor.aviso ? { aviso: cursor.aviso } : null), phaseId: plan[fase].id, weekNum: destino.num, dayIdx: dia, fijadoEn: semanaHoy };
};

/* ------------------------- Mover y pausar el plan -------------------------
   Andrés, 16 oct 2026: «ni yo que soy el dueño sé cómo decir "este atleta se lastimó, regresa una semana"». Tres cosas distintas, cada una
   con su botón (simulación v3 aprobada):
     · Mover el plan  → cambia DÓNDE VA (fase y semana). El día sale siempre del calendario. Lo hace el atleta o su coach.
     · Pausar         → el plan deja de avanzar; reanudar lo suelta desde la misma semana.
   Todo vive en el puntero (`wr:cursor`): `pausa` ('2026-10-16', el día que se pausó) y el `aviso` del coach.
   (Hubo un «Agregar a hoy»; se quitó el mismo día: entrenar una sesión de otro día es darle play ahí, sin botón de más.) */

// Todas las semanas del plan en orden: [{ faseId, semana }].
const semanasEnOrden = (plan) => (expandeMicrociclos(plan) ?? []).flatMap((f) => (f.weekData ?? []).map((w) => ({ faseId: f.id, semana: w.num, bloqueada: !!w.bloqueada })));

/** La semana anterior a donde va el atleta (para «Una semana atrás»), o null si ya está en la primera. */
const semanaDeAtras = (plan, cursor) => {
  const lista = semanasEnOrden(plan);
  const i = lista.findIndex((x) => x.faseId === cursor?.phaseId && x.semana === cursor?.weekNum);
  return i > 0 ? lista[i - 1] : null;
};

/** El puntero ya movido a otra fase y semana, y vuelto a sellar con la semana de hoy (desde ahí avanza solo). Conserva la pausa y el aviso. */
const moverPlanA = (plan, cursor, faseId, semana, hoy = new Date()) => {
  const f = (expandeMicrociclos(plan) ?? []).find((x) => x.id === faseId);
  const w = f?.weekData?.find((x) => x.num === semana);
  if (!w) return cursor;
  if (w.bloqueada) return cursor; // semana que la ventana del plan comprado aún no abre: no se puede ir ahí
  const { diaElegidoEl, agregadas, ...resto } = cursor ?? {};
  void diaElegidoEl; void agregadas;
  const dia = Math.min(cursor?.dayIdx ?? 0, Math.max(0, (w.days?.length ?? 1) - 1));
  return { ...resto, phaseId: faseId, weekNum: semana, dayIdx: dia, fijadoEn: isoWeekKey(hoy) };
};

const pausarPlan = (cursor, hoy = new Date()) => ({ ...cursor, pausa: claveDeDia(hoy) });
const reanudarPlan = (cursor, hoy = new Date()) => {
  const { pausa, ...resto } = cursor ?? {};
  void pausa;
  return { ...resto, fijadoEn: isoWeekKey(hoy) };
};
const estaEnPausa = (cursor) => !!cursor?.pausa;

/** Cuántas semanas le quedan al plan después de la semana donde va (para saber hasta dónde se puede mirar hacia adelante). */
const semanasPorDelante = (plan, cursor) => {
  const lista = semanasEnOrden(plan);
  const i = lista.findIndex((x) => x.faseId === cursor?.phaseId && x.semana === cursor?.weekNum);
  return i < 0 ? 0 : lista.length - 1 - i;
};

/** Cuántas semanas de calendario van de una clave ISO a otra. */
const semanasEntre = (desde, hasta) => {
  const aLunes = (clave) => {
    const [anio, sem] = String(clave).split('-W').map(Number);
    if (!anio || !sem) return null;
    // El 4 de enero siempre cae en la semana ISO 1.
    const cuatroEne = new Date(Date.UTC(anio, 0, 4));
    const lunesUno = new Date(cuatroEne);
    lunesUno.setUTCDate(cuatroEne.getUTCDate() - ((cuatroEne.getUTCDay() || 7) - 1));
    lunesUno.setUTCDate(lunesUno.getUTCDate() + (sem - 1) * 7);
    return lunesUno;
  };
  const a = aLunes(desde);
  const b = aLunes(hasta);
  if (!a || !b) return 0;
  return Math.round((b - a) / (7 * 86400000));
};

// Id de sesión para planes 'weekly': incluye la semana del calendario.
const weeklySessionId = (dayIdx, date = new Date()) => `wk-${isoWeekKey(date)}-d${dayIdx}`;

// Id correcto según el tipo de plan (los periodizados conservan el de siempre).
const sessionIdFor = (kind, phaseId, weekNum, dayIdx, date = new Date()) => (
  kind === 'weekly' ? weeklySessionId(dayIdx, date) : sessionId(phaseId, weekNum, dayIdx)
);

// Todos los días de la semana en curso, con su índice real dentro de week.days
const daysOfCurrentWeek = (plan, kind, cursor) => {
  const phases = expandeMicrociclos(plan) ?? [];
  if (phases.length === 0) return { phase: null, week: null, items: [] };
  let phase = phases[0];
  let week = phase?.weekData?.[0] ?? null;
  if (kind !== 'weekly' && cursor) {
    const p = phases.find((x) => x.id === cursor.phaseId);
    const w = p?.weekData?.find((x) => x.num === cursor.weekNum);
    if (p && w) { phase = p; week = w; }
  }
  const items = (week?.days ?? []).map((day, dayIdx) => ({ day, dayIdx }));
  return { phase, week, items };
};

// La sesión que toca hoy. null = "No tienes rutina asignada para este día".
/* Un día OFF es descanso decidido por el coach, no una sesión.
   Antes contaba como una más: "6 días de entrenamiento" con el domingo de
   descanso dentro, "0/6 días" en la cabecera, y en la portada "Hoy te toca:
   Descanso · Empezar sesión". */
const esDescanso = (day) => (day?.cat || '') === 'off';

/* Los días de una semana en orden de calendario, CONSERVANDO su posición.
   Una sesión nueva se guarda al final de la lista. Si un coach le añade la de
   la tarde al lunes, en los datos queda después del domingo, y las pestañas
   del atleta salían "Lun, Mar, Mié, Jue, Vie, Dom, Lun".

   Se ordena solo al ENSEÑAR, nunca en los datos: el progreso del atleta
   (sesiones terminadas, pesos) se guarda por la posición de cada sesión.
   Reordenar la lista movería ese progreso a otro día sin avisar. Por eso cada
   elemento lleva su `idx` original. */
const ORDEN_DIAS = { Lun: 0, Mar: 1, 'Mié': 2, Mie: 2, Jue: 3, Vie: 4, 'Sáb': 5, Sab: 5, Dom: 6 };
const enOrdenDeSemana = (days = []) => days
  .map((day, idx) => ({ day, idx }))
  .sort((a, b) => (ORDEN_DIAS[a.day?.day] ?? 9) - (ORDEN_DIAS[b.day?.day] ?? 9) || a.idx - b.idx);

const sessionForToday = (plan, kind, cursor, date = new Date()) => {
  if (cursor?.pausa) return null; // plan en pausa: hoy no toca nada de él
  const wd = weekdayToday(date);
  const { phase, week, items } = daysOfCurrentWeek(plan, kind, cursor);
  if (!phase || !week) return null;

  /* EL DÍA QUE EL ATLETA ELIGIÓ HOY GANA AL CALENDARIO, SOLO POR HOY.
     Andrés, 24 sep 2026: "qué pasa si quiere mover el día" — y eligió que
     signifique "hoy hago este otro".

     Antes, "Cambiar día" guardaba el día elegido pero esta función lo ignoraba:
     miraba solo el día de la semana del calendario. Un martes se elegía el
     jueves y la portada seguía diciendo "hoy te toca" lo del martes, mientras
     la pantalla del día creía que era el jueves. Dos pantallas, dos respuestas.

     Se sella con la FECHA y vale solo ese día. Mañana manda otra vez el
     calendario, que es lo que Andrés decidió desde el principio: "avanza con el
     calendario, pero si quieres regrésalo, puedes". */
  if (cursor?.diaElegidoEl === claveDeDia(date)) {
    const elegido = items.find(({ dayIdx }) => dayIdx === cursor.dayIdx);
    if (elegido && !esDescanso(elegido.day)) {
      return {
        phase,
        week,
        dayIdx: elegido.dayIdx,
        day: elegido.day,
        id: sessionIdFor(kind, phase.id, week.num, elegido.dayIdx, date),
        sesionesHoy: 1,
        elegido: true,
      };
    }
  }
  /* TODAS las de hoy, no la primera. Un día puede tener dos sesiones —mañana y
     tarde—, y con `find` la segunda no existía para la portada: el atleta veía
     solo la de la mañana y nada le avisaba de que quedaba otra. */
  const deHoy = items.filter(({ day }) => day.day === wd && !esDescanso(day));
  const hit = deHoy[0];
  if (!hit) return null;
  return {
    phase,
    week,
    dayIdx: hit.dayIdx,
    day: hit.day,
    id: sessionIdFor(kind, phase.id, week.num, hit.dayIdx, date),
    sesionesHoy: deHoy.length,
  };
};

/**
 * Dónde va un atleta: fase, semana y día. Lo marca "AQUÍ VAS" en la hoja del
 * programa, y "AQUÍ VA" cuando lo mira su coach.
 *
 * Existe para que el atleta y el coach no lo calculen cada uno por su lado.
 * Dos copias de esta cuenta es justo como la app llegó a tener dos respuestas
 * distintas a "cuál es mi día".
 *
 * `cursorGuardado` es lo que la app del atleta tiene en 'wr:cursor'. Si falta o
 * es de un plan viejo, se parte del primer día; y se pone al día con el
 * calendario, igual que en su teléfono. `dia` va en null si hoy descansa: se
 * marca solo la semana.
 */
const dondeVa = (plan, kind, cursorGuardado, date = new Date()) => {
  if (!plan?.length) return null;
  const base = isValidCursor(plan, cursorGuardado) ? cursorGuardado : defaultCursor(plan);
  const cursor = cursorAlDia(plan, base, date);
  const hoy = sessionForToday(plan, kind, cursor, date);
  if (hoy) return { faseId: hoy.phase.id, semana: hoy.week.num, dia: hoy.dayIdx };
  const semana = resolveCursor(plan, cursor);
  return semana ? { faseId: semana.phase.id, semana: semana.week.num, dia: null } : null;
};

// Resumen de la semana para la tarjeta "Tu semana": qué días entrenan, cuál es
// hoy y cuál es el siguiente. No depende de sesiones completadas.
const weekOverview = (plan, kind, cursor, date = new Date()) => {
  const todayKey = weekdayToday(date);
  const { items } = daysOfCurrentWeek(plan, kind, cursor);
  // Todas las sesiones de cada día, no solo la primera: ver sessionForToday.
  const byWeekday = new Map();
  items.forEach(({ day, dayIdx }) => {
    if (!byWeekday.has(day.day)) byWeekday.set(day.day, []);
    byWeekday.get(day.day).push({ day, dayIdx });
  });
  const order = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const days = order.map((key) => {
    const todas = byWeekday.get(key) || [];
    const reales = todas.filter(({ day }) => !esDescanso(day));
    return {
      key,
      isToday: key === todayKey,
      hasSession: reales.length > 0,
      // El coach puso descanso a propósito: no es lo mismo que un día sin nada.
      descanso: todas.length > 0 && reales.length === 0,
      sesiones: reales.length,
      name: reales.map(({ day }) => day.name).filter(Boolean).join(' + ') || null,
      dayIdx: reales[0]?.dayIdx ?? null,
    };
  });
  const todayPos = order.indexOf(todayKey);
  const next = days
    .map((d, i) => ({ ...d, pos: i }))
    .filter((d) => d.hasSession && d.pos > todayPos)[0]
    ?? days.map((d, i) => ({ ...d, pos: i })).filter((d) => d.hasSession)[0]
    ?? null;
  return { days, next, trainingDays: days.filter((d) => d.hasSession).length };
};

// Cursor por defecto: primer día del plan
const defaultCursor = (plan) => {
  const phase = plan?.[0];
  const week = phase?.weekData?.[0];
  if (!phase || !week) return null;
  return { phaseId: phase.id, weekNum: week.num, dayIdx: 0 };
};
/* ---- sesiones que en el plan son solo "Repite la sesión del lunes" ----

   En el plan de Andrés hay 7 sesiones de tarde —los jueves de las 7 semanas de
   Potencia— que no traen ejercicios: solo el texto "Repite la sesión de French
   Contrast del lunes con las mismas cargas de esta semana". El atleta tenía que
   ir al lunes a ver qué hacer, y el jueves no podía anotar sus pesos porque no
   había ejercicios donde anotarlos.

   Se resuelven al LEER, sin tocar el plan: se busca en la MISMA semana una
   sesión con ejercicios que se llame igual. Por el nombre de la sesión, no
   interpretando la frase (solo se exige que el texto diga «repite»). Comprobado
   por SQL en las 7: cada semana tiene exactamente una candidata, la del lunes.

   Si hubiera varias con ese nombre, se usa la del día que menciona el texto; y
   si aun así no queda una sola, no se adivina: se enseña el texto como estaba. */
const sinDuracion = (texto = '') => texto.replace(/\s*·\s*~.*$/, '').trim();
const DIA_EN_TEXTO = [
  ['lunes', 'Lun'], ['martes', 'Mar'], ['miércoles', 'Mié'], ['miercoles', 'Mié'],
  ['jueves', 'Jue'], ['viernes', 'Vie'], ['sábado', 'Sáb'], ['sabado', 'Sáb'], ['domingo', 'Dom'],
];

/**
 * Si la entrada `idx` de la semana es solo texto que dice «repite…», la entrada que repite:
 * { day, idx }. Si no, null. Los pesos que anota el atleta se guardan con la llave de ESTA entrada,
 * así que el jueves y el lunes tienen cada uno los suyos.
 */
const sesionQueRepite = (week, idx) => {
  const dia = week?.days?.[idx];
  if (!dia || esDescanso(dia)) return null;
  const filas = dia.exercises || [];
  const notas = filas.filter((e) => e.isNote && e.text);
  if (!notas.length || filas.some((e) => !e.isNote)) return null;
  const texto = notas.map((e) => e.text).join(' ').toLowerCase();
  if (!/repit/.test(texto)) return null;
  const nombre = sinDuracion(dia.name || '');
  if (!nombre) return null;
  const candidatas = week.days
    .map((day, i) => ({ day, idx: i }))
    .filter((c) => c.idx !== idx && sinDuracion(c.day.name || '') === nombre
      && (c.day.exercises || []).some((e) => !e.isNote));
  if (candidatas.length === 0) return null;
  const mencionado = DIA_EN_TEXTO.find(([palabra]) => texto.includes(palabra))?.[1];
  return candidatas.find((c) => c.day.day === mencionado) || (candidatas.length === 1 ? candidatas[0] : null);
};

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// El lunes de una semana ISO: "2026-W38" → 14 sep 2026 (en UTC).
const lunesDeSemanaIso = (clave) => {
  const m = /^(\d{4})-W(\d{2})$/.exec(clave || '');
  if (!m) return null;
  const cuatroDeEnero = new Date(Date.UTC(Number(m[1]), 0, 4)); // siempre cae en la semana 1
  const lunes = new Date(cuatroDeEnero);
  lunes.setUTCDate(4 - ((cuatroDeEnero.getUTCDay() || 7) - 1) + (Number(m[2]) - 1) * 7);
  return lunes;
};

/**
 * Los siete días de la semana del calendario en la que estamos, con su fecha.
 *
 * La tira de arriba de la sesión los necesita: el plan dice "Lun", "Mié", pero
 * el atleta piensa en "15", "17". Se calcula desde el LUNES de la semana ISO
 * actual, que es el mismo que usa `isoWeekKey` para avanzar el puntero — así
 * la tira y el plan nunca se desfasan.
 */
const diasDeEstaSemana = (hoy = new Date()) => {
  const lunes = lunesDeSemanaIso(isoWeekKey(hoy));
  const claves = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const hoyClave = weekdayToday(hoy);
  return claves.map((clave, i) => {
    const fecha = lunes ? new Date(lunes) : null;
    if (fecha) fecha.setUTCDate(lunes.getUTCDate() + i);
    return {
      clave,
      numero: fecha ? fecha.getUTCDate() : null,
      esHoy: clave === hoyClave,
    };
  });
};

const LLAVE_SEMANAL = /^wk-(\d{4}-W\d{2})-d(\d+)$/;

/** Dónde vive una sesión por su llave: `{ phaseId, weekNum, dayIdx }`, `{ semanal: true, semanaIso, dayIdx }` o `null`. Un `#2` al final (una vez anterior que se hizo) no cuenta. */
const lugarDeSesion = (id) => {
  const llave = String(id ?? '').split('#')[0];
  const semanal = /^wk-(.+)-d(\d+)$/.exec(llave);
  if (semanal) return { semanal: true, semanaIso: semanal[1], dayIdx: Number(semanal[2]) };
  const m = /^(.+)-w(\d+)-d(\d+)$/.exec(llave);
  return m ? { phaseId: m[1], weekNum: Number(m[2]), dayIdx: Number(m[3]) } : null;
};

/**
 * Cada vez que el atleta anotó peso en un ejercicio, de la más vieja a la más
 * nueva, con el `orden` de la sesión en el tiempo.
 *
 * Plan por fases: cada día del plan tiene su llave, y el orden es el del plan.
 *
 * Rutina que se repite: la MISMA rutina vuelve cada semana, así que cada semana
 * del calendario es un registro distinto (`wk-2026-W38-d0`). Hasta el 15 sep
 * 2026 la pantalla de la sesión la guardaba con la llave del plan
 * (`p-…-w1-d0`), que es la misma todas las semanas: esos registros viejos se
 * siguen leyendo y cuentan como los más antiguos.
 */
const registrosDePeso = (plan, sessionsData, exName, kind = 'periodized') => {
  const objetivo = (exName || '').toLowerCase().trim();
  const registros = [];
  const ordenes = new Map();
  if (!objetivo) return { registros, ordenDe: () => null };
  const datos = sessionsData || {};
  const semanales = kind === 'weekly'
    ? Object.keys(datos).map((k) => [k, LLAVE_SEMANAL.exec(k)]).filter(([, m]) => m)
    : [];

  // Lo de una vez ANTERIOR de la misma sesión (`anteriores`: la hizo otra vez, o volvió a empezar el plan) también es historial. Va aparte: no tiene lugar en el orden del plan.
  const deAntes = [];
  const lee = (id, orden, week, di, donde) => {
    leeUna(datos[id], id, orden, week, di, donde, registros);
    const previas = Array.isArray(datos[id]?.anteriores) ? datos[id].anteriores : [];
    previas.forEach((sd, i) => leeUna(sd, `${id}#${i + 1}`, null, week, di, donde, deAntes));
  };
  const leeUna = (sd, id, orden, week, di, donde, lista) => {
    if (!sd?.exercises) return;
    const day = week.days[di];
    // Incluye las sesiones "repite la del lunes": lo anotado ahí también es progreso.
    const todos = ((sesionQueRepite(week, di)?.day ?? day).exercises || []).map((e, i) => ({ ex: e, key: `${i}` }));
    for (const { ex, key } of todos) {
      if (!ex.name || ex.isNote) continue;
      if (ex.name.toLowerCase().trim() !== objetivo) continue;
      const dato = sd.exercises[key];
      const kilos = parseFloat(dato?.weight);
      if (!dato?.weight || Number.isNaN(kilos)) continue;
      lista.push({ id, orden, kilos, weight: dato.weight, vueltas: dato.vueltas ?? null, cuando: sd.completedAt || null, donde });
    }
  };

  if (kind === 'weekly') {
    /* Una rutina que se repite vive en UNA semana: la del plan. Los registros
       son las semanas del CALENDARIO, no las del plan, así que este recorrido
       va aparte. Metido dentro del recorrido de fases y semanas —como estaba—
       cada registro se leía una vez por semana del plan, y el historial salía
       duplicado en cuanto la rutina tuviera dos. */
    const phase = (plan ?? [])[0];
    const week = phase?.weekData?.[0];
    for (let di = 0; di < (week?.days?.length ?? 0); di++) {
      const dia = String(di).padStart(3, '0');
      const idDelPlan = sessionId(phase.id, week.num, di);
      ordenes.set(idDelPlan, `0000-W00-d${dia}`);
      lee(idDelPlan, `0000-W00-d${dia}`, week, di, phase.name || 'Rutina');
      for (const [k, m] of semanales) {
        if (Number(m[2]) !== di) continue;
        const lunes = lunesDeSemanaIso(m[1]);
        const donde = lunes ? `Semana del ${lunes.getUTCDate()} ${MESES_CORTOS[lunes.getUTCMonth()]}` : m[1];
        lee(k, `${m[1]}-d${dia}`, week, di, donde);
      }
    }
  } else {
    let n = 0;
    for (const phase of (plan ?? [])) {
      for (const week of (phase.weekData ?? [])) {
        for (let di = 0; di < (week.days?.length ?? 0); di++) {
          n += 1;
          // Con ceros delante para que el orden sea TEXTO en los dos modos: si
          // uno fuera número y otro texto, compararlos sería una bomba de tiempo.
          const orden = String(n).padStart(6, '0');
          const idDelPlan = sessionId(phase.id, week.num, di);
          ordenes.set(idDelPlan, orden);
          lee(idDelPlan, orden, week, di, `${phase.name || phase.id} · sem ${week.num}`);
        }
      }
    }
  }
  registros.sort((a, b) => (a.orden < b.orden ? -1 : a.orden > b.orden ? 1 : 0));
  // Cada una de antes entra por su fecha: justo después de lo último que ya se había hecho entonces (sin fecha, al principio).
  deAntes.sort((a, b) => String(a.cuando ?? '').localeCompare(String(b.cuando ?? ''))).forEach((r, i) => {
    let lugar = 0;
    if (r.cuando) registros.forEach((x, j) => { if (x.cuando && x.cuando <= r.cuando) lugar = j + 1; });
    registros.splice(lugar || Math.min(i, registros.length), 0, r);
  });

  /* El orden de una sesión en el tiempo. Una llave desconocida devuelve un
     valor que va DESPUÉS de todo: así "lo anterior a ella" es todo lo anotado,
     que es la respuesta correcta (si la llave no se conoce, no tiene registros
     propios que se puedan colar como "antes"). Antes devolvía null, y con null
     `findPreviousWeight` dejaba de filtrar y volvía a enseñar el peso de hoy. */
  const ordenDe = (id) => {
    if (ordenes.has(id)) return ordenes.get(id);
    const m = LLAVE_SEMANAL.exec(String(id ?? ''));
    return m ? `${m[1]}-d${String(m[2]).padStart(3, '0')}` : '~~~~';
  };
  return { registros, ordenDe };
};

/**
 * El último peso que anotó ANTES de la sesión que está viendo.
 *
 * `actual` es la llave de esa sesión. Antes no se pasaba y se devolvía el
 * último peso del plan entero, incluido el que se acababa de anotar HOY: el
 * atleta ponía 90 y "Antes: 90 kg" le repetía su propio número en vez de
 * recordarle los 85 de la vez pasada. Sin `actual`, devuelve el último de todos.
 */
const findPreviousWeight = (plan, sessionsData, exName, { kind = 'periodized', actual } = {}) => {
  const { registros, ordenDe } = registrosDePeso(plan, sessionsData, exName, kind);
  const tope = actual == null ? null : ordenDe(actual);
  const deEstaVuelta = registros.filter((r) => r.orden !== null && (tope === null || r.orden < tope));
  // Nada antes en esta vuelta: lo último de las veces anteriores (sin contar lo que hizo después de la sesión que se está viendo).
  const hechaEl = actual == null ? null : sessionsData?.[actual]?.completedAt ?? null;
  const previos = tope === null ? registros
    : deEstaVuelta.length ? deEstaVuelta : registros.filter((r) => r.orden === null && !(hechaEl && r.cuando && r.cuando >= hechaEl));
  const ultimo = previos[previos.length - 1];
  // `vueltas`: lo anotado vuelta por vuelta esa vez, si el ejercicio cambiaba de una a otra (ver `porVuelta.js`).
  return ultimo ? { weight: ultimo.weight, vueltas: ultimo.vueltas } : null;
};

/**
 * Todo lo que el atleta ha levantado en un ejercicio, en orden.
 *
 * `findPreviousWeight` (arriba) devuelve solo el último dato, que sirve para no
 * olvidar cuánto pusiste la vez pasada. Esto es lo otro que pidió Andrés:
 * "saber su progreso", que es una historia, no un dato suelto.
 *
 * Devuelve [{ kilos, cuando, donde, id }] de lo más viejo a lo más nuevo. `cuando`
 * puede venir vacío: las sesiones sin terminar no tienen fecha de cierre, y aun
 * así el peso anotado cuenta.
 */
const historialDePeso = (plan, sessionsData, exName, kind = 'periodized') => (
  registrosDePeso(plan, sessionsData, exName, kind).registros
    // `id`: la sesión de donde salió (los stickers lo usan para dejar fuera la de hoy al buscar su mejor marca de antes).
    .map(({ kilos, cuando, donde, id }) => ({ kilos, cuando, donde, id }))
);

const totalProgress = (plan, sessionsData) => {
  let total = 0, completed = 0;
  (plan ?? []).forEach(p => p.weekData.forEach(w => w.days.forEach((_, i) => {
    total++;
    if (sessionsData[sessionId(p.id, w.num, i)]?.completed) completed++;
  })));
  return { total, completed, pct: total > 0 ? (completed / total) * 100 : 0 };
};

// Carga relativa estimada por semana (para visualizar arco de fase)
const getWeekLoad = (week, phaseId) => {
  if (!week.load) return 30;
  // sets x reps al X%
  let m = week.load.match(/(\d+)x(\d+)[^%]*(\d+)%/);
  if (m) return Math.min(100, parseInt(m[1]) * parseInt(m[2]) * parseInt(m[3]) / 100);
  // Solo porcentaje
  m = week.load.match(/(\d+)%/);
  if (m) return parseInt(m[1]);
  // Defaults por fase
  const def = { f1: 20, f2: 50, f3: 70, f4: 85, f5: 95, deload: 40, f6: 70, f7: 80, f8: 85 };
  return def[phaseId] || 50;
};

// Expandir abreviaturas para que sean legibles
const formatIntensity = (intensity) => {
  if (!intensity) return null;
  let i = String(intensity);
  i = i.replace(/\bBW\s*\+\s*DB\b/gi, 'Peso corporal + mancuernas');
  i = i.replace(/\bBW\s*\+\s*barra\b/gi, 'Peso corporal + barra');
  i = i.replace(/\bBW\b/gi, 'Peso corporal');
  i = i.replace(/\bDB\b/gi, 'mancuernas');
  return i;
};

// Inferir descanso recomendado por ejercicio/fase
const inferRest = (ex, phaseId) => {
  if (!ex || ex.isNote) return null;
  const name = (ex.name || '').toLowerCase();
  const intensity = (ex.intensity || '').toLowerCase();
  // Trabajo neural máximo (sprints, saltos, plios, throws, cluster)
  if (name.match(/sprint|salto|jump|plio|throw|hang clean|push press|broad jump|box jump|med ball/)) {
    return 'Completa · 2-3 min';
  }
  // Cluster del French Contrast (F5)
  if (name.includes('cluster') || intensity.includes('cluster')) {
    return '3-4 min entre clusters';
  }
  // Fuerza máxima (F4, F5 con compuestos pesados ≥80%)
  // «85% intensidad» no es un porcentaje del 1RM: no dice que la carga sea máxima.
  const pctMatch = /%\s*intensidad/.test(intensity) ? null : intensity.match(/(\d+)\s*%/);
  const pct = pctMatch ? parseInt(pctMatch[1]) : null;
  if ((phaseId === 'f4' || phaseId === 'f5') && (ex.role === 'main' || (pct && pct >= 80))) {
    return '3-5 min';
  }
  // Compuestos en hipertrofia con RIR bajo
  if (phaseId === 'f3' && ex.role === 'main') {
    return '2-3 min';
  }
  // Hipertrofia accesorios
  if (phaseId === 'f3') return '60-90 s';
  // Adaptación (F2)
  if (phaseId === 'f2') {
    if (ex.role === 'main') return '90-120 s';
    return '60-90 s';
  }
  // Trabajo de tobillo, core, movilidad
  if (name.match(/tobillo|pallof|plancha|hanging|core|mcgill|movilidad/)) {
    return '45-60 s';
  }
  // Default
  if (ex.role === 'main') return '2 min';
  return '60-90 s';
};

// Mapear ejercicio a patrón de movimiento
const getPattern = (name) => {
  const n = (name || '').toLowerCase();
  if (n.match(/sprint|aceleraci|tempo run/)) return 'sprint';
  if (n.match(/box jump|broad jump|jump squat|salto vertical|salto horizontal/)) return 'jump';
  if (n.match(/clean|hang clean|power clean/)) return 'olympic';
  if (n.match(/split squat|bulgarian|pistol|step up|lunge/)) return 'squat_uni';
  if (n.match(/back squat|front squat|goblet squat|speed squat/)) return 'squat';
  if (n.match(/trap bar|deadlift|rdl|romanian|hip thrust|nordic curl|ghr/)) return 'hinge';
  if (n.match(/bench press|incline bench|db bench|fondos|push.?up/)) return 'push_h';
  if (n.match(/overhead|shoulder press|push press|military|landmine press/)) return 'push_v';
  if (n.match(/pull.?up|chin.?up|lat pulldown|pulldown/)) return 'pull_v';
  if (n.match(/\brow\b|barbell row|t.?bar|pendlay/)) return 'pull_h';
  if (n.match(/face pull/)) return 'pull_h';
  if (n.match(/curl|extension|raise|fly|press cover/)) return 'isolation';
  if (n.match(/plank|plancha|pallof|hanging|core|mcgill|leg raise|knee raise/)) return 'core';
  if (n.match(/throw|med ball/)) return 'rotation';
  if (n.match(/calf|gemelo|pantorrilla/)) return 'calf';
  if (n.match(/movilidad|stretch|foam|caminata|walk|cool/)) return 'mobility';
  if (n.match(/cuts|pro agility|l-drill|cod/)) return 'cod';
  if (n.match(/balance|propio/)) return 'balance';
  return 'generic';
};

// Mapear ejercicio a músculos primary/secondary
// Si se pasa `focus`, ese músculo pasa a ser primary y los demás del original se mueven a secondary
const getMuscles = (name, focus) => {
  const n = (name || '').toLowerCase();
  let result;
  // Squats bilaterales
  if (n.match(/back squat|speed squat/)) result = { primary: ['cuadriceps', 'gluteos'], secondary: ['core', 'isquios'] };
  else if (n.match(/front squat|goblet/)) result = { primary: ['cuadriceps', 'core'], secondary: ['gluteos'] };
  // Squats unilaterales
  else if (n.match(/bulgarian|pistol|split squat/)) result = { primary: ['cuadriceps', 'gluteos'], secondary: ['isquios', 'core'] };
  else if (n.match(/lunge/)) result = { primary: ['cuadriceps', 'gluteos'], secondary: ['isquios'] };
  else if (n.match(/step up/)) result = { primary: ['cuadriceps', 'gluteos'], secondary: ['pantorrillas'] };
  // Hinge
  else if (n.match(/trap bar/)) result = { primary: ['cuadriceps', 'gluteos', 'isquios'], secondary: ['espalda_baja', 'trapecio'] };
  else if (n.match(/hip thrust/)) result = { primary: ['gluteos'], secondary: ['isquios'] };
  else if (n.match(/nordic|ghr/)) result = { primary: ['isquios'], secondary: ['gluteos'] };
  else if (n.match(/rdl|romanian|deadlift/)) result = { primary: ['isquios', 'gluteos'], secondary: ['espalda_baja', 'trapecio'] };
  // Push horizontal
  else if (n.match(/incline bench|incline db/)) result = { primary: ['pecho', 'hombros_f'], secondary: ['triceps'] };
  else if (n.match(/bench press|db bench|fondos|chest/)) result = { primary: ['pecho', 'triceps'], secondary: ['hombros_f'] };
  else if (n.match(/push.?up/)) result = { primary: ['pecho', 'triceps'], secondary: ['core'] };
  // Push vertical
  else if (n.match(/overhead|shoulder press|push press|military|landmine press/)) result = { primary: ['hombros_f', 'triceps'], secondary: ['core'] };
  // Pull vertical
  else if (n.match(/pull.?up|chin.?up/)) result = { primary: ['dorsal', 'biceps'], secondary: ['trapecio'] };
  else if (n.match(/lat pulldown|pulldown/)) result = { primary: ['dorsal', 'biceps'], secondary: ['trapecio'] };
  // Pull horizontal
  else if (n.match(/face pull/)) result = { primary: ['hombros_b', 'trapecio'], secondary: [] };
  else if (n.match(/\brow\b|barbell row|t.?bar|pendlay|cable row/)) result = { primary: ['dorsal', 'biceps'], secondary: ['hombros_b', 'trapecio'] };
  // Olympic
  else if (n.match(/clean|jerk|snatch/)) result = { primary: ['cuadriceps', 'gluteos', 'trapecio'], secondary: ['hombros_f', 'core'] };
  // Isolation
  else if (n.match(/hamstring curl/)) result = { primary: ['isquios'], secondary: [] };
  else if (n.match(/leg extension/)) result = { primary: ['cuadriceps'], secondary: [] };
  else if (n.match(/hammer curl|bicep curl|biceps/)) result = { primary: ['biceps'], secondary: [] };
  else if (n.match(/triceps|tríceps|overhead tricep/)) result = { primary: ['triceps'], secondary: [] };
  else if (n.match(/lateral raise/)) result = { primary: ['hombros_f'], secondary: [] };
  else if (n.match(/rear delt/)) result = { primary: ['hombros_b'], secondary: [] };
  else if (n.match(/pec fly|cable fly/)) result = { primary: ['pecho'], secondary: ['hombros_f'] };
  else if (n.match(/shrug/)) result = { primary: ['trapecio'], secondary: [] };
  // Core
  else if (n.match(/pallof|plank|plancha|hanging|leg raise|knee raise|mcgill/)) result = { primary: ['core'], secondary: [] };
  // Calf
  else if (n.match(/calf|gemelo|pantorrilla/)) result = { primary: ['pantorrillas'], secondary: [] };
  // Sprint
  else if (n.match(/sprint|aceleraci|tempo run/)) result = { primary: ['cuadriceps', 'isquios', 'gluteos', 'pantorrillas'], secondary: ['core'] };
  // Jumps
  else if (n.match(/jump|salto/)) result = { primary: ['cuadriceps', 'gluteos', 'pantorrillas'], secondary: ['isquios', 'core'] };
  // Throws
  else if (n.match(/throw|med ball/)) result = { primary: ['core', 'hombros_f'], secondary: ['pecho'] };
  // COD
  else if (n.match(/cuts|pro agility|l-drill|cod/)) result = { primary: ['cuadriceps', 'gluteos', 'pantorrillas'], secondary: ['core'] };
  // Tobillo
  else if (n.match(/tobillo|peroneal|tibial/)) result = { primary: ['pantorrillas'], secondary: [] };
  else result = { primary: [], secondary: [] };

  // Override con focus específico
  if (focus && (result.primary.includes(focus) || result.secondary.includes(focus))) {
    const all = [...result.primary, ...result.secondary];
    result = { primary: [focus], secondary: all.filter(m => m !== focus) };
  }
  return result;
};

/**
 * LA FORMA DEL PLAN. Son tres, las mismas que se escogen al crearlo:
 *   'rutina'  — una sola semana que se repite siempre.
 *   'semanas' — varias semanas seguidas que avanzan, sin fases a la vista.
 *   'fases'   — un programa por fases, cada una con su nombre y objetivo.
 *
 * Andrés, PDF 2.0 (18 sep 2026): "acuérdate que son 3 vertientes… siempre
 * debes de poder cambiarla al que quieras". El plan guarda cuál es en
 * `data.estructura`; antes solo guardaba `kind`, y "varias semanas" y
 * "por fases" se guardaban igual, así que la app olvidaba cuál era.
 *
 * `kind` sigue guardándose al lado ('weekly' para la rutina, 'periodized' para
 * las otras dos) porque de él depende cómo se cuentan los días.
 */
const ESTRUCTURAS = ['rutina', 'semanas', 'fases'];
const estructuraDelPlan = (data) => {
  if (ESTRUCTURAS.includes(data?.estructura)) return data.estructura;
  if (data?.kind === 'weekly') return 'rutina';
  // Los planes de antes no la guardaban. "Varias semanas" se creaba con UNA
  // fase llamada "Mi programa"; con eso se reconoce.
  const fases = data?.phases ?? [];
  return fases.length === 1 && fases[0]?.name === 'Mi programa' ? 'semanas' : 'fases';
};
const kindDeEstructura = (estructura) => (estructura === 'rutina' ? 'weekly' : 'periodized');

/* En "varias semanas" las semanas se cuentan de corrido, de la 1 a la última,
   aunque por dentro el plan venga de varias fases (al pasar un programa por
   fases a semanas NO se juntan los datos: así el atleta no pierde dónde va ni
   lo que anotó, que se guarda por fase y semana). */
const semanasDelPlan = (plan) => (expandeMicrociclos(plan) ?? []).reduce((s, f) => s + (f.weekData?.length || 0), 0);
const semanaGlobal = (plan, faseId, semanaNum) => {
  let n = 0;
  for (const f of expandeMicrociclos(plan) ?? []) {
    for (const w of f.weekData ?? []) {
      n += 1;
      if (f.id === faseId && w.num === semanaNum) return n;
    }
  }
  return null;
};


/**
 * La semana de un atleta vista por su coach (ficha del atleta, reestructura visual 16 oct 2026): dónde va y, día por día, qué le toca
 * y cómo va: 'hecha' (todas las sesiones de ese día marcadas), 'saltada' (día pasado con sesión sin marcar), 'hoy', 'viene' (día que
 * todavía no llega), 'descanso' (el coach puso OFF) o 'nada'. Cuenta también las hechas, las que tocan y las saltadas.
 * Con avance sin terminar (16 dic 2026, `avanceSinTerminar`): un día que ya pasó es 'sinTerminar' y hoy 'enCurso', con `series` (`{ hechas, total }`); nunca 'saltada'.
 * `sesiones` es el mapa `wr:sessions` del atleta; `puntero`, su `wr:cursor`. `cambios`: las sesiones que el atleta pasó a otro día (`cambiosDeDia` de `lib/cambiosDeDia.js`): cuentan
 * en su día nuevo, y en el viejo ya no salen como saltadas. Puro: se prueba sin abrir la app.
 */
const semanaDelAtleta = (plan, kind, puntero, sesiones = {}, hoy = new Date(), cambios = new Map()) => {
  if (!plan?.length) return null;
  const base = isValidCursor(plan, puntero) ? puntero : defaultCursor(plan);
  const cursor = cursorAlDia(plan, base, hoy);
  const { phase, week, items } = daysOfCurrentWeek(plan, kind, cursor);
  if (!phase || !week) return null;
  const orden = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const posHoy = orden.indexOf(weekdayToday(hoy));
  const lunes = new Date(hoy); lunes.setHours(12, 0, 0, 0); lunes.setDate(lunes.getDate() - posHoy);
  const dias = orden.map((clave, pos) => {
    const todas = items.filter(({ day }) => day.day === clave || (clave === 'Mié' && day.day === 'Mie') || (clave === 'Sáb' && day.day === 'Sab'));
    const fecha = new Date(lunes); fecha.setDate(lunes.getDate() + pos);
    const dia = claveDeDia(fecha);
    const reales = todas.filter(({ day }) => !esDescanso(day)).map(({ day, dayIdx }) => ({ day, id: sessionIdFor(kind, phase.id, week.num, dayIdx, fecha) }))
      .filter(({ id }) => cambios.get(id)?.de !== dia);
    cambios.forEach((c) => { if (c.a === dia) reales.push({ day: c.day, id: c.id, era: c.de }); });
    // Las sesiones hechas de ese día (su llave en `wr:sessions`): con ellas la ficha del coach abre directo su entreno en las métricas.
    const idsHechos = reales.map(({ id }) => id).filter((id) => !!sesiones?.[id]?.completed);
    const hechas = idsHechos.length;
    // Lo anotado sin finalizar (desde la guía o la ficha): se suma de las sesiones del día que no están hechas.
    const avances = reales.filter(({ id }) => !sesiones?.[id]?.completed).map(({ day, id }) => avanceSinTerminar(day, sesiones?.[id])).filter(Boolean);
    const series = avances.length ? avances.reduce((a, x) => ({ hechas: a.hechas + x.hechas, total: a.total + x.total }), { hechas: 0, total: 0 }) : null;
    // Las que se cerraron solas por abandonadas (17 dic 2026, `cierreSolo`): siguen contando como hechas, y el coach lo ve: «Hecha · 7 de 18 · se cerró sola».
    const solas = reales.filter(({ id }) => sesiones?.[id]?.completed && sesiones?.[id]?.entreno?.cerradaSola);
    const seriesSolas = solas.map(({ day, id }) => seriesDeLaSesion(day, sesiones?.[id])).filter(Boolean)
      .reduce((a, x) => ({ hechas: a.hechas + x.hechas, total: a.total + x.total }), { hechas: 0, total: 0 });
    let estado = 'nada';
    if (reales.length) {
      if (hechas === reales.length) estado = 'hecha';
      else if (series && pos < posHoy) estado = 'sinTerminar';
      else if (series && pos === posHoy) estado = 'enCurso';
      else if (pos < posHoy) estado = 'saltada';
      else if (pos === posHoy) estado = 'hoy';
      else estado = 'viene';
    } else if (todas.some(({ day }) => esDescanso(day))) estado = 'descanso';
    return {
      clave, esHoy: pos === posHoy, estado, sesiones: reales.length, hechas, idsHechos, series: estado === 'hecha' && solas.length ? seriesSolas : series,
      cerradaSola: estado === 'hecha' && solas.length > 0,
      nombre: reales.map(({ day }) => sinDuracion(day.name || '')).filter(Boolean).join(' + ') || null,
      // De qué día venían las que el atleta pasó a este (`AAAA-MM-DD`).
      movidas: reales.filter((r) => r.era).map((r) => r.era),
    };
  });
  const faseIdx = plan.findIndex((f) => f.id === phase.id);
  const semanaIdx = phase.weekData.findIndex((w) => w.num === week.num);
  return {
    faseIdx, fase: phase, semana: week, semanaIdx, semanasDeLaFase: phase.weekData.length,
    dias,
    hechas: dias.reduce((n, d) => n + d.hechas, 0),
    tocan: dias.reduce((n, d) => n + d.sesiones, 0),
    saltadas: dias.filter((d) => d.estado === 'saltada').length,
  };
};

/* ------------------- El marcador recuerda de qué plan es -------------------
   29 oct 2026. Al atleta Andrés la app lo regresó a «Recuperación · Semana 1» estando en Fuerza: al arrancar no reconoció su marcador
   (`wr:cursor`) y guardó el primer día del plan encima, sin avisar. Un marcador que no cabe en el plan puede ser tres cosas distintas, y antes
   las tres terminaban en «semana 1»:
     · el MISMO plan editado (el coach borró la semana o la fase donde iba) → se va a la semana más cercana que sí existe;
     · un plan NUEVO (al asignar uno, la fila se reescribe con ids de fase nuevos) → empieza al principio (o donde dejó la compra);
     · un marcador sin datos de su plan (los de antes de este cambio) → si su fase sigue, se acota a esa fase; si no, se trata como plan nuevo.
   Para distinguirlas, el marcador guarda las fases del plan en que se puso (`planFases`) y su posición en el plan (`pos`): si al menos una de
   esas fases sigue en el plan, es el mismo plan. */
const fasesDelPlan = (plan) => (expandeMicrociclos(plan) ?? []).map((f) => f.id);
const posicionEnElPlan = (plan, cursor) => semanasEnOrden(plan).findIndex((x) => x.faseId === cursor?.phaseId && x.semana === cursor?.weekNum);

/** El marcador con las fases de su plan y su posición, para reconocerlo después (ver arriba). */
const selloDelPlan = (plan, cursor) => {
  if (!cursor || !plan?.length) return cursor;
  return { ...cursor, planFases: fasesDelPlan(plan), pos: Math.max(0, posicionEnElPlan(plan, cursor)) };
};

/** ¿Este marcador ya trae el sello de este plan? (Si no, se vuelve a guardar una vez con él.) */
const tieneSelloDe = (plan, cursor) => Array.isArray(cursor?.planFases) && cursor.planFases.join('|') === fasesDelPlan(plan).join('|')
  && cursor.pos === Math.max(0, posicionEnElPlan(plan, cursor));

/**
 * Qué marcador usar con un plan: `{ cursor, motivo }`. `motivo`: null (el guardado sirve), 'nuevo' (no había ninguno), 'reparado' (mismo plan
 * editado: semana más cercana) o 'plan-nuevo' (otro plan: al principio, o en `base`, donde dejó la compra). NO guarda nada.
 */
const reparaCursor = (planCrudo, guardado, { base = null } = {}) => {
  const plan = expandeMicrociclos(planCrudo);
  if (!plan?.length) return { cursor: null, motivo: null };
  if (isValidCursor(plan, guardado)) return { cursor: guardado, motivo: null };
  const inicio = isValidCursor(plan, base) ? base : defaultCursor(plan);
  if (!guardado || !guardado.phaseId) return { cursor: inicio, motivo: 'nuevo' };
  const ids = plan.map((f) => f.id);
  const fase = plan.find((f) => f.id === guardado.phaseId);
  const mismoPlan = Array.isArray(guardado.planFases) ? guardado.planFases.some((id) => ids.includes(id)) : !!fase;
  if (!mismoPlan) return { cursor: inicio, motivo: 'plan-nuevo' };
  // Lo que el marcador traía y no es la semana: la pausa y el aviso del coach se quedan; el sello de semana también (sigue avanzando desde ahí).
  const { phaseId, weekNum, pos, planFases, motivo, ...resto } = guardado;
  void phaseId; void weekNum; void pos; void planFases; void motivo;
  let destino = null;
  if (fase?.weekData?.length) {
    // La fase sigue y su semana no: la semana de esa fase con el número más cercano (la anterior si empatan).
    destino = fase.weekData.reduce((mejor, w) => {
      if (!mejor) return w;
      const d = Math.abs(w.num - guardado.weekNum);
      const dm = Math.abs(mejor.num - guardado.weekNum);
      return d < dm || (d === dm && w.num < mejor.num) ? w : mejor;
    }, null);
    destino = destino ? { faseId: fase.id, semana: destino.num } : null;
  }
  if (!destino) {
    // La fase ya no está: la misma posición del plan (o la última semana, si el plan quedó más corto).
    const lista = semanasEnOrden(plan);
    if (!lista.length) return { cursor: inicio, motivo: 'plan-nuevo' };
    destino = lista[Math.min(Math.max(0, Number.isInteger(pos) ? pos : 0), lista.length - 1)];
  }
  return { cursor: { ...resto, phaseId: destino.faseId, weekNum: destino.semana, dayIdx: guardado.dayIdx ?? 0 }, motivo: 'reparado' };
};

export {
  diasDeLaSemana, diaQueAbre, lugarDeSesion, lunesDeSemanaIso,
  selloDelPlan, tieneSelloDe, reparaCursor,
  ESTRUCTURAS, estructuraDelPlan, kindDeEstructura, semanasDelPlan, semanaGlobal,
  sessionId, calc1RM, today, greeting, isLoadedExercise, isValidCursor,
  resolveCursor, advanceCursor, defaultCursor, cursorAlDia, semanasEntre, findPreviousWeight, historialDePeso,
  adivinaSiLlevaCarga,
  totalProgress, getWeekLoad, formatIntensity, inferRest, getPattern, getMuscles,
  weekdayToday, weekdayLabel, isoWeekKey, weeklySessionId, sessionIdFor,
  sessionForToday, weekOverview, esDescanso, enOrdenDeSemana, diasDeEstaSemana,
  sesionQueRepite, sinDuracion, claveDeDia, dondeVa, semanaDelAtleta,
  semanasEnOrden, semanaDeAtras, moverPlanA, pausarPlan, reanudarPlan, estaEnPausa, semanasPorDelante, expandeMicrociclos,
};
