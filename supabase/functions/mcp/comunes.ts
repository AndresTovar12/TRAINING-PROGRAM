// deno-lint-ignore-file no-explicit-any
import type { McpServer } from 'npm:@modelcontextprotocol/sdk@1.30.1/server/mcp.js'
import { z } from 'npm:zod@^4.1.13'
import type { Quien } from './sesion.ts'
import { Aviso, fechaDelAtleta, fechaLarga, NOMBRE_DIA, palabrasClave, respuesta, seguro, sinAcentos } from './util.ts'
import { equipoDe } from './plan.ts'
import { MUSCLE_GROUPS, comoEnGrupo } from './app/muscles.js'
import { ZONA } from './config.ts'
import { CARGAS_DE_FICHA, disciplinasVigentes, FAMILIAS, MEDIDAS_DE_FICHA } from './app/fichaDelEjercicio.js'

/* LAS PALABRAS DE LA APP (1 dic 2026, Andrés: «revisa si no hay algo más de vocabulario que arreglar»). El conector nunca dice el nombre interno de una
   Disciplina («pesas», «correr», «bici»): dice el que se ve en la app (Gym, Running, Cycling). «Correr» y «Bici» también son TIPOS DE SESIÓN, así que el
   nombre interno confundía a la IA (ChatGPT dijo «pesas» en un chat y «Gym» en otro). */
export const nombreDeDisciplina = (id: string) => (FAMILIAS as any)[id]?.nombre ?? id
/** De lo que escriba la IA (el nombre de la app, «Gym», o el interno, «pesas») al id que se guarda. `null` si no es una Disciplina. */
export function disciplinaDesdeTexto(texto: string): string | null {
  const t = sinAcentos(String(texto ?? '').trim())
  if (!t) return null
  for (const [id, f] of Object.entries(FAMILIAS as Record<string, { nombre: string }>)) {
    if (sinAcentos(id) === t || sinAcentos(f.nombre) === t) return id
  }
  const viejo = (disciplinasVigentes([t]) ?? [])[0]
  return viejo ?? null
}
const etiquetaDeMedida = (v: string) => (MEDIDAS_DE_FICHA as any[]).find((m) => m.valor === v)?.etiqueta ?? v
const etiquetaDeCarga = (v: string) => (CARGAS_DE_FICHA as any)[v] ?? v

const SOLO_LEER = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const

const ROL_TEXTO = { atleta: 'atleta', coach: 'coach', master: 'administrador de Training Lab' } as const

/**
 * El repertorio que esta persona usa en la app, con la versión de su coach
 * puesta encima (si el coach personalizó un ejercicio de la app, se ve el
 * suyo: es lo que el atleta ve en su pantalla).
 */
export async function repertorioConFicha(quien: Quien) {
  const { data: masterId } = await quien.db.rpc('master_id')
  const coachDeReferencia = quien.rol === 'atleta' ? quien.coachId : quien.id
  let q = quien.db
    .from('exercises')
    .select('id, name, description, equipment, muscle_primary, muscle_secondary, video_url, video_link, cover_image_url, created_by, created_at, category_id, categorias_secundarias, medida, carga_tipo, disciplinas, guiado, category:exercise_categories(name, slug)')
    .order('name')
  // El master ve todo en la app; los demás, lo de la app más lo suyo (o lo de su coach).
  if (quien.rol !== 'master') q = q.in('created_by', [masterId, coachDeReferencia].filter(Boolean) as string[])
  const [{ data, error }, { data: categorias }] = await Promise.all([q, quien.db.from('exercise_categories').select('id, name, slug')])
  if (error) throw new Error(error.message)
  const categoriasPorId = new Map((categorias ?? []).map((c: any) => [c.id as string, c as { id: string; name: string; slug: string }]))

  let filas = (data ?? []) as any[]
  if (coachDeReferencia) {
    const { data: versiones } = await quien.db
      .from('exercise_overrides')
      .select('exercise_id, data')
      .eq('coach_id', coachDeReferencia)
    const porId = new Map((versiones ?? []).map((v: any) => [v.exercise_id, v.data ?? {}]))
    // Si la versión del coach cambió la categoría, el nombre de la categoría tiene que ser el de SU versión.
    filas = filas.map((e) => {
      if (!porId.has(e.id)) return e
      const f = { ...e, ...porId.get(e.id) }
      return { ...f, category: categoriasPorId.get(f.category_id) ?? f.category }
    })
  }
  return { filas, masterId: masterId as string | null, categoriasPorId }
}

