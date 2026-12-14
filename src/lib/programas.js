import {
  cursorAlDia, reparaCursor, resolveCursor, sessionForToday, sessionIdFor,
  claveDeDia, esDescanso, diasDeEstaSemana, isoWeekKey, selloDelPlan, semanasEnOrden, semanasEntre, sessionId,
} from '@/lib/training-utils';
import { minutosDelNombre, sesionQueRepite, sesionesDelTitulo, sinDuracion, textoDeSesiones } from '@/lib/sesiones';
import { cambiosDeDia, cambiosDelDia, cambiosQueYaNoValen, diaConMes, lineaDelPlan, lunesDePosicion, movimientoDe, posicionEnFecha } from '@/lib/cambiosDeDia';
import { lunesDe, sumaDias } from '@/lib/metricas/forma';
import { esDeSalud } from '@/lib/palabras';
import { LT, oficioCorto } from '@/lib/theme';

/* PROGRAMAS de un atleta: el de su coach principal y el de cada profesional de
   su equipo. Todo puro (sin leer la base ni el reloj por su cuenta): la portada,
   la pestaña «Plan» y las pruebas usan las mismas funciones.

   Un «programa» es lo que arma `PlanContext`: { id, clave, esPrincipal,
   profesional, phases, kind, hasPlan, … }. `clave` es el id del profesional
   (null = el coach principal) y da el sufijo de los registros del atleta:
   `wr:sessions@<clave>` y `wr:cursor@<clave>`. El principal sigue en
   `wr:sessions` y `wr:cursor`, sin migrar nada.

   LO PEGADO (`lib/pegadas.js`) también es un programa de esta lista (`sobre`):
   las sesiones de un profesional repartidas en los días del programa del coach.
   No tiene puntero propio —sigue al del coach (`sigueA`)— y lo que anota el
   atleta se guarda con llaves estables, así que se lee y se escribe a través de
   `registrosDe` y `escribeRegistro` y no directo de la tienda. */

// El coach principal es azul, como siempre; los demás profesionales rotan de color.
const COLORES = [LT.blue, '#00A372', '#7C5CFF', '#E07B00'];
export const colorDePrograma = (indice) => COLORES[indice % COLORES.length];

/** `wr:sessions` → `wr:sessions@<profesional>` para un programa de equipo. */
export const claveDeRegistro = (base, programa) => (programa?.clave ? `${base}@${programa.clave}` : base);

/**
 * Lo que el atleta lleva anotado de un programa, con las llaves por posición
 * que usa toda la app (`f6-w3-d2`). En lo pegado se traduce desde las llaves
 * estables con que se guarda.
 */
export function registrosDe(programa, store) {
  const guardado = store?.[claveDeRegistro('wr:sessions', programa)] ?? {};
  return programa?.vistaDeRegistros ? programa.vistaDeRegistros(guardado) : guardado;
}

/**
 * Escribe lo que anota el atleta de una sesión: `id` es la llave por posición
 * de siempre y `actualiza` el registro nuevo o una función del anterior. En lo
 * pegado se guarda con la llave estable. `setStore` es el de `useAppState`.
 */
export function escribeRegistro(setStore, programa, id, actualiza) {
  const clave = claveDeRegistro('wr:sessions', programa);
  const llave = programa?.llaveEstable ? programa.llaveEstable(id) : id;
  setStore((prev) => {
    const registros = prev?.[clave] ?? {};
    const antes = registros[llave] ?? {};
    const despues = typeof actualiza === 'function' ? actualiza(antes) : actualiza;
    return { ...prev, [clave]: { ...registros, [llave]: despues } };
  });
}

/** La llave donde vive el puntero de un programa: `wr:cursor` o `wr:cursor@<profesional>`. */
export const claveDeCursor = (programa) => claveDeRegistro('wr:cursor', programa);

