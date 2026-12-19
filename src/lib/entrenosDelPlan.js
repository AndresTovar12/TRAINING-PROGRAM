/* LOS WORKOUTS DEL PLAN EN «TUS ENTRENOS» (fase 6 de los stickers, 29 oct 2026; prototipo de caminos https://claude.ai/artifact/BFogHsa2GUJGS1Fr332YgD).

   Un solo historial con todo: los entrenos de `actividades` (libres, del reloj, importados) y las sesiones guiadas del plan que se terminaron. Nada nuevo se guarda:
   un workout del plan sigue viviendo en `wr:sessions` (o `wr:sessions@<clave>` si es de otro programa) y aquí solo se lee.

   · Una sesión que el reloj también trajo como actividad (`uneConActividades`) sale UNA vez: manda la actividad, con el nombre y el tipo de la sesión.
   · Cada sesión se ubica en su plan por su llave (`f1-w2-d3`, o `wk-2026-W44-d1` en una rutina semanal; `#2` al final = una vez anterior que se hizo):
     de ahí salen el día (sus ejercicios, su tipo) y a dónde lleva «Ver en mi plan». Si su plan ya no está (se cambió el plan), sale igual, sin día.

   Este archivo no importa nada de la app (ni `@/`): lo cargan tal cual las pruebas de Node (`scripts/prueba-entrenos-del-plan.mjs`). */
import { sesionesGuiadas, tramoDeLaSesion, uneConActividades } from './metricas/porSerie.js';
import { lugarDeSesion, sesionQueRepite } from './training-utils.js';

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Dónde vive una sesión por su llave. Vive en `training-utils` porque el conector también la usa; aquí se reexporta para quien ya la pide de este archivo.
export { lugarDeSesion };

/** El programa de un almacén (`wr:sessions` = el que no tiene clave; `wr:sessions@x` = el de clave `x`), o `null`. */
export function programaDelAlmacen(programas, almacen) {
  const clave = String(almacen ?? '').startsWith('wr:sessions@') ? almacen.slice('wr:sessions@'.length) : null;
  return (programas ?? []).find((p) => (p?.clave ?? null) === clave) ?? null;
}

/**
 * El día del plan de una sesión: `{ fase, semana, dayIdx, dia }` o `null`. `dia` lleva los ejercicios que se hicieron: los del día que repite si dice
 * «repite el martes» (como en la pantalla del día). `programa`: el de `PlanContext` (sus fases ya vienen con los microciclos expandidos).
 */
export function diaDeLaSesion(programa, id) {
  const lugar = lugarDeSesion(id);
  const fases = programa?.phases ?? [];
  if (!lugar || !fases.length) return null;
  const fase = lugar.semanal ? fases[0] : fases.find((f) => f.id === lugar.phaseId);
  const semana = lugar.semanal ? fase?.weekData?.[0] : fase?.weekData?.find((w) => w.num === lugar.weekNum);
  const dia = semana?.days?.[lugar.dayIdx];
  if (!dia) return null;
  const repite = sesionQueRepite(semana, lugar.dayIdx);
  return { fase, semana, dayIdx: lugar.dayIdx, dia: repite ? { ...dia, exercises: repite.day.exercises } : dia };
}

/** ¿Se terminó? Las que solo se abrieron o se dejaron a medias no van a «Tus entrenos». */
const terminada = (registro) => esObjeto(registro) && !!registro.completedAt;

/**
 * Las sesiones que se marcaron como hechas A MANO (fase 7, 29 oct 2026): `completedAt` sin nada del entreno guiado. También son un entreno de «Tus entrenos»,
 * con la hora en que se marcaron y sin tiempo (`manual: true`, `inicio` = `fin`). Las veces anteriores (`anteriores`) igual.
 */