/** Un medio de `exercise_media` que esta persona puede ver: un video grabado para un atleta en particular solo lo ve ese atleta (los profesionales, todos). */
const medioVisible = (m: any, quien: Quien) => !m.para_atleta || m.para_atleta === quien.id || quien.rol !== 'atleta'

/**
 * El primer video de `exercise_media` de cada ejercicio (5 nov 2026), en UNA consulta: `Map<exercise_id, url>`. Un video puesto solo como «Explicación» vive
 * ahí y no en `video_link`/`video_url`; sin esto, `buscar_ejercicios` decía que ese ejercicio no tenía video (`ver_ejercicio` sí lo veía). Misma regla que la
 * app para «Tiene video» (las columnas O cualquiera de `exercise_media`, `ExercisesPanel.jsx`) y misma visibilidad que `ver_ejercicio`.
 */
export async function primerMedioDe(quien: Quien, ids: string[]) {
  const porEjercicio = new Map<string, string>()
  if (!ids.length) return porEjercicio
  const { data } = await quien.db
    .from('exercise_media')
    .select('exercise_id, url, para_atleta, orden')
    .in('exercise_id', ids)
    .order('orden')
  const pedidos = new Set(ids)
  for (const m of (data ?? []) as any[]) {
    if (!m.url || !pedidos.has(m.exercise_id) || porEjercicio.has(m.exercise_id) || !medioVisible(m, quien)) continue
    porEjercicio.set(m.exercise_id, m.url)
  }
  return porEjercicio
}

/** `videoDeMedios`: el primer video de `exercise_media` (`primerMedioDe`); cuenta solo si las columnas del ejercicio están vacías. */
/* LA FICHA QUE VE LA IA (1 dic 2026). Antes no traía la Disciplina, la unidad ni la carga: ChatGPT creó 34 fichas con su Disciplina y después no pudo
   comprobar ninguna («el conector no me muestra ese campo»). Ahora vienen siempre, con los nombres de la app; una ficha sin Disciplina lo dice. */
export function fichaCorta(e: any, categoriasPorId?: Map<string, { name: string }>, videoDeMedios?: string) {
  const musculos = [...(e.muscle_primary ?? []), ...(e.muscle_secondary ?? [])]
  const secundarias = (e.categorias_secundarias ?? []).map((id: string) => categoriasPorId?.get(id)?.name).filter(Boolean)
  const disciplinas = Array.isArray(e.disciplinas) ? (disciplinasVigentes(e.disciplinas) as string[]).map(nombreDeDisciplina) : null
  return {
    id: e.id,
    nombre: e.name,
    ...(e.category?.name ? { categoria: e.category.name } : {}),
    ...(secundarias.length ? { categorias_secundarias: secundarias } : {}),
    // «Equipo» a secas también es un tipo de sesión y el grupo de profesionales de un atleta: aquí es el aparato del ejercicio.
    ...(e.equipment ? { equipo_del_ejercicio: e.equipment } : {}),
    ...(musculos.length ? { musculos } : {}),
    disciplinas: disciplinas === null ? 'sin disciplina' : disciplinas.length ? disciplinas : 'ninguna, a propósito',
    ...(e.medida ? { unidad: etiquetaDeMedida(e.medida) } : {}),
    ...(e.carga_tipo ? { peso_o_intensidad: etiquetaDeCarga(e.carga_tipo) } : {}),
    ...(e.guiado ? { guiado: true } : {}),
    video: e.video_link || e.video_url || videoDeMedios || 'sin video',
  }
}

/** ¿Tiene video? Las columnas del ejercicio o cualquiera de `exercise_media` (misma regla que la app, `ExercisesPanel.jsx`). */
export const tieneVideo = (e: any, medios?: Map<string, string>) => !!(e.video_link || e.video_url || medios?.get(e.id))