/**
 * De dónde se cuentan las semanas de un programa: `{ cursor, motivo }` (`motivo` como en `reparaCursor`). Siempre trae `fijadoEn`.
 *
 * Con marcador guardado (o el de la compra), ese; si ya no cabe en el plan: la semana más cercana (mismo plan editado) o el principio (plan nuevo).
 *
 * SIN marcador, empieza en la semana de hoy (12 dic 2026). Si el atleta ya hizo algo de este programa, sigue donde se quedó: la última semana con una
 * sesión hecha o, si la hizo en una semana del calendario ya pasada, la que le sigue. Nunca se salta semanas que no ha visto: son ejercicios de un
 * tratamiento que sube poco a poco.
 */
function puntoDePartida(programa, store, ahora = new Date()) {
  const { phases } = programa;
  const { cursor, motivo } = reparaCursor(phases, store?.[claveDeCursor(programa)], { base: programa.cursorBase });
  if (!cursor || cursor.fijadoEn) return { cursor, motivo };
  if (programa.kind === 'weekly' || (motivo !== 'nuevo' && motivo !== 'plan-nuevo')) return { cursor: cursorAlDia(phases, cursor, ahora), motivo };
  const registros = registrosDe(programa, store);
  const semanas = semanasEnOrden(phases);
  const hechasEn = ({ faseId, semana }) => {
    const suyas = sessionId(faseId, semana, '');
    return Object.entries(registros).filter(([id, r]) => r?.completed && id.startsWith(suyas)).map(([, r]) => r);
  };
  const i = semanas.map((s) => hechasEn(s).length > 0).lastIndexOf(true);
  if (i < 0) return { cursor: cursorAlDia(phases, cursor, ahora), motivo };
  const ultima = Math.max(...hechasEn(semanas[i]).map((r) => Date.parse(r.completedAt) || 0));
  const yaPaso = ultima > 0 && semanasEntre(isoWeekKey(new Date(ultima)), isoWeekKey(ahora)) > 0;
  const { faseId, semana } = semanas[Math.min(i + (yaPaso ? 1 : 0), semanas.length - 1)];
  return { cursor: cursorAlDia(phases, { phaseId: faseId, weekNum: semana, dayIdx: 0 }, ahora), motivo };
}

/** El puntero de un programa, puesto al día con el calendario. NO lo guarda. */
export function cursorDePrograma(programa, store, hoy = new Date()) {
  // Lo pegado va donde va el coach: misma fase y misma semana.
  if (programa?.sigueA) {
    const delCoach = cursorDePrograma(programa.sigueA, store, hoy);
    return delCoach
      // La pausa del coach también pausa lo pegado a su programa.
      ? { phaseId: delCoach.phaseId, weekNum: delCoach.weekNum, dayIdx: 0, fijadoEn: delCoach.fijadoEn, ...(delCoach.pausa ? { pausa: delCoach.pausa } : null) }
      : null;
  }
  return cursorAlDia(programa.phases, puntoDePartida(programa, store).cursor, hoy);
}

/* ---- «CAMBIAR DE DÍA» (14 dic 2026; la cuenta está en `lib/cambiosDeDia.js`) ---- */

/** La llave donde viven los cambios de día de un programa: `wr:dias` o `wr:dias@<clave>`. */
export const claveDeDias = (programa) => claveDeRegistro('wr:dias', programa);

/** Un programa como lo pide `lib/cambiosDeDia.js`. Lo pegado se cuenta con el puntero del coach. */
export const planConSuPuntero = (programa, store) => ({
  phases: programa?.phases ?? [], kind: programa?.kind, cursor: programa?.phases?.length ? puntoDePartida(programa.sigueA ?? programa, store).cursor : null,
});

// Lo guardado con llaves de posición (en lo pegado se traduce desde las estables, como sus registros).
const diasGuardados = (programa, store) => {
  const guardado = store?.[claveDeDias(programa)];
  return guardado && programa?.vistaDeRegistros ? programa.vistaDeRegistros(guardado) : guardado;
};

