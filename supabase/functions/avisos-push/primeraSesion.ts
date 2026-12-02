// deno-lint-ignore-file no-explicit-any
/**
 * «TU PRIMERA SESIÓN ES HOY» (2 dic 2026). Andrés: «ten cuidado con lo de "tu primera sesión es hoy" porque tiene que ser verdad».
 *
 * Se calcula con LA MISMA CUENTA que el teléfono del atleta (las copias de la app que usa el conector: `../mcp/app/training-utils.js`):
 * el puntero guardado (`wr:cursor`, o `wr:cursor@<profesional>` si el plan es de alguien del equipo), reparado y puesto al día con el
 * calendario, y la sesión que toca cada día con `sessionForToday`. La fecha es la del atleta (México, como el conector).
 *
 * Si algo no está claro, NO se dice nada (`null`): plan en pausa, sin fases, o sin sesión lo que queda de esta semana (la que sigue depende de
 * cuándo abra la app: no se puede asegurar).
 */
import { cursorAlDia, reparaCursor, sessionForToday } from '../mcp/app/training-utils.js'

const ZONA = Deno.env.get('ZONA_HORARIA') ?? 'America/Mexico_City'
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** Hoy en el calendario del atleta, como un `Date` cuya hora LOCAL cae ese día (las funciones de la app leen `getDay()`), a mediodía. */
export function hoyDelAtleta(ahora = new Date()): Date {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ahora)
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value)
  return new Date(v('year'), v('month') - 1, v('day'), 12, 0, 0)
}

/**
 * Cuándo es la primera sesión: «hoy», «mañana», «el lunes»… o `null` si no se puede asegurar.
 * `plan`: la fila de `plans` (`data.phases`, `data.kind`, `profesional_id`); `estado`: `user_app_state.data` del atleta.
 */
export function cuandoEmpieza(plan: any, estado: Record<string, any>, hoy: Date = hoyDelAtleta()): string | null {
  try {
    const fases = plan?.data?.phases
    if (!Array.isArray(fases) || !fases.length) return null
    const kind = plan?.data?.kind
    const llave = plan?.profesional_id ? `wr:cursor@${plan.profesional_id}` : 'wr:cursor'
    const base = reparaCursor(fases, estado?.[llave]).cursor
    if (!base || base.pausa) return null
    const cursorHoy = cursorAlDia(fases, base, hoy)
    if (!cursorHoy || cursorHoy.pausa) return null
    // Solo dentro de ESTA semana (lunes a domingo). La semana que sigue depende de cuándo abra la app (un plan nuevo empieza en la semana 1 de la
    // semana en que la abre), así que ahí no se puede asegurar nada.
    for (let k = 0; k <= 6; k += 1) {
      const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + k, 12, 0, 0)
      if (k > 0 && dia.getDay() === 1) break
      // Lo «elegido solo hoy» no cuenta después de hoy.
      const cursor = k === 0 ? cursorHoy : { ...cursorHoy, diaElegidoEl: undefined }
      const sesion = sessionForToday(fases, kind, cursor, dia)
      if (sesion) return k === 0 ? 'hoy' : k === 1 ? 'mañana' : `el ${DIAS[dia.getDay()]}`
    }
    return null
  } catch {
    return null
  }
}

/** El texto del aviso de plan nuevo, con la primera sesión si se sabe. */
export function textoDePlanNuevo(base: string, cuando: string | null): string {
  return cuando ? `${base} Tu primera sesión es ${cuando}.` : base
}