export function herramientasComunes(server: McpServer, quien: Quien) {
  server.registerTool('quien_soy', {
    title: 'Quién soy en Training Lab',
    description: 'Dice con qué cuenta de Training Lab estás conectado: nombre, usuario, si eres atleta, coach o administrador, tu oficio (si eres profesional), tu coach y los otros profesionales de tu equipo de profesionales, como un fisio (si eres atleta), la unidad de peso que usas y qué día es hoy para la app. Úsala al empezar si no sabes con quién hablas.',
    inputSchema: {},
    annotations: SOLO_LEER,
  }, seguro(async () => {
    let coach = null
    if (quien.coachId) {
      const { data } = await quien.db.from('profiles').select('full_name, username').eq('id', quien.coachId).maybeSingle()
      if (data) coach = { nombre: data.full_name || data.username, usuario: data.username }
    }
    // El equipo de un atleta: los profesionales, además de su coach, que ÉL aceptó (o que le invitaron).
    const equipo = quien.rol === 'atleta'
      ? (await equipoDe(quien, quien.id)).filter((m) => !m.esPrincipal).map((m) => ({
        nombre: m.nombre,
        usuario: m.usuario,
        rol: m.rol,
        ...(m.estado === 'pendiente' ? { estado: 'invitación pendiente: aún no la aceptas' } : {}),
        ...(m.altaEn ? { dado_de_alta_el: fechaLarga(m.altaEn) } : {}),
      }))
      : []
    const hoy = fechaDelAtleta()
    return respuesta({
      nombre: quien.nombre,
      usuario: quien.usuario,
      rol: ROL_TEXTO[quien.rol],
      ...(quien.profesion ? { oficio: quien.profesion } : {}),
      ...(coach ? { coach } : {}),
      ...(equipo.length ? { equipo_de_profesionales: equipo } : {}),
      unidad_de_peso: quien.unidad,
      hoy: { fecha: hoy.texto, dia: NOMBRE_DIA[hoy.dia], zona_horaria: ZONA },
    })
  }))

  server.registerTool('buscar_ejercicios', {
    title: 'Buscar ejercicios del repertorio',
    description: 'Busca en el repertorio de ejercicios de Training Lab (los de la app y los del coach). Sirve para encontrar un ejercicio por nombre, por categoría, por equipo del ejercicio (el aparato) o por músculo, y para proponer ALTERNATIVAS cuando falta un aparato: busca por el músculo o el patrón del original y quédate con los que usan otro equipo. Devuelve cada ejercicio con su video («sin video» si no tiene) y su Disciplina. Para REVISAR lo que creaste (cuántos, cuáles sin Disciplina o sin video), usa creados_por_mi, desde, sin_video y sin_disciplina: la respuesta sale de lo guardado, no de la conversación. Para comparar una lista larga contra el repertorio, mejor ver_nombres_del_repertorio. El repertorio está casi todo en INGLÉS ("squat", "pull down"): busca en los dos idiomas o por equipo y músculo. La categoría y el músculo cuentan también lo secundario (primero salen los principales).',
    inputSchema: {
      texto: z.string().optional().describe('Palabras a buscar en el nombre, la descripción, el equipo del ejercicio o los músculos. Ej.: "squat", "remo", "mancuerna". Plural o singular da igual.'),
      categoria: z.string().optional().describe('Categoría (principal o secundaria), ej.: Hipertrofia, Fuerza, Potencia, Pliometría, Atlético, Core, Movilidad, Acondicionamiento.'),
      equipo: z.string().optional().describe('Equipo del ejercicio (el aparato), ej.: barra, mancuernas, banda, peso corporal.'),
      musculo: z.string().optional().describe('Músculo o grupo muscular, ej.: cuádriceps, glúteo, dorsal, piernas, espalda.'),
      limite: z.coerce.number().min(1).max(60).optional().describe('Cuántos devolver como máximo. 25 si no se dice.'),
      // 1 dic 2026: para comprobar contra la app lo que se hizo (ChatGPT tuvo que releer el chat para saber qué 34 fichas había creado).
      creados_por_mi: z.boolean().optional().describe('true: solo los ejercicios que creaste tú (no los de la app). Sirve para revisar lo que acabas de crear.'),
      desde: z.string().optional().describe('Solo los creados desde esta fecha y hora, ej.: "2026-11-26" o "2026-11-26T09:00". Con creados_por_mi: lo que creaste hoy.'),
      sin_video: z.boolean().optional().describe('true: solo los que no tienen video.'),
      sin_disciplina: z.boolean().optional().describe('true: solo los que no tienen Disciplina en su ficha.'),
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ texto, categoria, equipo, musculo, limite, creados_por_mi, desde, sin_video, sin_disciplina }: any) => {
    const { filas: todas, categoriasPorId } = await repertorioConFicha(quien)
    let desdeMs: number | null = null
    if (desde) {
      desdeMs = Date.parse(String(desde).trim())
      if (Number.isNaN(desdeMs)) throw new Aviso(`No entendí la fecha "${desde}". Escríbela así: "2026-11-26" o "2026-11-26T09:00".`)
    }
    let filas = todas.filter((e: any) => (!creados_por_mi || e.created_by === quien.id)
      && (desdeMs === null || Date.parse(e.created_at ?? '') >= desdeMs)
      && (!sin_disciplina || !Array.isArray(e.disciplinas)))
    // «Sin video» mira también los videos de `exercise_media` (una sola consulta), como «Tiene video» en la app.
    if (sin_video) {
      const medios = await primerMedioDe(quien, filas.filter((e: any) => !e.video_link && !e.video_url).map((e: any) => e.id as string))
      filas = filas.filter((e: any) => !tieneVideo(e, medios))
    }
    const palabras = texto ? palabrasClave(texto) : []
    const cat = categoria ? sinAcentos(categoria) : null
    const palabrasEquipo = equipo ? palabrasClave(equipo) : []
    const m = musculo ? sinAcentos(musculo) : null
    // «Piernas» es un grupo de la app: trae también a quien trabaja cuádriceps o isquios. Un músculo fino solo busca ese.
    const grupo = musculo ? MUSCLE_GROUPS.find((g: any) => palabrasClave(g.label).join(' ') === palabrasClave(musculo).join(' ')) ?? null : null
    const dicen = (lista: string[]) => !!m && sinAcentos(lista.join(' ')).includes(m)
    // 0 = lo es de verdad (principal), 1 = de refilón (secundario), -1 = no.
    const rangoCategoria = (e: any) => {
      if (!cat) return 0
      if (sinAcentos(`${e.category?.name ?? ''} ${e.category?.slug ?? ''}`).includes(cat)) return 0
      return (e.categorias_secundarias ?? []).some((id: string) => sinAcentos(categoriasPorId.get(id)?.name ?? '').includes(cat)) ? 1 : -1
    }
    const rangoMusculo = (e: any) => {
      if (!m) return 0
      if (dicen(e.muscle_primary ?? []) || (grupo && comoEnGrupo(e, grupo) === 'principal')) return 0
      return dicen(e.muscle_secondary ?? []) || (grupo && comoEnGrupo(e, grupo) === 'secundario') ? 1 : -1
    }
    const candidatos = filas
      .map((e) => {
        const todo = sinAcentos([e.name, e.description, e.equipment, ...(e.muscle_primary ?? []), ...(e.muscle_secondary ?? [])].join(' '))
        return { e, palabras: palabras.filter((p) => todo.includes(p)).length, c: rangoCategoria(e), m: rangoMusculo(e) }
      })
      .filter((x) => x.c >= 0 && x.m >= 0
        && palabrasEquipo.every((p) => sinAcentos(x.e.equipment ?? '').includes(p)))
    let encontrados = palabras.length ? candidatos.filter((x) => x.palabras === palabras.length) : candidatos
    let aviso: string | undefined
    if (palabras.length > 1 && !encontrados.length && candidatos.some((x) => x.palabras > 0)) {
      encontrados = candidatos.filter((x) => x.palabras > 0)
      aviso = 'Ninguno tiene todas las palabras; se muestran los que tienen alguna, los más completos primero.'
    }
    encontrados.sort((a, b) => b.palabras - a.palabras || (a.c + a.m) - (b.c + b.m))
    const tope = limite ?? 25
    const devueltos = encontrados.slice(0, tope)
    // Los videos de «Explicación» (y cualquier otro de `exercise_media`) de los que se van a devolver, en una sola consulta; solo si a alguno le falta video.
    const sinVideo = devueltos.filter((x) => !x.e.video_link && !x.e.video_url).map((x) => x.e.id as string)
    const medios = await primerMedioDe(quien, sinVideo)
    return respuesta({
      total: encontrados.length,
      ejercicios: devueltos.map((x) => fichaCorta(x.e, categoriasPorId, medios.get(x.e.id))),
      ...(aviso ? { aviso } : {}),
      ...(encontrados.length > tope ? { nota: `Hay ${encontrados.length}; se muestran ${tope}. Afina la búsqueda para ver otros.` } : {}),
    })
  }))

  /* TODOS LOS NOMBRES DEL REPERTORIO, de una vez (1 dic 2026). ChatGPT buscó los ejercicios de un PDF por palabras y dio 39 «que no existen»; cuatro sí
     estaban («Romanian Dead Lift» es «RDL»). La búsqueda compara palabras; la IA sabe que RDL es Romanian Deadlift, pero necesita ver la lista entera. */
  server.registerTool('ver_nombres_del_repertorio', {
    title: 'Ver todos los nombres del repertorio',
    description: 'La lista COMPLETA de nombres de ejercicios del repertorio (los de la app y los tuyos), sin más datos. Úsala PRIMERO cuando tengas una lista larga de ejercicios (un PDF, un plan escrito, una foto): compara TÚ cada nombre contra esta lista, con criterio de entrenador (abreviaturas como RDL = Romanian Deadlift, otro idioma, otro orden de palabras, plural, con o sin el equipo). Así sabes de una vez cuáles existen, cuáles tienen parecidos y cuáles no. Después usa el nombre EXACTO de la lista.',
    inputSchema: {},
    annotations: SOLO_LEER,
  }, seguro(async () => {
    const { filas } = await repertorioConFicha(quien)
    const nombres = (deQuien: (e: any) => boolean) => [...new Set(filas.filter(deQuien).map((e: any) => String(e.name).trim()))].sort((a, b) => a.localeCompare(b, 'es'))
    const tuyos = quien.rol === 'atleta' ? [] : nombres((e) => e.created_by === quien.id)
    const resto = nombres((e) => quien.rol === 'atleta' || e.created_by !== quien.id)
    return respuesta({
      total: filas.length,
      ...(tuyos.length ? { tuyos } : {}),
      [quien.rol === 'atleta' ? 'ejercicios' : 'de_la_app']: resto,
      nota: 'Para ver la ficha de uno (disciplina, video, equipo del ejercicio): ver_ejercicio con su nombre exacto.',
    })
  }))

  server.registerTool('ver_ejercicio', {
    title: 'Ver un ejercicio',
    description: 'La ficha completa de un ejercicio del repertorio: descripción, equipo del ejercicio (el aparato), músculos, Disciplinas, unidad, peso o intensidad, y todos sus videos y fotos (con para quién es cada uno).',
    inputSchema: {
      ejercicio: z.string().describe('El id del ejercicio o su nombre exacto.'),
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ ejercicio }: any) => {
    const { filas, categoriasPorId } = await repertorioConFicha(quien)
    const e = filas.find((f) => f.id === ejercicio)
      ?? filas.find((f) => sinAcentos(f.name) === sinAcentos(ejercicio))
      ?? (() => {
        const parecidos = filas.filter((f) => sinAcentos(f.name).includes(sinAcentos(ejercicio)))
        if (parecidos.length === 1) return parecidos[0]
        if (parecidos.length > 1) {
          throw new Aviso(`Hay varios ejercicios parecidos a "${ejercicio}": ${parecidos.slice(0, 8).map((p) => p.name).join(', ')}.`)
        }
        return null
      })()
    if (!e) throw new Aviso(`No encontré el ejercicio "${ejercicio}" en el repertorio.`)

    const { data: medios } = await quien.db
      .from('exercise_media')
      .select('url, tipo, etiqueta, genero, para_atleta')
      .eq('exercise_id', e.id)
      .order('orden')
    // Un video grabado para un atleta en particular solo lo ve ese atleta.
    const visibles = (medios ?? []).filter((m: any) => medioVisible(m, quien))
    return respuesta({
      ...fichaCorta(e, categoriasPorId, visibles[0]?.url),
      ...(e.description ? { descripcion: e.description } : {}),
      ...(e.cover_image_url ? { foto: e.cover_image_url } : {}),
      otros_medios: visibles.map((m: any) => ({
        tipo: m.tipo,
        url: m.url,
        para: m.para_atleta ? 'un atleta en particular' : m.genero === 'h' ? 'hombres' : m.genero === 'm' ? 'mujeres' : 'todos',
        ...(m.etiqueta ? { etiqueta: m.etiqueta } : {}),
      })),
    })
  }))
}
