import { AsyncLocalStorage } from 'node:async_hooks'
import type { Quien } from './sesion.ts'
import { ZONA } from './config.ts'
import { esDeSalud } from './app/palabras.js'

/* ------------------------------------------------------------------ */
/* Respuestas                                                          */
/* ------------------------------------------------------------------ */

/**
 * Lo que devuelve una herramienta. `structuredContent` para la IA que lo sabe
 * leer, y el mismo JSON como texto para la que no: es lo que piden OpenAI y
 * Anthropic para que funcione en los dos.
 */
export function respuesta(datos: Record<string, unknown>) {
  return {
    structuredContent: datos,
    content: [{ type: 'text' as const, text: JSON.stringify(datos) }],
  }
}

/** Un error que la IA le puede explicar a la persona, en su idioma. */
export function fallo(mensaje: string) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: mensaje }],
  }
}

/** Un error que se le puede enseñar a la persona tal cual. */
/** El texto de «confirmado» en las herramientas que BORRAN (auditoría p128, 26 oct 2026). */
export const TEXTO_CONFIRMADO_BORRAR = 'true = la persona ya vio EXACTAMENTE lo que se va a borrar y dijo que sí. Sin esto no borra nada y devuelve lo que borraría.'

/** Borrar pide confirmación DE VERDAD en el servidor, no solo en el texto de la herramienta: sin `confirmado: true` no se hace nada y se devuelve lo que pasaría (una IA engañada por un texto ajeno no borra sola). */
export function sinConfirmarBorrado(confirmado: unknown, quePasaria: string) {
  if (confirmado === true) return null
  return respuesta({ borrado: false, motivo: 'falta_confirmacion', va_a_pasar: quePasaria, pista: 'Enséñale esto a la persona, tal cual. Si dice que sí, vuelve a llamar con confirmado: true.' })
}

export class Aviso extends Error {}

/**
 * «No hice nada: falta preguntar». La herramienta se detiene ANTES de guardar y le dice a la IA qué
 * preguntarle a la persona (y con qué opciones). No es un error —la IA no debe disculparse ni
 * reintentar a ciegas—: es una respuesta normal con `guardado: false`. Se lanza desde donde haga
 * falta y `seguro` la contesta. Ver `preguntas.ts`.
 */
export class Pregunta extends Error {
  datos: Record<string, unknown>
  constructor(datos: Record<string, unknown>) {
    super(String(datos.mensaje ?? 'Falta preguntar antes de guardar.'))
    this.datos = datos
  }
}

/** Lo que contesta la base al publicar o cambiar algo de la vitrina con una palabra ofensiva (`exige_palabras_permitidas`). */
export const PALABRAS_NO_PERMITIDAS = 'Este texto contiene palabras no permitidas. Modifícalo para continuar.'

/**
 * Envuelve el manejo de una herramienta: un error nunca tumba al servidor ni
 * se traga en silencio. Los `Aviso` se dicen tal cual; lo demás, con su texto
 * pero dejando claro que fue un problema, no una respuesta.
 */
export function seguro<A>(fn: (args: A) => Promise<ReturnType<typeof respuesta> | ReturnType<typeof fallo>>) {
  return async (args: A) => {
    try {
      return await fn(args)
    } catch (e) {
      if (e instanceof Pregunta) return respuesta(e.datos)
      if (e instanceof Aviso) return fallo(e.message)
      const texto = e instanceof Error ? e.message : String(e)
      // El filtro de palabras de la vitrina (lo pone la base, 26 dic 2026) es una respuesta para la persona, no una falla: se dice tal cual.
      if (texto === PALABRAS_NO_PERMITIDAS) return fallo(texto)
      console.error('herramienta falló:', texto)
      return fallo(`No se pudo completar: ${texto}`)
    }
  }
}

/* ------------------------------------------------------------------ */
/* Texto                                                               */
/* ------------------------------------------------------------------ */

export const sinAcentos = (s: string) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

export const mismoTexto = (a: string, b: string) => sinAcentos(a) === sinAcentos(b)

const RELLENO = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'en', 'con', 'a', 'al', 'y', 'e', 'o', 'para', 'por', 'un', 'una', 'unos', 'unas',
  'sin', 'the', 'of', 'on', 'with', 'and',
])

