// deno-lint-ignore-file no-explicit-any
/**
 * LOS ENTRENOS, COMO LOS LEE LA IA (27 dic 2026). Lo que hizo una persona, de su plan o por su cuenta, dicho igual para su coach (`ver_*_de_atleta`) y para ella (`ver_mi_*`).
 *
 * Aquí no se calcula nada: los números salen de las MISMAS funciones que usan las pantallas de Entrenos y métricas (se copian a `app/` con `compartir-con-mcp`):
 *   un entreno      `metricas/entrenoCompleto.js`
 *   una semana      `semanasDelPlan.js`
 *   un periodo      `metricas/resumenDeSemanas.js` y `metricas/derivados.js`
 *   el progreso     `metricas/fuerza.js`
 *   Salud           `metricas/saludDelReloj.js`
 * Regla de CLAUDE.md: todo dato nuevo de un entreno sale también por el conector. Lo vigila `scripts/prueba-conector-entrenos.mjs`.
 *
 * Quien llama ya revisó el acceso con IA (`accesoIA.ts`).
 */
import type { Quien } from './sesion.ts'
import { ZONA } from './config.ts'
import { fechaDelAtleta, sinAcentos } from './util.ts'
import { fasesDe, tipoDePlan, type Programa } from './plan.ts'
import { cursorDe, diasDe, registrosDe, sufijoDe } from './atleta.ts'
import { estructuraDelPlan, expandeMicrociclos } from './app/training-utils.js'
import { cambiosDeDia, diaConMes, diaYNumero } from './app/cambiosDeDia.js'
import { lunesDe, sumaDias } from './app/metricas/forma.js'
import { derivaDelAtleta, facilMedioDuro, rampaTexto } from './app/metricas/derivados.js'
import { nombreDelDeporte } from './app/metricas/deportes.js'
import { distanciaTexto, duracionTexto, horaTexto, rangoDeSemana, variacionTexto } from './app/metricas/formato.js'
import { analisisDeFuerza, estadoDelProgreso, MEDIDAS_DE_PROGRESO, PERIODOS_DE_PROGRESO, pesoDelProgreso, pesoDelRecord, progresoPorEjercicio } from './app/metricas/fuerza.js'
import { comoEntreno, sesionesGuiadas, tramoDeLaSesion, uneConActividades } from './app/metricas/porSerie.js'
import { entrenoCompleto, sinVacios } from './app/metricas/entrenoCompleto.js'
import { rangosDeZonas } from './app/metricas/calculos.js'
import { umbralesDeLaPersona } from './app/metricas/umbrales.js'
import { kilosEnteros, PERIODOS_DE_SEMANAS, semanaContraLaPasada, semanasDelPeriodo, sumasDe } from './app/metricas/resumenDeSemanas.js'
import { contraLoNormal, loNormalDe, PERIODOS_DE_SALUD, saludDelPeriodo } from './app/metricas/saludDelReloj.js'
import { diaDeLaSesion } from './app/entrenosDelPlan.js'
import { almacenDelPrograma, calendarioDelPrograma, cuentaDeLaSemana, entrenosPorDia, NOMBRE_DEL_ESTADO } from './app/semanasDelPlan.js'

const COLUMNAS = 'id,atleta_id,origen,formato,dispositivo,deporte,titulo,inicio,fin,desfase_min,duracion_s,movimiento_s,distancia_m,desnivel_pos_m,fc_media,fc_max,fc_min,kcal_activas,kcal_totales,zonas_s,umbrales,carga,carga_metodo'
const PAGINA = 1000
/** Los mismos días que pide la pantalla: 15 meses de entrenos y 12 de lo que mide el reloj a diario. */
const DIAS_DE_ENTRENOS = 456
const DIAS_DE_RELOJ = 365
const MARGEN = 14

/** Cuántos minutos contra Greenwich lleva la hora de los atletas (`ZONA`). El servidor corre en Greenwich: sin esto, un entreno de las 8 de la noche saldría al día siguiente. */
export function desfaseDeLaZona(ms = Date.now()) {
  const t = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, timeZoneName: 'longOffset' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? ''
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(t)
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0
}