/** Los cambios de día que valen en un programa: `Map(llave de posición → { id, phase, week, idx, day, de, a })`. */
export function cambiosDePrograma(programa, store) {
  const guardado = diasGuardados(programa, store);
  return guardado ? cambiosDeDia(planConSuPuntero(programa, store), guardado) : new Map();
}

/** A qué días se puede pasar una sesión (`movimientoDe`), o `null` si no se puede. `dia`: el día en que se está viendo; si no es donde va de verdad, tampoco. */
export function movimientoDeSesion(programa, store, id, { hoy = new Date(), dia = null } = {}) {
  if (!programa?.hasPlan || programa.altaEn || programa.esDemo) return null;
  const m = movimientoDe(planConSuPuntero(programa, store), diasGuardados(programa, store), id, { registro: registrosDe(programa, store)[id], hoy: claveDeDia(hoy) });
  return m && (!dia || m.ahora === dia) ? m : null;
}

/** Guarda el cambio de día de una sesión. `cambio`: `{ de, a }`, o `null` para dejarla en el suyo. Devuelve el estado nuevo: es para `setStore`. */
export function conCambioDeDia(estado, programa, id, cambio) {
  const clave = claveDeDias(programa);
  const llave = programa?.llaveEstable ? programa.llaveEstable(id) : id;
  const dias = { ...(estado?.[clave] ?? {}) };
  if (cambio) dias[llave] = cambio; else delete dias[llave];
  return { ...estado, [clave]: dias };
}

/** Los cambios que ya no valen porque el plan se movió, se pausó o cambió: `[{ clave, llaves }]`. La app los quita para que no revivan si el plan regresa a donde estaba. */
export function diasPorQuitar(programas, store) {
  return (programas ?? []).filter((p) => p?.hasPlan && p.conSesiones && !p.esDemo).flatMap((p) => {
    const guardado = diasGuardados(p, store);
    if (!guardado || !Object.keys(guardado).length) return [];
    const llaves = cambiosQueYaNoValen(planConSuPuntero(p, store), guardado, registrosDe(p, store)).map((id) => (p.llaveEstable ? p.llaveEstable(id) : id));
    return llaves.length ? [{ clave: claveDeDias(p), llaves }] : [];
  });
}

/**
 * Los programas que el atleta ya ve pero cuyas semanas todavía no se cuentan desde ninguna fecha: `[{ clave, visto, cursor }]` por guardar (ver
 * `useArranqueDeProgramas`). `visto`: lo que había en esa clave. El del fisio o uno comprado se hacen desde «Entrenar», junto a lo del coach; antes el
 * marcador solo se guardaba al ABRIR ese programa aparte, y a quien nunca lo abría le salía siempre la semana 1.
 * El del coach no va aquí (lo guarda `useMarcadorAlDia`), ni lo que no avanza solo: una rutina que se repite, lo pegado, uno sin sesiones o ya de alta.
 */
export function programasPorArrancar(programas, store, ahora = new Date()) {
  return (programas ?? []).filter((p) => !p.esPrincipal && !p.sobre && !p.sigueA && !p.esDemo && !p.altaEn && p.hasPlan && p.conSesiones && p.kind !== 'weekly')
    .flatMap((p) => {
      const clave = claveDeCursor(p);
      const visto = store?.[clave];
      // Ya se cuenta desde una fecha: la suya o la de la compra.
      if (reparaCursor(p.phases, visto, { base: p.cursorBase }).cursor?.fijadoEn) return [];
      const { cursor, motivo } = puntoDePartida(p, store, ahora);
      return cursor ? [{ clave, visto, cursor: { ...selloDelPlan(p.phases, cursor), ...(motivo ? { motivo } : null) } }] : [];
    });
}

/** Fase y semana de calendario en que va el atleta dentro de un programa. */
function ubicacion(programa, cursor) {
  const fases = programa.phases ?? [];
  if (programa.kind !== 'weekly') {
    // Lo pegado puede tener semanas sin ningún día: no se valida el día, solo se busca la semana.
    if (programa.sigueA && cursor) {
      const phase = fases.find((f) => f.id === cursor.phaseId);
      const week = phase?.weekData?.find((w) => w.num === cursor.weekNum);
      if (phase && week) return { phase, week };
    }
    const r = resolveCursor(fases, cursor);
    if (r) return { phase: r.phase, week: r.week };
  }
  return { phase: fases[0] ?? null, week: fases[0]?.weekData?.[0] ?? null };
}