function marcadasAMano(estado) {
  const salida = [];
  Object.entries(esObjeto(estado) ? estado : {}).forEach(([almacen, sesiones]) => {
    if (!/^wr:sessions(@|$)/.test(almacen) || !esObjeto(sesiones)) return;
    Object.entries(sesiones).forEach(([id, registro]) => {
      [[id, registro], ...(Array.isArray(registro?.anteriores) ? registro.anteriores.map((r, i) => [`${id}#${i + 1}`, r]) : [])].forEach(([llave, r]) => {
        if (!terminada(r) || tramoDeLaSesion(r)) return;
        const ms = Date.parse(r.completedAt);
        if (Number.isFinite(ms)) salida.push({ id: llave, almacen, nombre: null, registro: r, inicio: ms, fin: ms, manual: true });
      });
    });
  });
  return salida;
}

/**
 * Las sesiones guiadas TERMINADAS del atleta (`estado`: `user_app_state.data`), cada una con su programa y su día:
 * `[{ s, programa, lugar }]` (`s`: la de `sesionesGuiadas`; `lugar`: lo de `diaDeLaSesion`, o `null`).
 */
export function sesionesDelPlan(estado, programas = []) {
  return [...sesionesGuiadas(estado).filter((s) => terminada(s.registro)), ...marcadasAMano(estado)]
    .map((s) => {
      const programa = programaDelAlmacen(programas, s.almacen);
      return { s, programa, lugar: programa ? diaDeLaSesion(programa, s.id) : null };
    });
}

const inicioDe = (a) => Date.parse(a?.inicio);

/* BORRAR UN WORKOUT DEL PLAN DESDE «TUS ENTRENOS» (24 nov 2026; Andrés eligió «Todo»: lo del reloj y lo registrado en el plan). */

/** El aviso que manda quien borra un entreno (`detail.actividadId`, si había uno del reloj o libre): las listas abiertas se actualizan. */
export const AVISO_ENTRENO_BORRADO = 'tl:entreno-borrado';

/**
 * El almacén (`wr:sessions…`) sin una sesión hecha. `id` sin `#` es la vez más reciente: si el día se había hecho antes (`anteriores`), la vez anterior
 * vuelve a ser la del día; si no, el día queda sin hacer. Con `#n` se quita solo esa vez anterior. Puro (`scripts/prueba-entrenos-del-plan.mjs`).
 */
export function sinLaSesion(sesiones, id) {
  const [base, vez] = String(id ?? '').split('#');
  const actual = sesiones?.[base];
  if (!esObjeto(actual)) return sesiones;
  const anteriores = Array.isArray(actual.anteriores) ? actual.anteriores : [];
  if (vez) {
    const i = Number(vez) - 1;
    if (!anteriores[i]) return sesiones;
    return { ...sesiones, [base]: { ...actual, anteriores: anteriores.filter((_, j) => j !== i) } };
  }
  if (!anteriores.length) {
    const resto = { ...sesiones };
    delete resto[base];
    return resto;
  }
  /* LA VEZ ANTERIOR VUELVE ENTERA (19 dic 2026). La huella (`archivaLoHecho`) solo guarda el resultado de esa vez: no trae `completed` ni las notas. Antes se
     ponía la huella tal cual y el día quedaba sin `completed`: toda la app lo daba por no hecho («Hacerla otra vez» + «Borrar entreno» borraba las dos veces).
     Ahora se quita solo el resultado de la vez que se borra (lo mismo que limpia `sesionEnBlanco`, más `delReloj`); lo demás (notas, etc.) se queda.
     Hecha solo si la huella trae cuándo se terminó: la que se archivó desde un entreno a medias no vuelve como hecha. */
  const { exercises: _e, formatos: _f, ruta: _r, entreno: _en, delReloj: _d, completed: _c, completedAt: _ca, anteriores: _a, ...resto } = actual;
  void _e; void _f; void _r; void _en; void _d; void _c; void _ca; void _a;
  const huella = esObjeto(anteriores[anteriores.length - 1]) ? anteriores[anteriores.length - 1] : {};
  return { ...sesiones, [base]: { ...resto, ...huella, completed: !!huella.completedAt, completedAt: huella.completedAt ?? null, anteriores: anteriores.slice(0, -1) } };
}