/** Los entrenos de un atleta, del más nuevo al más viejo, pidiéndolos por páginas (la base devuelve hasta 1000 por vez). */
export async function entrenosDe(quien: Quien, atletaId: string, o: { desdeDia?: string | null; hastaDia?: string | null; tope?: number } = {}) {
  const filas: any[] = []
  const tope = o.tope ?? 5000
  for (let desde = 0; desde < tope; desde += PAGINA) {
    let q = quien.db.from('actividades').select(COLUMNAS).eq('atleta_id', atletaId).order('inicio', { ascending: false }).range(desde, desde + PAGINA - 1)
    if (o.desdeDia) q = q.gte('inicio', `${o.desdeDia}T00:00:00Z`)
    if (o.hastaDia) q = q.lte('inicio', `${o.hastaDia}T23:59:59Z`)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    filas.push(...(data ?? []))
    if ((data ?? []).length < PAGINA) break
  }
  return filas.sort((a, b) => (a.inicio < b.inicio ? 1 : -1))
}

/* ---- Lo guardado, como lo tiene la app ---- */

/** Un programa con la forma que usan las pantallas. */
const comoEnLaApp = (pr: Programa) => ({
  clave: sufijoDe(pr) ?? null, phases: expandeMicrociclos(fasesDe(pr.plan)) as any[], kind: tipoDePlan(pr.plan), estructura: estructuraDelPlan((pr.sigueA ?? pr).plan.data),
  creado: pr.compra || pr.sigueA ? null : (pr.plan as any).created_at ?? null, vistaDeRegistros: pr.adaptador?.vista,
})

/** El estado del atleta con lo pegado a su programa en llaves de posición, y el punto de entrada de un plan comprado que aún no empieza. */
function comoLoVeLaApp(estado: Record<string, any>, programas: Programa[]) {
  const visto = { ...estado }
  for (const pr of programas) {
    if (pr.adaptador) visto[almacenDelPrograma(sufijoDe(pr))] = registrosDe(estado, pr)
    if (pr.cursorBase && !pr.sigueA) visto[`wr:cursor@${sufijoDe(pr)}`] = cursorDe(estado, pr)
  }
  return visto
}

/** El calendario de un programa: qué semana del plan fue cada semana y cómo le fue a cada sesión. */
export const calendarioDe = (pr: Programa, estado: Record<string, any>) =>
  calendarioDelPrograma(comoEnLaApp(pr), comoLoVeLaApp(estado, [pr]), { hoy: fechaDelAtleta().texto, desfaseMin: desfaseDeLaZona() })

/** Las sesiones que un programa tenía un día que ya pasó, según ese calendario. `null` si no se sabe qué semana del plan era. */
export function sesionesDeUnDiaPasado(pr: Programa, estado: Record<string, any>, dia: string) {
  const semana = calendarioDe(pr, estado)?.semana(lunesDe(dia))
  if (!semana || !['plan', 'pausa'].includes(semana.estado)) return null
  const programa = comoEnLaApp(pr)
  const cursor = { phases: programa.phases, kind: programa.kind, cursor: cursorDe(estado, pr) }
  const seFueron = [...(cambiosDeDia(cursor, diasDe(estado, pr)) as Map<string, any>).values()].filter((c) => c.de === dia).map((c) => ({ nombre: c.day?.name ?? 'Sesión', a: c.a }))
  const sesiones = semana.dias.find((d: any) => d.dia === dia).sesiones.flatMap((s: any) => {
    const lugar = diaDeLaSesion(programa, s.id)
    return lugar ? [{ fase: lugar.fase, semana: lugar.semana, i: lugar.dayIdx, id: s.id, ...(s.era ? { era: s.era } : {}) }] : []
  })
  const otra = semana.dias.flatMap((d: any) => d.sesiones).map((s: any) => diaDeLaSesion(programa, s.id)).find(Boolean)
  return { sesiones, seFueron, fase: sesiones[0]?.fase ?? otra?.fase, semana: sesiones[0]?.semana ?? otra?.semana }
}

export interface Hechos {
  hoy: string
  desfaseMin: number
  /** Lo guardado del atleta, tal cual. */
  estado: Record<string, any>
  programas: Programa[]
  actividades: any[]
  guiadas: any[]
  /** Las sesiones del plan sin entreno del reloj a la vez. */
  sueltas: any[]
  /** La sesión del plan que se hizo a la vez que un entreno del reloj (por el id del entreno). */
  sesionDe: Map<string, any>
}

/** Lo que hizo entre dos días: los entrenos del reloj y las sesiones de sus planes, ya unidos. */
export async function hechosDe(quien: Quien, atletaId: string, programas: Programa[], estado: Record<string, any>, o: { desdeDia?: string; hastaDia?: string } = {}): Promise<Hechos> {
  const hoy = fechaDelAtleta().texto
  // Con margen: una sesión del plan se pudo hacer (y medir con el reloj) unos días antes o después del suyo.
  const actividades = await entrenosDe(quien, atletaId, { desdeDia: o.desdeDia ? sumaDias(o.desdeDia, -MARGEN) : sumaDias(hoy, -DIAS_DE_ENTRENOS), hastaDia: o.hastaDia ? sumaDias(o.hastaDia, MARGEN) : null })
  const guiadas = sesionesGuiadas(comoLoVeLaApp(estado, programas))
  const { porActividad, sueltas } = uneConActividades(guiadas, actividades)
  return { hoy, desfaseMin: desfaseDeLaZona(), estado, programas, actividades, guiadas, sueltas, sesionDe: porActividad as Map<string, any> }
}