/** Lo que dura y cuántos ejercicios trae una sesión (si solo dice «repite…», los de la que repite). */
export function datosDeSesion({ day, week, dayIdx }) {
  const lista = (sesionQueRepite(week, dayIdx)?.day ?? day)?.exercises || [];
  return { ejercicios: lista.filter((e) => !e.isNote).length, minutos: minutosDelNombre(day?.name || '') };
}

/**
 * Las sesiones de UN día para la lista de «Hoy»: una por entrada. Cada una dice
 * cuántos ejercicios trae, cuánto dura y si va hecha; `registro` es lo que el atleta lleva anotado de ese día.
 *
 * Así la lista enseña SESIONES y no autores: el doble del coach y la del fisio quedan
 * juntos, cada uno con su etiqueta (Andrés, 2 oct 2026: «el programa es un todo»).
 */
export function partesDelDia({ day, week, dayIdx }, registro) {
  return [{
    nombre: sinDuracion(day?.name || '') || day?.day || '',
    bloque: null,
    ...datosDeSesion({ day, week, dayIdx }),
    hecha: !!registro?.completed,
  }];
}

/**
 * La sesión de HOY de un programa, lista para pintar en una tarjeta:
 * { …sessionForToday, hecha, titulo, ejercicios, minutos }. Si hoy no toca, null.
 */
export function sesionDeHoy(programa, store, hoy = new Date()) {
  if (!programa?.hasPlan) return null;
  const cursor = cursorDePrograma(programa, store, hoy);
  const sesion = sessionForToday(programa.phases, programa.kind, cursor, hoy);
  if (!sesion) return null;
  const registros = registrosDe(programa, store);
  return {
    ...sesion,
    hecha: !!registros[sesion.id]?.completed,
    titulo: textoDeSesiones(sesionesDelTitulo(sesion.day)) || sesion.day.day,
    ...datosDeSesion(sesion),
  };
}

/** «Beto López» → «Beto». */
export const nombreCorto = (nombreCompleto) => String(nombreCompleto ?? '').trim().split(/\s+/)[0] || '';

/** «fisio» si el oficio es de salud, si no «coach»: para etiquetas como «con fisio · Juan». */
export const rolDeProfesion = (profesion) => (esDeSalud(profesion) ? 'fisio' : 'coach');

/** De quién es el programa, en una palabra. */
export const rolDelPrograma = (programa) => rolDeProfesion(programa?.profesional?.profesion);

/**
 * Quién armó un programa: `{ full_name, avatar_url, … }` o `null`. El del coach principal no trae sus datos cuando no hay equipo (la app no pide los nombres): entonces se usa
 * `coach`, el de `usePalabras()`.
 */
export const duenoDelPrograma = (programa, coach = null) => (programa?.profesional?.full_name ? programa.profesional : programa?.esPrincipal ? coach ?? programa.profesional ?? null : programa?.profesional ?? null);

/** El aviso al coach principal: «Laura ahora también va con Juan, fisioterapeuta.» */
export function textoDeAviso({ atleta, profesional, oficio }) {
  const o = oficioCorto(oficio);
  return `${atleta} ahora también va con ${profesional}${o ? `, ${o.toLowerCase()}` : ''}.`;
}

/** «Beto · coach», «Juan · fisio». Sin nombre a mano, solo el rol. */
export function etiquetaDePrograma(programa) {
  const nombre = nombreCorto(programa?.profesional?.full_name);
  return nombre ? `${nombre} · ${rolDelPrograma(programa)}` : rolDelPrograma(programa);
}