/** ¿Es un almacén de sesiones del plan (`wr:sessions` o `wr:sessions@<clave>`)? */
const esAlmacenDeSesiones = (k) => k === 'wr:sessions' || k.startsWith('wr:sessions@');

/**
 * REPARA A QUIEN YA LE PASÓ (19 dic 2026): una sesión con `completedAt` y sin `completed` es la que dejó el `sinLaSesion` de antes (ningún otro camino la
 * deja así: terminar pone los dos; «Hacerla otra vez», «Marcar como no hecha», «Empezar de nuevo», el reloj y el conector ponen los dos o los quitan juntos).
 * Vuelve a `completed: true`. La nota que se perdió no se puede recuperar. Devuelve el MISMO objeto si no hay nada que reparar. Puro.
 */
export function reparaSesionesHechas(estado) {
  if (!esObjeto(estado)) return estado;
  let nuevo = estado;
  for (const [k, almacen] of Object.entries(estado)) {
    if (!esAlmacenDeSesiones(k) || !esObjeto(almacen)) continue;
    let arreglado = almacen;
    for (const [id, r] of Object.entries(almacen)) {
      if (esObjeto(r) && r.completedAt && r.completed == null) {
        if (arreglado === almacen) arreglado = { ...almacen };
        arreglado[id] = { ...r, completed: true };
      }
    }
    if (arreglado !== almacen) {
      if (nuevo === estado) nuevo = { ...estado };
      nuevo[k] = arreglado;
    }
  }
  return nuevo;
}

/**
 * TODO JUNTO, lo más nuevo primero. `actividades`: filas de `actividades` (de la más nueva a la más vieja). `delPlan`: lo de `sesionesDelPlan`.
 * `hasta`: si quedan actividades más viejas sin leer (se cargan por páginas), las sesiones más viejas que la última actividad leída todavía no van
 * (si no, se colarían antes de tiempo y luego, al llegar su página, cambiaría el orden).
 * Cada uno: `{ clave, ms, actividad?, plan? }` (`plan` = `{ s, programa, lugar }`; con los dos, es un workout del plan que el reloj también trajo).
 */
export function mezclaEntrenos(actividades = [], delPlan = [], { hasta = null } = {}) {
  const lista = actividades ?? [];
  const { porActividad } = uneConActividades(delPlan.map((x) => x.s), lista);
  const deSesion = new Map(delPlan.map((x) => [x.s, x]));
  const usadas = new Set(porActividad.values());
  const salida = lista.map((a) => {
    const s = porActividad.get(a.id);
    return { clave: `a:${a.id}`, ms: inicioDe(a), actividad: a, ...(s ? { plan: deSesion.get(s) } : null) };
  });
  delPlan.forEach((x) => {
    if (usadas.has(x.s)) return;
    if (hasta !== null && x.s.inicio < hasta) return;
    salida.push({ clave: `s:${x.s.almacen}:${x.s.id}`, ms: x.s.inicio, plan: x });
  });
  return salida.sort((a, b) => (b.ms || 0) - (a.ms || 0));
}

/** Cuántas series y lapsos hizo una sesión, de lo que contó el entreno guiado (`resumen` de `filasPorSerie`). */
export const seriesHechas = (resumen) => (resumen?.series ?? 0) + (resumen?.lapsos ?? 0);

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** «Octubre 2026» de una hora (milisegundos), en la hora de este teléfono. */
export const nombreDelMes = (ms) => { const d = new Date(ms); return `${MESES[d.getMonth()]} ${d.getFullYear()}`; };

/** La lista agrupada por mes, en el mismo orden: `[{ mes: 'Octubre 2026', entrenos: [...] }]`. */
export function porMes(entrenos = []) {
  const grupos = [];
  entrenos.forEach((e) => {
    const mes = Number.isFinite(e.ms) ? nombreDelMes(e.ms) : 'Sin fecha';
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.mes === mes) ultimo.entrenos.push(e); else grupos.push({ mes, entrenos: [e] });
  });
  return grupos;
}