const porDia = (h: Hechos) => entrenosPorDia({
  actividades: h.actividades, sesionDe: h.sesionDe, sueltas: h.sueltas, almacen: '', comoEntreno, desfaseMin: h.desfaseMin,
} as any) as Map<string, { a: any; sesion: any; ms: number }[]>

const programaDe = (h: Hechos, sesion: any) => h.programas.find((pr) => almacenDelPrograma(sufijoDe(pr)) === sesion?.almacen) ?? null
/** De quién es un entreno: del programa de alguien, de un plan comprado, o por su cuenta. */
const deQuien = (h: Hechos, sesion: any) => {
  if (!sesion) return 'por su cuenta'
  const pr = programaDe(h, sesion)
  return pr ? pr.de : /@compra:/.test(sesion.almacen) ? 'un plan comprado' : 'otro programa'
}

/* ---- Un entreno, completo ---- */

/** Las filas completas y las gráficas de unos entrenos del reloj, en dos consultas. */
async function filasCompletas(quien: Quien, ids: string[]) {
  if (!ids.length) return { filas: new Map<string, any>(), series: new Map<string, any>() }
  const [f, s] = await Promise.all([
    quien.db.from('actividades').select('*').in('id', ids),
    quien.db.from('actividad_series').select('actividad_id,series').in('actividad_id', ids),
  ])
  if (f.error) throw new Error(f.error.message)
  return { filas: new Map((f.data ?? []).map((x: any) => [x.id, x])), series: new Map((s.data ?? []).map((x: any) => [x.actividad_id, x.series])) }
}

/** ¿Hay algo guardado de esa sesión? Una que solo se abrió no es un entreno. */
const tieneAlgo = (r: any) => !!r && (!!r.completed || !!tramoDeLaSesion(r) || Object.keys(r.exercises ?? {}).length > 0 || Object.keys(r.formatos ?? {}).length > 0 || !!r.notes || (r.anteriores ?? []).length > 0)

/** Varios entrenos completos. Cada pedido: una sesión del plan (`registro`, `dia`) y/o el id de un entreno del reloj. */
async function abre(quien: Quien, h: Pick<Hechos, 'desfaseMin'>, pedidos: { registro?: any; dia?: any; actividadId?: string | null }[]) {
  const { filas, series } = await filasCompletas(quien, pedidos.map((p) => p.actividadId).filter(Boolean) as string[])
  return pedidos.map((p) => entrenoCompleto({
    registro: p.registro ?? null, dia: p.dia ?? null, actividad: (p.actividadId && filas.get(p.actividadId)) || null, series: (p.actividadId && series.get(p.actividadId)) || null,
    unidadPeso: quien.unidad, desfaseMin: h.desfaseMin,
  } as any))
}

/**
 * Lo que hizo un día: `deSesion(pr, id)` da el entreno completo de una sesión del plan (o nada, si no hay nada guardado), y `otros`, los demás entrenos de ese día
 * (por su cuenta, de otro programa, o de una sesión que tocaba otro día).
 */
export async function entrenosDelDia(quien: Quien, h: Hechos, dia: string, delDia: { pr: Programa; id: string; diaDelPlan: any }[]) {
  const llave = (almacen: string, id: string) => `${almacen}|${id}`
  const actividadDe = new Map([...h.sesionDe.entries()].map(([id, s]) => [llave(s.almacen, s.id), id]))
  const suyas = delDia.map((x) => ({ ...x, llave: llave(almacenDelPrograma(sufijoDe(x.pr)), x.id), registro: registrosDe(h.estado, x.pr)[x.id] })).filter((x) => tieneAlgo(x.registro))
  const enSuDia = new Set(suyas.map((x) => x.llave))
  const otros = (porDia(h).get(dia) ?? []).filter((e) => !(e.sesion && enSuDia.has(llave(e.sesion.almacen, e.sesion.id))))
  const abiertos = await abre(quien, h, [
    ...suyas.map((x) => ({ registro: x.registro, dia: x.diaDelPlan, actividadId: actividadDe.get(x.llave) ?? null })),
    ...otros.map((e) => ({ registro: e.sesion?.registro, dia: e.sesion && programaDe(h, e.sesion) ? diaDeLaSesion(comoEnLaApp(programaDe(h, e.sesion)!), e.sesion.id)?.dia : null, actividadId: e.a.origen === 'app' ? null : e.a.id })),
  ])
  const deSesiones = new Map(suyas.map((x, i) => [x.llave, abiertos[i]]))
  return {
    deSesion: (pr: Programa, id: string) => deSesiones.get(llave(almacenDelPrograma(sufijoDe(pr)), id)) ?? null,
    otros: otros.map((e, i) => ({ de: deQuien(h, e.sesion), ...(e.sesion ? {} : { deporte: nombreDelDeporte(e.a.deporte) }), ...abiertos[suyas.length + i] })),
  }
}