const CLAVE_DE_DIA = { Mie: 'Mié', Sab: 'Sáb' };
/**
 * ¿El programa trae al menos una sesión? Uno con sus fases y semanas pero sin ningún día (el
 * profesional borró la única sesión) existe, pero no tiene nada que enseñar.
 */
export const tieneSesiones = (fases) => (Array.isArray(fases) ? fases : []).some((f) => (
  (Array.isArray(f?.weekData) ? f.weekData : []).some((w) => (
    (Array.isArray(w?.days) ? w.days : []).some((d) => !esDescanso(d))
  ))
));

/**
 * Una rutina semanal sin ninguna sesión es un programa «fantasma»: Andrés, 1 oct 2026, el fisio
 * borró su única sesión y «Editar mi programa» y «Ver el programa» seguían ahí, en blanco. Se
 * trata como si no hubiera programa. Solo la rutina: un programa de varias semanas sin días
 * todavía puede tener una estructura que vale la pena (fases, semanas con nombre).
 */
export const esProgramaFantasma = (data) => data?.kind === 'weekly' && !tieneSesiones(data?.phases);

/** El día de la semana como lo escribe la app ('Mié', no 'Mie'), de un texto o de un día del plan. */
export const normalizaDia = (dia) => CLAVE_DE_DIA[dia] ?? dia;
const claveDelDia = (day) => normalizaDia(day?.day);

/**
 * EL PROGRAMA BASE: el que abren «Home» y «Entrenar», con lo de los demás adentro. Es el del coach. Sin coach (13 dic 2026: un atleta con dos
 * planes comprados solo veía uno), el primero que sí tiene algo que hacer; si ninguno tiene, el primero de la lista.
 */
export function programaBase(programas) {
  const lista = programas ?? [];
  return lista.find((p) => p.esPrincipal) ?? lista.find((p) => p.conSesiones && !p.altaEn && !p.sobre) ?? lista.find((p) => p.hasPlan) ?? lista[0] ?? null;
}

/**
 * «Programas aparte» de la hoja «Tu programa»: todos los demás, menos el que está abierto (`abierto`: su id) y lo pegado, que ya sale en los días del
 * coach. Uno sin sesiones solo cuenta si lo compró (vencido o en preparación). Van en el orden de `programas`: coach, equipo y comprados por fecha de compra.
 */
export const programasAparte = (programas, abierto) => (programas ?? []).filter((p) => !p.sobre && p.id !== abierto && (p.conSesiones || p.comprado));

/** Quién es el autor de un programa, como llave de un filtro. El coach sin cuenta a mano es `coach`. */
export const autorDe = (programa) => programa?.profesionalId ?? 'coach';

/**
 * Las personas que tienen algo en el programa del atleta, con su color: lo que
 * alimenta las pastillas «Todo · Andrés · Ana». Quien ya dio de alta no cuenta
 * (su programa queda solo para consultar). Una persona sale UNA vez aunque tenga
 * un programa aparte y sesiones pegadas.
 */
export function autoresDe(programas) {
  const vistos = new Map();
  (programas ?? []).forEach((p) => {
    // Un programa sin ninguna sesión no cuenta: quien lo armó no tiene nada puesto.
    if (!p?.conSesiones || p.altaEn) return;
    const llave = autorDe(p);
    if (vistos.has(llave)) return;
    vistos.set(llave, {
      id: llave,
      nombre: nombreCorto(p.profesional?.full_name) || rolDelPrograma(p),
      etiqueta: etiquetaDePrograma(p),
      color: p.color ?? colorDePrograma(vistos.size),
    });
  });
  return [...vistos.values()];
}

/**
 * TODAS las sesiones de HOY de un programa, una por una (no solo la primera):
 * un fisio puede pegar dos el mismo día. Cada una lista para pintar:
 * { programa, phase, week, dayIdx, day, id, hecha, titulo, ejercicios, minutos, partes },
 * donde `partes` son las sesiones de ese día una por una (ver `partesDelDia`).
 *
 * El día que el atleta eligió hoy con «Cambiar día» gana al calendario, como
 * siempre (lo resuelve `sessionForToday`), y entonces es esa y solo esa.
 */
