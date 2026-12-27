// deno-lint-ignore-file no-explicit-any
/**
 * LO QUE LA IA DEL COACH PUEDE VER DE CADA ATLETA (27 dic 2026, docs/app-store.md, punto 7). El atleta decide, con «Acceso con inteligencia artificial» (al conectar Apple
 * Salud o en Mi perfil), si su coach puede consultar sus datos de salud y sus entrenos con una IA. Nace apagado. Sin autorización, las herramientas siguen sirviendo para
 * armar y mover planes, pero no dicen nada de lo que hizo, anotó o midió. En la app el coach ve lo mismo de siempre.
 * Toda herramienta nueva que devuelva salud o entrenos de otra persona pasa por aquí.
 */
import { servidor } from './cuidado.ts'
import type { Quien } from './sesion.ts'
import { Aviso, nombreDe, type Persona } from './util.ts'

/** Pregunta a la base; en las pruebas se cambia `con`. */
export const accesos: { con: (ids: string[]) => Promise<string[]> } = {
  con: async (ids) => {
    if (!servidor.rpc) throw new Error('sin servidor')
    return (await servidor.rpc('con_acceso_ia', { p_personas: ids })) ?? []
  },
}

/** De estas personas, a cuáles puede ver la IA. Lo propio siempre. Si no se puede preguntar, no se enseña nada. */
export async function conAccesoIA(quien: Quien, ids: string[]): Promise<Set<string>> {
  const otros = [...new Set(ids.filter((id) => id !== quien.id))]
  if (!otros.length) return new Set(ids)
  let si: string[]
  try {
    si = await accesos.con(otros)
  } catch (e) {
    console.error('acceso con IA:', e instanceof Error ? e.message : e)
    throw new Aviso('No se pudo revisar la autorización del atleta. Inténtalo de nuevo en un momento.')
  }
  return new Set([quien.id, ...si])
}
export const tieneAccesoIA = async (quien: Quien, id: string) => (await conAccesoIA(quien, [id])).has(id)

export const mensajeSinAcceso = (nombre: string) =>
  `${nombre} no ha autorizado el acceso con inteligencia artificial a sus datos de salud y entrenos. Puede activarlo en su app, en Mi perfil › Inteligencia artificial. En Training Lab los ves como siempre.`

/** La respuesta completa de una herramienta que solo trae salud o entrenos. */
export const sinAcceso = (persona: Persona) => ({ atleta: nombreDe(persona), acceso_autorizado: false, mensaje: mensajeSinAcceso(nombreDe(persona)) })

/** Del estado del atleta, solo lo que dice en qué va su plan (el puntero y los cambios de día). Lista de lo permitido: una clave nueva nace fuera. */
export const soloElPlan = (estado: Record<string, any>) => Object.fromEntries(Object.entries(estado).filter(([k]) => /^wr:(cursor|dias)(@|$)/.test(k)))