/** Un entreno del reloj (o importado, o libre) por su id, con la sesión del plan que se hizo a la vez, si hubo. */
export async function entrenoPorId(quien: Quien, actividad: any, programas: Programa[], estado: Record<string, any>) {
  const dia = String(actividad.inicio).slice(0, 10)
  const h = await hechosDe(quien, actividad.atleta_id, programas, estado, { desdeDia: dia, hastaDia: dia })
  const sesion = h.sesionDe.get(actividad.id) ?? null
  const pr = programaDe(h, sesion)
  const [completo] = await abre(quien, h, [{ registro: sesion?.registro, dia: pr ? diaDeLaSesion(comoEnLaApp(pr), sesion.id)?.dia : null, actividadId: actividad.id }])
  return { completo, de: deQuien(h, sesion) }
}

/** Todos los entrenos, del más nuevo al más viejo: `{ dia, a, de }`. */
export function listaDeEntrenos(h: Hechos, o: { desde?: string; hasta?: string } = {}) {
  return [...porDia(h).entries()].flatMap(([dia, lista]) => lista.map((e) => ({ dia, ms: e.ms, a: e.sesion?.nombre ? { ...e.a, titulo: e.sesion.nombre } : e.a, de: deQuien(h, e.sesion) })))
    .filter((e) => (!o.desde || e.dia >= o.desde) && (!o.hasta || e.dia <= o.hasta)).sort((x, y) => y.ms - x.ms)
}

/* ---- Una semana ---- */

/** Un entreno en una línea, para una lista. El detalle se pide por su día. */
function enUnaLinea(h: Hechos, e: { a: any; sesion: any; ms: number }) {
  const { a, sesion } = e
  return sinVacios({
    entreno: sesion?.nombre || a.titulo || nombreDelDeporte(a.deporte), de: deQuien(h, sesion), hora: horaTexto(a.inicio, a.desfase_min ?? h.desfaseMin), tiempo: duracionTexto(a.duracion_s),
    distancia: a.distancia_m > 0 ? distanciaTexto(a.distancia_m) : undefined, pulso_medio: a.fc_media || undefined, carga: a.carga > 0 ? Math.round(a.carga) : undefined, medido_con: a.origen === 'app' ? undefined : a.dispositivo || a.origen,
  })
}

/** Los números de una semana (o de una fila de `semanasDelPeriodo`). `s`: la fila; `entrenos`: cuántos fueron, con los del plan sin reloj. */
const TOMADOS_DE_LA_SEMANA = ['lunes', 'sesiones', 'duracion_s', 'distancia_m', 'carga', 'fc_media', 'zonas_s', 'kcal', 'kilos', 'series']
function numerosDeLaSemana(quien: Quien, s: any, entrenos: number) {
  const zonas = (s.zonas_s ?? []) as number[]
  const conPulso = zonas.reduce((x, v) => x + (v ?? 0), 0)
  return {
    entrenos, tiempo: duracionTexto(s.duracion_s), distancia: distanciaTexto(s.distancia_m), carga: Math.round(s.carga ?? 0),
    ...sinVacios({
      pulso_medio: s.fc_media || undefined, kcal: s.kcal > 0 ? Math.round(s.kcal) : undefined,
      levantado: s.kilos > 0 ? `${kilosEnteros(s.kilos, quien.unidad).toLocaleString('en-US')} ${quien.unidad}` : undefined, series: s.series || undefined,
      tiempo_por_zona: conPulso > 0 ? Object.fromEntries([...zonas.map((v, i) => [`Z${i + 1}`, duracionTexto(v ?? 0)]), ['sin_pulso', duracionTexto(Math.max(0, s.duracion_s - conPulso))]]) : undefined,
      otros_datos: Object.fromEntries(Object.entries(s).filter(([k, v]) => !TOMADOS_DE_LA_SEMANA.includes(k) && v !== null && v !== undefined && v !== 0)),
    }),
  }
}