/** Una palabra sin su plural: «poleas» → «polea», «pulls» → «pull»; «press» se queda igual. */
const singular = (w: string) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)

/** Las palabras que cuentan de un texto: sin acentos, sin relleno («de», «en», «con») y en singular. */
export const palabrasClave = (texto: string) =>
  sinAcentos(texto).split(/[^a-z0-9]+/).filter((w) => w && !RELLENO.has(w)).map(singular)

/**
 * «Lat Pull-Down», «lat pulldown» y «Lat Pull Downs» son el mismo nombre: sin acentos, mayúsculas,
 * espacios, signos, relleno ni plurales. «Bulgarian split squats» = «Bulgarian Split Squat».
 */
export const llaveDeNombre = (s: string) => {
  const llave = palabrasClave(s).join('')
  return llave.length > 3 && llave.endsWith('s') && !llave.endsWith('ss') ? llave.slice(0, -1) : llave
}

/** ¿Es el mismo nombre de ejercicio, aunque cambien los espacios, los guiones, las mayúsculas o el plural? */
export const mismoNombre = (a: string, b: string) => {
  const x = llaveDeNombre(a)
  return x !== '' && x === llaveDeNombre(b)
}

/* ------------------------------------------------------------------ */
/* Palabras de cada oficio                                             */
/* ------------------------------------------------------------------ */

/**
 * TODOS LOS PROFESIONALES USAN LAS MISMAS PALABRAS (27 dic 2026): «atleta», «plan», «coach», sea cual sea su oficio. En la app cada oficio tiene las suyas
 * (`src/lib/palabras.js`); aquí no: OpenAI rechazó el conector porque hablaba de temas médicos. `scripts/prueba-conector-palabras.mjs` cuida que no regresen.
 */
export const palabrasDe = (_quien: unknown) => (texto: string) => texto

/** «2026-09-29T…» → «29 de septiembre». */
export const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', timeZone: ZONA })

/** «Beto López» → «Beto». */
export const nombreCorto = (nombreCompleto: string | null | undefined) =>
  String(nombreCompleto ?? '').trim().split(/\s+/)[0] || ''

/** Solo para ENCONTRAR de quién se habla («el de mi fisio»). Nunca se enseña: en las respuestas todos los profesionales son «coach» y su oficio va como cada quien lo escribió. */
export const rolDeOficio = (oficio: string | null | undefined): 'coach' | 'fisio' => (esDeSalud(oficio) ? 'fisio' : 'coach')

/* ------------------------------------------------------------------ */
/* Días y fechas                                                       */
/* ------------------------------------------------------------------ */

/** Las claves que guarda el plan, con acento. Si no coinciden, un día sale vacío. */
export const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const
export type Dia = typeof DIAS[number]
export const NOMBRE_DIA: Record<Dia, string> = {
  Lun: 'Lunes', Mar: 'Martes', 'Mié': 'Miércoles', Jue: 'Jueves', Vie: 'Viernes', 'Sáb': 'Sábado', Dom: 'Domingo',
}

const FORMAS_DIA: Record<string, Dia> = {
  lun: 'Lun', lunes: 'Lun', monday: 'Lun', mon: 'Lun',
  mar: 'Mar', martes: 'Mar', tuesday: 'Mar', tue: 'Mar',
  mie: 'Mié', miercoles: 'Mié', wednesday: 'Mié', wed: 'Mié',
  jue: 'Jue', jueves: 'Jue', thursday: 'Jue', thu: 'Jue',
  vie: 'Vie', viernes: 'Vie', friday: 'Vie', fri: 'Vie',
  sab: 'Sáb', sabado: 'Sáb', saturday: 'Sáb', sat: 'Sáb',
  dom: 'Dom', domingo: 'Dom', sunday: 'Dom', sun: 'Dom',
}

/** "miércoles", "Mie", "wednesday" → 'Mié'. */
export function diaDesdeTexto(texto: string): Dia {
  const d = FORMAS_DIA[sinAcentos(texto).replace(/\.$/, '')]
  if (!d) throw new Aviso(`No entiendo el día "${texto}". Usa lunes, martes, miércoles, jueves, viernes, sábado o domingo.`)
  return d
}