export function sesionesDeHoy(programa, store, hoy = new Date()) {
  if (!programa?.hasPlan) return [];
  const registros = registrosDe(programa, store);
  const comoEntrada = (s) => ({
    programa, phase: s.phase, week: s.week, dayIdx: s.dayIdx, day: s.day, id: s.id,
    hecha: s.hecha, titulo: s.titulo, ejercicios: s.ejercicios, minutos: s.minutos,
    partes: partesDelDia(s, registros[s.id]),
    ...(s.era ? { era: s.era } : null),
  });
  // Las que el atleta pasó a otro día no salen hoy, y las que pasó a hoy van al final (`era`: el día que les tocaba).
  const { salen, llegan } = cambiosDelDia(cambiosDePrograma(programa, store), claveDeDia(hoy));
  return [
    ...sesionesDelDia(programa, store, hoy, registros, comoEntrada).filter((e) => !salen.has(e.id)),
    ...llegan.map((c) => {
      const sesion = { phase: c.phase, week: c.week, dayIdx: c.idx, day: c.day };
      return comoEntrada({ ...sesion, id: c.id, era: c.de, hecha: !!registros[c.id]?.completed, titulo: textoDeSesiones(sesionesDelTitulo(c.day)) || c.day.day, ...datosDeSesion(sesion) });
    }),
  ];
}

// Las sesiones que toca hoy según el calendario.
function sesionesDelDia(programa, store, hoy, registros, comoEntrada) {
  const unica = sesionDeHoy(programa, store, hoy);
  if (!unica) return [];
  if (unica.elegido || (unica.sesionesHoy ?? 1) <= 1) return [comoEntrada(unica)];
  const { phase, week } = ubicacion(programa, cursorDePrograma(programa, store, hoy));
  const clave = claveDelDia(unica.day);
  return (week?.days ?? [])
    .map((day, idx) => ({ day, idx }))
    .filter(({ day }) => claveDelDia(day) === clave && !esDescanso(day))
    .map(({ day, idx }) => {
      const id = sessionIdFor(programa.kind, phase.id, week.num, idx, hoy);
      const sesion = { phase, week, dayIdx: idx, day };
      return comoEntrada({
        ...sesion, id,
        hecha: !!registros[id]?.completed,
        titulo: textoDeSesiones(sesionesDelTitulo(day)) || day.day,
        ...datosDeSesion(sesion),
      });
    });
}

/** Lo de hoy de TODOS los programas, el del coach principal primero. */
export function entradasDeHoy(programas, store, hoy = new Date()) {
  return (programas ?? [])
    // Quien ya te dio de alta no te manda sesiones: su programa queda solo para consultar.
    .filter((p) => p?.hasPlan && !p.altaEn)
    .flatMap((p) => sesionesDeHoy(p, store, hoy));
}

/**
 * La semana de calendario (lunes a domingo) con lo de TODOS juntos: el programa
 * del coach, lo que otros le pegaron y los programas aparte. Devuelve los 7 días
 * y en cada uno sus `fuentes`, una por sesión:
 *   { programa, phase, week, idx, day, id, hecha, descanso }
 * en el orden de los programas (el del coach principal primero).
 *
 * Cada programa se ubica por su propio puntero, salvo con `vista` —{ faseId,
 * semana }—: entonces se enseña ESA semana de la línea del coach, o del programa base si no hay coach (y lo pegado a
 * ella, que tiene las mismas semanas). Los programas aparte van en su propia
 * línea de tiempo y solo salen cuando se mira la semana en que va el atleta, o con
 * `conAparte` (la tira de «Entrenar», 12 dic 2026): ahí `hoy` es un día de la semana que
 * se mira y cada uno sale en la suya de esas fechas.
 *
 * Un descanso solo se cuenta si no hay otra sesión ese día: «Descanso» al lado
 * de la sesión del fisio sería una contradicción.
 *
 * LO QUE EL ATLETA CAMBIÓ DE DÍA (14 dic 2026, `lib/cambiosDeDia.js`) sale en su día nuevo, al final, con `era` (el que le tocaba), aunque venga de otra semana. El día de donde
 * se fue lo dice en `seFueron` ([{ programa, id, day, a }]). Cada día trae también su `fecha` (`AAAA-MM-DD`).
 *
 * `calendario` («Tu calendario»): cada programa sale solo en las semanas que de verdad tiene, antes y después de hoy: sin repetir la última cuando ya se acabó. La semana que la
 * ventana de uno comprado aún no abre no trae sesiones: el resultado lleva `cerrados` ([{ programa, abre }], ver `abreEl`).
 */