/** La semana de `fecha`: cada sesión del plan con cómo le fue, la cuenta («6 de 8, 1 saltada»), lo que hizo por su cuenta y los números. */
export function semanaDicha(quien: Quien, h: Hechos, fecha: string, elegidos: Programa[]) {
  const lunes = lunesDe(fecha)
  const domingo = sumaDias(lunes, 6)
  const dias = porDia(h)
  const registradas = new Map<string, string>()
  dias.forEach((lista, dia) => lista.forEach((e) => { if (e.sesion) registradas.set(`${e.sesion.almacen}|${String(e.sesion.id).split('#')[0]}`, dia) }))
  const enElPlan = new Set<string>()
  const programas = elegidos.map((pr) => {
    const semana = calendarioDe(pr, h.estado)?.semana(lunes) ?? null
    const cuenta = cuentaDeLaSemana(semana)
    const sesiones = (semana?.dias ?? []).flatMap((d: any) => d.sesiones.map((s: any) => {
      const llave = `${almacenDelPrograma(sufijoDe(pr))}|${s.id}`
      enElPlan.add(llave)
      const registrada = registradas.get(llave)
      return sinVacios({
        dia: diaConMes(d.dia), fecha: d.dia, sesion: s.nombre,
        estado: s.estado === 'hecha' && !registrada && !s.cerradaSola ? 'hecha, sin registrar el entreno' : s.cerradaSola ? 'hecha (se cerró sola)' : (NOMBRE_DEL_ESTADO as any)[s.estado] ?? s.estado,
        la_hizo_el: s.estado === 'hecha' && (registrada ?? s.hechaEl) && (registrada ?? s.hechaEl) !== d.dia ? diaConMes(registrada ?? s.hechaEl) : undefined,
        cambio_de_dia: s.era ? `era el ${diaYNumero(s.era)}` : undefined,
        series_hechas: s.series?.total ? `${s.series.hechas} de ${s.series.total}` : undefined,
      })
    }))
    return {
      de: pr.de, semana_del_plan: semana?.etiquetaLarga || undefined, ...(cuenta ? { como_va: cuenta.texto } : {}), sesiones,
      ...(semana?.estado === 'sinDato' ? { nota: 'No se sabe qué semana del plan era: el plan no guarda fechas.' } : semana?.estado === 'despues' ? { nota: 'El plan ya no tiene más semanas.' } : {}),
    }
  })
  const otros = Array.from({ length: 7 }, (_, i) => sumaDias(lunes, i)).flatMap((dia) => (dias.get(dia) ?? [])
    .filter((e) => !(e.sesion && enElPlan.has(`${e.sesion.almacen}|${String(e.sesion.id).split('#')[0]}`)))
    .map((e) => ({ dia: diaConMes(dia), fecha: dia, ...enUnaLinea(h, e) })))
  const fila = semanasDelPeriodo({ lista: h.actividades, guiadas: h.guiadas, hoy: domingo, semanas: 1, desfaseMin: h.desfaseMin }).semanas[0]
  return {
    semana: rangoDeSemana(lunes), lunes,
    ...(lunesDe(h.hoy) === lunes ? { en_curso: true } : {}),
    programas,
    otros_entrenos: otros,
    en_numeros: numerosDeLaSemana(quien, fila, sumasDe(h.actividades, h.sueltas, { lunes, hasta: domingo, desfaseMin: h.desfaseMin }).entrenos),
  }
}

/* ---- Un periodo, semana por semana ---- */

export const PERIODOS = PERIODOS_DE_SEMANAS.map((p) => p.titulo) as [string, ...string[]]
export const PERIODOS_DEL_PROGRESO = PERIODOS_DE_PROGRESO.map((p) => p.titulo) as [string, ...string[]]
export const MEDIDAS_DEL_PROGRESO = MEDIDAS_DE_PROGRESO.map((p) => p.titulo.toLowerCase()) as [string, ...string[]]
const idDe = (lista: { id: any; titulo: string }[], titulo: string | undefined, porOmision: any) => lista.find((p) => p.titulo.toLowerCase() === String(titulo ?? '').toLowerCase())?.id ?? porOmision