/**
 * Una fecha del calendario en la zona del atleta, lista para las funciones de
 * la app.
 *
 * Las funciones de la app leen el día con `getDay()`, en la hora LOCAL de
 * quien las corre. Aquí eso es Greenwich. Así que se arma un `Date` cuya hora
 * local tenga el mismo año, mes y día que el calendario del atleta. A las
 * 12:00, para que ningún cambio de horario lo mueva de día.
 */
export function fechaDelAtleta(fecha?: string) {
  let y: number, m: number, d: number
  if (fecha) {
    const ok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha.trim())
    if (!ok) throw new Aviso(`La fecha "${fecha}" no se entiende. Usa el formato AAAA-MM-DD, por ejemplo 2026-09-25.`)
    y = Number(ok[1]); m = Number(ok[2]); d = Number(ok[3])
  } else {
    const partes = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date())
    const v = (t: string) => Number(partes.find((p) => p.type === t)?.value)
    y = v('year'); m = v('month'); d = v('day')
  }
  const date = new Date(y, m - 1, d, 12, 0, 0)
  const texto = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const dia = DIAS[(date.getDay() + 6) % 7]
  return { date, texto, dia }
}

/* ------------------------------------------------------------------ */
/* Personas                                                            */
/* ------------------------------------------------------------------ */

export interface Persona {
  id: string
  username: string
  full_name: string | null
  role: string
  is_owner: boolean
  coach_id: string | null
  is_active: boolean
  unidad_peso: string | null
  genero: string | null
  created_at: string
  perfil_completo: boolean
  /** Cuándo terminó su coach principal de mandarle sesiones. */
  alta_en: string | null
}

// SIN `email` (p140): la base ya no deja leer el correo de otras personas con la sesión de quien llama, y la IA no lo necesita.
const CAMPOS_PERSONA = 'id, username, full_name, role, is_owner, coach_id, is_active, unidad_peso, genero, created_at, perfil_completo, alta_en'

/**
 * Encuentra a un atleta por id, usuario o nombre, ENTRE LOS QUE ESTA PERSONA
 * PUEDE VER. La búsqueda va con su token: si el atleta es de otro coach, la
 * base ni lo devuelve, y para la IA simplemente no existe.
 */
export async function buscarPersona(quien: Quien, ref: string, soloAtletas = true): Promise<Persona> {
  const p = await encuentra(quien, ref, soloAtletas)
  llamada.getStore()?.push(p)
  return p
}

/** Las personas que tocó la llamada que se está atendiendo: `cuidado.ts` las lee para anotar a quién se le hizo el cambio. */
export const llamada = new AsyncLocalStorage<Persona[]>()

async function encuentra(quien: Quien, ref: string, soloAtletas: boolean): Promise<Persona> {
  const texto = String(ref ?? '').trim()
  if (!texto) throw new Aviso('Falta decir a quién: su nombre o su usuario.')
  let q = quien.db.from('profiles').select(CAMPOS_PERSONA).neq('id', quien.id)
  if (soloAtletas) q = q.eq('role', 'user')
  const { data, error } = await q
  if (error) throw new Error(error.message)
  const todos = (data ?? []) as Persona[]

  const porId = todos.find((p) => p.id === texto)
  if (porId) return porId
  const buscado = sinAcentos(texto).replace(/^@/, '')
  const porUsuario = todos.find((p) => sinAcentos(p.username) === buscado)
  if (porUsuario) return porUsuario
  const porNombre = todos.filter((p) => sinAcentos(p.full_name ?? '') === buscado)
  if (porNombre.length === 1) return porNombre[0]
  const parecidos = todos.filter((p) =>
    sinAcentos(p.full_name ?? '').includes(buscado) || sinAcentos(p.username).includes(buscado))
  if (parecidos.length === 1) return parecidos[0]

  const lista = (porNombre.length > 1 ? porNombre : parecidos)
    .slice(0, 8).map((p) => `${p.full_name || p.username} (@${p.username})`).join(', ')
  if (lista) throw new Aviso(`Hay varias personas que coinciden con "${texto}": ${lista}. Di cuál, con su usuario.`)
  throw new Aviso(`No encontré a "${texto}" entre ${soloAtletas ? palabrasDe(quien)('tus atletas') : 'las personas que puedes ver'}.`)
}

export const nombreDe = (p: Pick<Persona, 'full_name' | 'username'>) => p.full_name || p.username