export function semanaUnificada(programas, store, { vista = null, hoy = new Date(), conAparte = false, calendario = false } = {}) {
  const lunes = lunesDe(claveDeDia(hoy));
  const dias = diasDeEstaSemana(hoy).map((d, i) => ({ ...d, fecha: sumaDias(lunes, i), fuentes: [], seFueron: [] }));
  dias.cerrados = [];
  const principal = programaBase(programas);
  const cursorCoach = principal ? cursorDePrograma(principal, store, hoy) : null;
  const esSemanaActual = !vista
    || (!!cursorCoach && cursorCoach.phaseId === vista.faseId && cursorCoach.weekNum === vista.semana)
    || principal?.kind === 'weekly';
  (programas ?? []).forEach((programa) => {
    if (!programa?.hasPlan || programa.altaEn) return;
    const delCoach = programa === principal || !!programa.sigueA;
    const cambios = cambiosDePrograma(programa, store);
    let phase = null;
    let week = null;
    if (calendario) {
      const s = semanaDelProgramaEn(programa, store, lunes);
      if (s?.week.bloqueada) { if (!programa.sobre) dias.cerrados.push({ programa, abre: abreEl(programa, store, s.pos) }); } else if (s) ({ phase, week } = s);
    } else if (vista && delCoach) {
      phase = (programa.phases ?? []).find((f) => f.id === vista.faseId) ?? null;
      week = phase?.weekData?.find((w) => w.num === vista.semana) ?? null;
    }
    if (!calendario && !week && (!vista || esSemanaActual || (conAparte && !delCoach))) {
      ({ phase, week } = ubicacion(programa, cursorDePrograma(programa, store, hoy)));
    }
    const registros = registrosDe(programa, store);
    cambios.forEach((c) => {
      const d = dias.find((x) => x.fecha === c.a);
      if (d) d.llegan = [...(d.llegan ?? []), { programa, phase: c.phase, week: c.week, idx: c.idx, day: c.day, id: c.id, hecha: !!registros[c.id]?.completed, descanso: false, era: c.de }];
    });
    if (!week) return;
    (week.days ?? []).forEach((day, idx) => {
      const d = dias.find((x) => x.clave === claveDelDia(day));
      if (!d) return;
      const id = sessionIdFor(programa.kind, phase.id, week.num, idx, hoy);
      const cambio = cambios.get(id);
      if (cambio && cambio.de === d.fecha) { d.seFueron.push({ programa, id, day, a: cambio.a }); return; }
      d.fuentes.push({
        programa, phase, week, idx, day, id,
        hecha: !!registros[id]?.completed,
        descanso: esDescanso(day),
      });
    });
  });
  dias.forEach((d) => {
    if (d.llegan) { d.fuentes = [...d.fuentes, ...d.llegan]; delete d.llegan; }
    if (d.fuentes.some((f) => !f.descanso)) d.fuentes = d.fuentes.filter((f) => !f.descanso);
  });
  return dias;
}

/** Qué semana de un programa cae en la semana de `dia` (`AAAA-MM-DD`): `{ phase, week, pos, total }`, o `null` si ahí todavía no empezaba, ya se acabó o está en pausa y aún no llega. */
export function semanaDelProgramaEn(programa, store, dia) {
  const linea = programa?.hasPlan ? lineaDelPlan(planConSuPuntero(programa, store)) : null;
  if (!linea) return null;
  const pos = posicionEnFecha(linea, dia);
  const s = linea.semanas[pos];
  // En pausa el plan no avanza: lo que sigue no tiene fecha.
  return s && !(linea.pausa && pos > linea.pos) ? { ...s, pos, total: linea.semanas.length } : null;
}