/** Lo que mide el reloj a diario y lo de antes de conectarlo: lo que `derivaDelAtleta` necesita además de los entrenos. */
export async function relojDe(quien: Quien, atletaId: string) {
  const hoy = fechaDelAtleta().texto
  const [rec, prevAct, prevRec, conexion, escritos, perfil] = await Promise.all([
    quien.db.from('recuperacion_diaria').select('*').eq('atleta_id', atletaId).gte('dia', sumaDias(hoy, -DIAS_DE_RELOJ)).order('dia', { ascending: true }),
    quien.db.from('actividades_previas').select('inicio,desfase_min,duracion_s,carga,fc_max').eq('atleta_id', atletaId).order('inicio', { ascending: true }).limit(2000),
    quien.db.from('recuperacion_previa').select('*').eq('atleta_id', atletaId).order('dia', { ascending: true }).limit(1000),
    quien.db.from('dispositivos_conectados').select('conectado_en').eq('user_id', atletaId).eq('proveedor', 'apple_salud').maybeSingle(),
    quien.db.from('umbrales_atleta').select('*').eq('atleta_id', atletaId).maybeSingle(),
    quien.db.from('profiles').select('fecha_nacimiento,genero').eq('id', atletaId).maybeSingle(),
  ])
  if (rec.error) throw new Error(rec.error.message)
  // Lo de ANTES de conectar el reloj solo cuenta para condición, fatiga y «lo normal», igual que en la app; no se lista.
  const desde = conexion.data?.conectado_en ? new Date(Date.parse(conexion.data.conectado_en) + desfaseDeLaZona() * 60000).toISOString().slice(0, 10) : null
  return { recuperacion: rec.data ?? [], escritos: escritos.data ?? null, perfil: perfil.data ?? null, previas: { actividades: prevAct.data ?? [], recuperacion: prevRec.data ?? [], desdeDia: desde } }
}

export const derivados = (h: Hechos, r: Awaited<ReturnType<typeof relojDe>>) => derivaDelAtleta({ actividades: h.actividades, recuperacion: r.recuperacion, hoy: h.hoy, previas: r.previas as any })

/** Las semanas de un periodo, de la más vieja a la de hoy: sus números, cómo le fue en el plan y cómo llegó (condición, fatiga y forma al terminarla). */
export function semanasDichas(quien: Quien, h: Hechos, d: any, periodo: string | undefined, principal: Programa | null) {
  const cuantas = idDe(PERIODOS_DE_SEMANAS, periodo, 8)
  const { semanas } = semanasDelPeriodo({ lista: h.actividades, guiadas: h.guiadas, hoy: h.hoy, semanas: cuantas, desfaseMin: h.desfaseMin })
  const calendario = principal ? calendarioDe(principal, h.estado) : null
  const curva = new Map((d.curva ?? []).map((p: any) => [p.dia, p]))
  return semanas.map((s: any) => {
    const domingo = sumaDias(s.lunes, 6)
    const fin: any = curva.get(domingo < h.hoy ? domingo : h.hoy)
    const cuenta = calendario ? cuentaDeLaSemana(calendario.semana(s.lunes)) : null
    return {
      semana: rangoDeSemana(s.lunes), ...numerosDeLaSemana(quien, s, sumasDe(h.actividades, h.sueltas, { lunes: s.lunes, hasta: domingo, desfaseMin: h.desfaseMin }).entrenos),
      ...(cuenta?.total ? { del_plan: cuenta.texto } : {}),
      ...(fin ? { condicion: Math.round(fin.ctl), fatiga: Math.round(fin.atl), forma: Math.round(fin.tsb) } : {}),
    }
  })
}

/** «Esta semana contra la pasada», de lunes a hoy en las dos: lo que dice la pestaña Semanas. */
export function contraLaPasada(quien: Quien, h: Hechos) {
  const fuerza = analisisDeFuerza(h.guiadas, { hoy: h.hoy, desfaseMin: h.desfaseMin } as any)
  return Object.fromEntries(semanaContraLaPasada({ lista: h.actividades, sinReloj: h.sueltas, fuerza, hoy: h.hoy, lunes: lunesDe(h.hoy), unidadPeso: quien.unidad, desfaseMin: h.desfaseMin })
    .map((f: any) => [f.id, sinVacios({ esta_semana: f.ahora, la_pasada: f.antes, cambio: variacionTexto(f.cambio) ?? undefined })]))
}

/** Condición, fatiga y forma de hoy, con su lectura. */
export const formaDicha = (d: any) => (d.forma ? {
  condicion_ctl: d.forma.ctl, fatiga_atl: d.forma.atl, forma_tsb: d.forma.tsb,
  lectura: d.estado ? `${d.estado.titulo}: ${d.estado.detalle}` : null,
  ...(d.rampa !== null ? { cambio_de_condicion_en_la_semana: d.rampa, tendencia: rampaTexto(d.rampa) } : {}),
  ...(d.diasDeHistorial < 42 ? { aviso: `Solo hay ${d.diasDeHistorial} días de historial: la condición necesita unas 6 semanas para ser confiable.` } : {}),
} : null)

/** El esfuerzo de las últimas 4 semanas: fácil, medio y duro, y el tiempo en cada zona. */
/** Con qué pulso se calculan sus zonas hoy: la misma cuenta que la app (`metricas/umbrales.js`). */
const umbralesDe = (h: Hechos, r: Awaited<ReturnType<typeof relojDe>>) => {
  const desde = (dias: number) => sumaDias(h.hoy, -dias)
  return umbralesDeLaPersona({ escritos: r.escritos, perfil: r.perfil, recientes: h.actividades, recuperacion: r.recuperacion.filter((f: any) => f.dia >= desde(45)), previas: r.previas } as any)
}
export function zonasDichas(d: any, h: Hechos, r: Awaited<ReturnType<typeof relojDe>>) {
  const g = facilMedioDuro(d.zonas4)
  if (!g) return 'sin pulso en las últimas 4 semanas'
  const u: any = umbralesDe(h, r)
  const max = u.fc_max
  return { ...g, entrenos_con_pulso: `${d.conPulso} de ${d.deLas4}`, tiempo_por_zona: Object.fromEntries(d.zonas4.map((v: number, i: number) => [`Z${i + 1}`, duracionTexto(v)])), pulsaciones_de_cada_zona: Object.fromEntries((rangosDeZonas(max) as string[]).map((x, i) => [`Z${i + 1}`, `${x} lpm`])), con_pulso_maximo_de: max, pulso_en_reposo: u.fc_reposo, pulso_de_umbral: u.fc_umbral }
}

/* ---- El progreso ---- */

const TOMADOS_DEL_PROGRESO = ['nombre', 'puntos', 'mejor', 'cambio', 'estado', 'semanasIgual', 'veces']
/**
 * Lo de la pestaña Progreso: cada ejercicio con su mejor marca, cuánto cambió y si sube o baja, y los récords de los últimos 30 días. Con `ejercicio`, solo ese y con su
 * marca de cada semana. `null` si no hay nada anotado con peso.
 */
export function progresoDicho(quien: Quien, h: Hechos, o: { periodo?: string; medir?: string; ejercicio?: string } = {}) {
  const u = quien.unidad
  const semanas = idDe(PERIODOS_DE_PROGRESO, o.periodo, 13)
  const medir = idDe(MEDIDAS_DE_PROGRESO, o.medir, 'peso')
  const fuerza = analisisDeFuerza(h.guiadas, { hoy: h.hoy, desfaseMin: h.desfaseMin } as any)
  if (!fuerza.hay) return null
  const es = (nombre: string) => !o.ejercicio || sinAcentos(nombre) === sinAcentos(o.ejercicio)
  const parecido = (nombre: string) => sinAcentos(nombre).includes(sinAcentos(o.ejercicio ?? ''))
  const todos = progresoPorEjercicio(h.guiadas, { hoy: h.hoy, semanas, medir, desfaseMin: h.desfaseMin } as any) as any[]
  const lista = o.ejercicio ? (todos.some((e) => es(e.nombre)) ? todos.filter((e) => es(e.nombre)) : todos.filter((e) => parecido(e.nombre))) : todos
  const kg = (v: number) => `${pesoDelProgreso(v, u)} ${u}`
  const marca = (p: any) => sinVacios({
    semana_del: p.lunes ? diaConMes(p.lunes) : undefined, dia: p.dia ? diaConMes(p.dia) : undefined, marca: p.reps ? `${kg(p.kg)} × ${p.reps}` : kg(p.kg),
    maximo_estimado: medir === 'e1rm' && Math.abs(p.valor - p.kg) > 0.05 ? kg(p.valor) : undefined, record: p.record ? true : undefined,
    dato: p.fuente === 'plan' ? 'dejó lo del plan' : undefined,
  })
  return {
    periodo: PERIODOS_DE_PROGRESO.find((p) => p.id === semanas)!.titulo,
    medido_por: MEDIDAS_DE_PROGRESO.find((m) => m.id === medir)!.titulo.toLowerCase(),
    ejercicios: lista.map((e) => ({
      ejercicio: e.nombre, como_va: estadoDelProgreso(e).texto, ...sinVacios({ cambio: variacionTexto(e.cambio) ?? undefined, mejor: e.mejor ? marca(e.mejor) : undefined, series_con_peso: e.veces }),
      ...(o.ejercicio ? { semana_por_semana: e.puntos.map(marca) } : {}),
      ...sinVacios({ otros_datos: Object.fromEntries(Object.entries(e).filter(([k]) => !TOMADOS_DEL_PROGRESO.includes(k))) }),
    })),
    records_de_los_ultimos_30_dias: fuerza.records.filter((r: any) => es(r.nombre) || lista.some((e) => e.nombre === r.nombre)).map((r: any) => ({
      ejercicio: r.nombre, marca: `${kg(r.kg)} × ${r.reps}`, dia: diaConMes(r.dia), maximo_estimado: `${pesoDelRecord(r.e1rm, u)} ${u}`, ...(r.previo ? { maximo_estimado_antes: `${pesoDelRecord(r.previo, u)} ${u}` } : {}),
    })),
  }
}