/** Desde qué lunes y hasta cuál tienen semanas estos programas: `{ desde, hasta }`. Una rutina que se repite o uno en pausa cuentan la de hoy. */
export function limitesDelCalendario(programas, store, hoy = new Date()) {
  const actual = lunesDe(claveDeDia(hoy));
  return (programas ?? []).filter((p) => p?.hasPlan && !p.altaEn && !p.sobre).reduce(({ desde, hasta }, p) => {
    const linea = lineaDelPlan(planConSuPuntero(p, store));
    if (!linea || linea.semanal) return { desde, hasta };
    const primero = lunesDePosicion(linea, 0);
    const ultimo = lunesDePosicion(linea, linea.pausa ? linea.pos : linea.semanas.length - 1);
    return { desde: primero < desde ? primero : desde, hasta: ultimo > hasta ? ultimo : hasta };
  }, { desde: actual, hasta: actual });
}

/**
 * Qué día se abre una semana que la ventana del plan comprado tiene cerrada (`AAAA-MM-DD`, un lunes). El servidor abre hasta `ventanaSemanas` después de la semana en que va la compra,
 * contada desde que empezó (`lib/ventana.js`): la semana `pos` se abre cuando faltan esas para llegar a ella.
 */
export function abreEl(programa, store, pos) {
  const ventana = Math.max(1, Number(programa?.compra?.ventanaSemanas) || 4);
  if (programa?.compra?.inicio) return sumaDias(lunesDe(String(programa.compra.inicio).slice(0, 10)), 7 * (pos - ventana));
  const linea = lineaDelPlan(planConSuPuntero(programa, store));
  return linea && !linea.semanal ? lunesDePosicion(linea, pos - ventana) : null;
}

/** Lo que se dice en un día que se quedó vacío: ["“Técnica de carrera” pasó al martes 15 dic"]. `seFueron`: lo de `semanaUnificada`. */
export const lineasDeLoQueSeFue = (seFueron) => (seFueron ?? []).map((x) => `“${sinDuracion(x.day?.name || '') || 'Tu entreno'}” pasó al ${diaConMes(x.a)}`);

/**
 * El resumen de la semana para la tarjeta «Tu semana» de «Hoy», con lo de todos
 * (y, con `filtro`, solo lo de una persona). Misma forma que `weekOverview`:
 * { days, next, trainingDays }, para que la tarjeta no se entere de la diferencia.
 */
export function resumenDeLaSemana(dias, filtro = null) {
  const days = (dias ?? []).map((d) => {
    const fuentes = d.fuentes.filter((f) => !filtro || autorDe(f.programa) === filtro);
    const reales = fuentes.filter((f) => !f.descanso);
    return {
      key: d.clave,
      isToday: d.esHoy,
      hasSession: reales.length > 0,
      descanso: fuentes.length > 0 && reales.length === 0,
      sesiones: reales.length,
      name: reales.map((f) => textoDeSesiones(sesionesDelTitulo(f.day))).filter(Boolean).join(' + ') || null,
      dayIdx: reales[0]?.idx ?? null,
      // Lo que el atleta pasó de este día a otro (para decirlo si se quedó vacío).
      seFueron: (d.seFueron ?? []).filter((x) => !filtro || autorDe(x.programa) === filtro),
    };
  });
  const hoy = days.findIndex((d) => d.isToday);
  const conPosicion = days.map((d, pos) => ({ ...d, pos }));
  const next = conPosicion.filter((d) => d.hasSession && d.pos > hoy)[0]
    ?? conPosicion.filter((d) => d.hasSession)[0]
    ?? null;
  return { days, next, trainingDays: days.filter((d) => d.hasSession).length };
}