/* ---- Lo que mide el reloj cuando no entrena ---- */

const medida = (m: any, enPorciento = false) => ({
  ...(m.ultimo ? { ultimo: `${m.ultimo.valor} ${m.unidad} (${m.ultimo.dia})` } : {}),
  ...(m.siete !== null ? { promedio_7_dias: `${m.siete} ${m.unidad}` } : {}),
  ...(m.base !== null ? { lo_normal_en_el_atleta: `${m.base} ${m.unidad}` } : {}),
  ...(contraLoNormal(m, enPorciento) ? { contra_lo_normal: contraLoNormal(m, enPorciento) } : {}),
  estado: m.estado,
})
/** Pulso en reposo, HRV y sueño contra lo normal de esa persona. */
export const recuperacionDicha = (d: any) => ({
  lectura: `${d.recuperacion.veredicto.titulo}: ${d.recuperacion.veredicto.detalle}`,
  pulso_en_reposo: medida(d.recuperacion.reposo), hrv: medida(d.recuperacion.hrv, true), sueno: medida(d.recuperacion.sueno, true),
})

export const TOPE_DE_DIAS = Math.max(...PERIODOS_DE_SALUD.map((p) => p.id))
/** Lo de la pestaña Salud: la lectura, el sueño, lo normal del periodo, las demás medidas y cada día. */
export function saludDicha(d: any, recuperacion: any[], hoy: string, dias: number) {
  const s = saludDelPeriodo(recuperacion, { hoy, dias })
  const franja = (campo: string, unidad: string) => { const n = loNormalDe(s.filas, campo); return n ? `${Math.round(n[0])} a ${Math.round(n[1])} ${unidad}` : undefined }
  const desde = sumaDias(hoy, -(dias - 1))
  const horas = (v: number) => duracionTexto(v)
  return {
    resumen: {
      ...recuperacionDicha(d),
      ...sinVacios({
        sueno_por_noche_7_dias: s.sueno7 ? `${(Math.round(s.sueno7 * 10) / 10).toFixed(1)} h` : undefined,
        normal_en_el_periodo: sinVacios({ pulso_en_reposo: franja('fc_reposo', 'lpm'), hrv: franja('hrv_ms', 'ms') }),
        otras_medidas: Object.fromEntries(s.otras.map((o: any) => [o.etiqueta, `${o.valor}${o.unidad ? ` ${o.unidad}` : ''}`])),
      }),
    },
    dias: s.filas.filter((f: any) => f.dia >= desde).reverse().map((f: any) => ({
      dia: f.dia,
      ...(f.fc_reposo > 0 ? { pulso_en_reposo: f.fc_reposo } : {}),
      ...(f.hrv_ms > 0 ? { hrv_ms: Math.round(f.hrv_ms) } : {}),
      ...(f.sueno_s > 0 ? {
        sueno: horas(f.sueno_s), ...(f.sueno_profundo_s > 0 ? { sueno_profundo: horas(f.sueno_profundo_s) } : {}), ...(f.sueno_rem_s > 0 ? { sueno_rem: horas(f.sueno_rem_s) } : {}),
        ...(f.sueno_profundo_s > 0 || f.sueno_rem_s > 0 ? { sueno_ligero: horas(Math.max(0, f.sueno_s - (f.sueno_profundo_s ?? 0) - (f.sueno_rem_s ?? 0))) } : {}),
      } : {}),
      ...(f.pasos > 0 ? { pasos: f.pasos } : {}),
      ...(f.vo2max > 0 ? { vo2max: Math.round(f.vo2max * 10) / 10 } : {}),
      ...(f.peso_kg > 0 ? { peso_kg: Math.round(f.peso_kg * 10) / 10 } : {}),
      ...(f.spo2 > 0 ? { oxigeno_en_sangre: `${Math.round(f.spo2)} %` } : {}),
      ...(f.frec_respiratoria > 0 ? { respiraciones_por_min: Math.round(f.frec_respiratoria * 10) / 10 } : {}),
    })),
  }
}
