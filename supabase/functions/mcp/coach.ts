// deno-lint-ignore-file no-explicit-any
import type { McpServer } from './tipos.ts'
import { z } from 'npm:zod@^4.2.0'
import { APP_URL } from './config.ts'
import { llamarFuncion, type Quien } from './sesion.ts'
import {
  Aviso, buscarPersona, diaDesdeTexto, fechaDelAtleta, fechaLarga, mismoNombre, mismoTexto, NOMBRE_DIA, nombreCorto, nombreDe, palabrasDe,
  respuesta, rolDeOficio, seguro, sinAcentos, type Dia, type Persona,
  sinConfirmarBorrado, TEXTO_CONFIRMADO_BORRAR,
} from './util.ts'
import {
  buscarFase, buscarSemana, conEquipo, describirDia, describirSemana, diaDesdeEntrada, etiquetasDelCoach,
  elegirPrograma, equipoDe, faseNueva,
  fasesDe, firmasDeGrupos, guardarFases, miProgramaCon, nombreDelDia, nombresDeEjercicios, planesActivos, programaQueEdito, planQueEdito,
  repertorioVisible, resumenDelPlan, semanaNueva, siguienteNumFase, siguienteNumSemana, tipoDePlan, normalizar, claveDeRegistro, vistaPreviaDelPlan,
  type Miembro, type Plan, type Programa, type SesionEntrada, asiLoVera, traeEditorNuevo, CAMPOS_DE_EDITOR,
} from './plan.ts'
import { anotarDia, equiposMasUsados, exigirRespuestas, lineasDeRevision, nuevaRevision, parecidosA, type Revision } from './preguntas.ts'
import { conAccesoIA, mensajeSinAcceso, sinAcceso, soloElPlan, tieneAccesoIA } from './accesoIA.ts'
import { cambiosDelPrograma, comoMovida, cursorDe, diasDe, estadoDe, loQueSeFue, registrosDe, ubicarDia, ubicarEnTodos } from './atleta.ts'
import { disciplinaDesdeTexto, nombreDeDisciplina, primerMedioDe, repertorioConFicha, tieneVideo } from './comunes.ts'
import { cursorAlDia, dondeVa, estaEnPausa, historialDePeso, moverPlanA, reparaCursor, pausarPlan, reanudarPlan } from './app/training-utils.js'
import { gruposConPropios } from './app/muscles.js'
import { desdeKilos } from './app/unidades.js'
import { CAT_COLORS, COLORES_TIPO } from './app/theme.js'
import { cargaCatalogo, sugiereIcono } from './app/iconosDeTipo.js'
import { claseDe } from './app/clases.js'
import { guiaDeEscritura } from './app/sesionEnPalabras.js'
import { MEDIDAS_DE_FICHA, CARGAS_DE_FICHA, FAMILIAS, ORDEN_DE_FAMILIAS } from './app/fichaDelEjercicio.js'

export const SOLO_LEER = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const
export const ESCRIBE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const
export const BORRA = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } as const

/* ------------------------------------------------------------------ */
/* Esquemas que repiten varias herramientas                            */
/* ------------------------------------------------------------------ */

export const ATLETA = z.string().describe('El atleta: su usuario (@juan), su nombre o su id.')
export const SIN_FICHA_OK = z.array(z.string()).optional()
  .describe('Nombres de ejercicios que la persona confirmó que van TAL CUAL, sin ficha del catálogo (o que ya vienen de un plan que existe). Sin esto, un ejercicio que no está en el catálogo con su nombre exacto no se guarda: la herramienta devuelve qué preguntar.')
export const SIN_CANTIDAD_OK = z.array(z.string()).optional()
  .describe('Nombres de ejercicios que la persona dijo que van SIN repeticiones ni tiempo. Sin esto, a un ejercicio sin "cantidad" se le pone 3 × 10 y se dice en "supuestos".')
export const ESTRUCTURA_OK = z.boolean().optional()
  .describe('true para no listar en "supuestos" las biseries, triseries o circuitos que armaste (la persona ya los confirmó o los pidió así).')
/* «Decide tú» (23 nov 2026): no se guarda en Training Lab; la IA lo recuerda en su memoria y lo manda en cada llamada. */
export const DECIDE_TU = z.boolean().optional()
  .describe('true si la persona te pidió que decidas tú: un ejercicio con UN solo parecido en el catálogo se toma como ese, sin preguntar, y se dice en "supuestos".')
export const FASE = z.coerce.string().optional()
  .describe('La fase: su número (1, 2…) o su nombre. En una rutina que se repite no hace falta.')

/* El formato de un Set con reloj: lo que corre son los PASOS (una lista de tramos que se repite); el id
   solo le pone nombre. Ver `src/lib/formatos.js`. */
const FORMATO = z.object({
  id: z.string().optional().describe('amrap, emom, tabata, intervalos, fartlek, portiempo o custom (uno propio).'),
  nombre: z.string().optional().describe('Solo con id "custom": el nombre que ve el atleta (ej.: "Pirámide").'),
  pasos: z.array(z.object({
    tipo: z.enum(['trabajo', 'descanso']),
    seg: z.coerce.number().nullable().describe('Segundos del tramo. null = hasta que el atleta toque «Listo».'),
    etiqueta: z.string().optional().describe('Lo que ve el atleta en el reloj (ej.: "Fuerte", "Suave").'),
  })).describe('La lista de tramos que se repite. AMRAP 12 min: [{tipo:"trabajo",seg:720}]. EMOM: [{tipo:"trabajo",seg:60}]. Tabata: [{tipo:"trabajo",seg:20},{tipo:"descanso",seg:10}]. 8 × 400 m con 90 s: [{tipo:"trabajo",seg:null},{tipo:"descanso",seg:90}].'),
  vueltas: z.coerce.number().optional().describe('Cuántas veces se repite la lista de pasos. AMRAP: 1. EMOM de 10 min: 10. Tabata: 8.'),
  tope: z.coerce.number().nullable().optional().describe('Segundos tras los que se corta todo, aunque falte (opcional).'),
  turnan: z.boolean().optional().describe('true: en cada tramo de trabajo toca un ejercicio distinto del grupo, por turnos (circuitos, EMOM alternado).'),
  anota: z.enum(['rondas', 'tiempo', 'reps', 'km', 'm', 'cal', 'cumplido', 'nada']).optional().describe('Qué anota el atleta al terminar. AMRAP: rondas. EMOM: cumplido. Por tiempo: tiempo.'),
})

const EJERCICIO = z.object({
  nombre: z.string().optional().describe('Nombre del ejercicio. Si es del repertorio, escríbelo EXACTO para que se ligue a su ficha y su video.'),
  nota: z.string().optional().describe('En vez de un ejercicio, una nota o separador (ej.: "Calentamiento"). Sin nombre.'),
  series: z.union([z.number(), z.string()]).optional().describe('Series = cuántas VUELTAS se repite su Set (no es un Set). Si va en grupo, las vueltas del grupo. 3 si no se dice.'),
  cantidad: z.union([z.number(), z.string()]).optional().describe('Cuánto por serie: "8-10", 12, 30… La unidad va aparte. Si falta, la herramienta la pide y no guarda sin ella.'),
  unidad: z.enum(['reps', 'seg', 'min', 'm', 'km', 'yd', 'cal', 'cluster']).optional().describe('reps si no se dice. "cluster" es para reps en bloques con una pausa corta entre ellos: la cantidad se escribe "2+2+2" y la pausa va en "entre_bloques".'),
  entre_bloques: z.string().optional().describe('Solo con unidad "cluster": los segundos de pausa entre los bloques, "15" o un rango "15-30". La pausa entre las series sigue siendo "descanso".'),
  intensidad: z.string().optional().describe('La carga, escrita EXACTO así para que el editor la reconozca. Fuerza: "75%" (porcentaje del 1RM; la app lo pasa a kilos), "20 kg". Esfuerzo: "85% intensidad" (porcentaje de esfuerzo SIN 1RM: nunca se pasa a kilos; es el que corresponde cuando la persona dice "al 85% de intensidad" en cardio o en un ejercicio sin 1RM), "RPE 8", "RIR 2". Cardio: "4:34-5:00 min/km" (ritmo de carrera, un tiempo o un rango), "Zona 4" (zona de frecuencia cardiaca, 1 a 5), "250 W" (vatios), "1:45 /100 m" (ritmo de nado). Una carga sola por ejercicio; si la persona dio dos ("75% / RPE 8") se guarda como texto tal cual.'),
  descanso: z.string().optional().describe('SOLO el tiempo: "90 s", "2 min", "60-90 s". Una frase como "30 segundos antes del siguiente ejercicio" no sirve: el atleta solo tiene cuenta regresiva si es un tiempo.'),
  descanso_set: z.string().optional().describe('Lo que se descansa al TERMINAR el Set entero, antes de empezar el siguiente, SOLO el tiempo: "2 min", "90 s" (no una frase). Es distinto de "descanso", que es el de entre las series de este ejercicio. En un grupo (superserie, circuito) vale para todo el Set. Vacío si no hay descanso entre Sets. Si el día ya lo traía (ver_plan_de_atleta), y no se manda, se pierde.'),
  notas: z.string().optional(),
  indicaciones: z.string().optional().describe('Claves técnicas para el atleta.'),
  lleva_peso: z.boolean().optional().describe('Si el atleta anota peso aquí. Si no se dice, la app lo deduce del nombre.'),
  grupo: z.coerce.number().optional().describe('El SET del ejercicio. En la app un «Set» es un BLOQUE: un ejercicio solo (sin grupo), una biserie (2 con el mismo número), una triserie (3) o un circuito (4 o más); las «series» son cuántas vueltas se repite ese Set. Así que «un set cada uno» = cada ejercicio en su propio Set (sin grupo), NO «una serie». Ejercicios SEGUIDOS con el mismo número van juntos en un Set. Si la persona separó la lista en bloques (línea en blanco, viñetas, A1/A2, «+»), cada bloque de 2 o más es una biserie, triserie o circuito (1, 2, 3…); los que van solos, sin grupo. Al SEPARAR ejercicios que iban juntos, cada uno queda en su propio Set salvo que la persona diga que van juntos (ej.: separar «A + B» en una biserie = los dos con el mismo número, y NO meterlos al grupo de otros). La primera vez la herramienta devuelve la rutina armada.'),
  por_lado: z.boolean().optional().describe('true si la cantidad es por cada lado (cada pierna, cada brazo): la app lo enseña como "10 reps por lado". false si es en total. En un ejercicio a una pierna o un brazo (pistol squat, step ups, búlgara, zancadas, remo a una mano) si la persona no lo dijo, la herramienta lo pide y no guarda.'),
  por_vuelta: z.array(z.object({
    cantidad: z.union([z.number(), z.string()]).optional().describe('Cuánto en ESA vuelta: 10, "8-10"… En la misma unidad del ejercicio.'),
    intensidad: z.string().optional().describe('La carga de ESA vuelta, con las mismas formas que "intensidad": "60%", "85% intensidad", "RPE 8", "RIR 2", "20 kg", "Zona 3"…'),
  })).optional().describe('Solo si las reps o la carga CAMBIAN de una vuelta a otra (pirámides, series de aproximación): una entrada por cada vez que se repite ("series"), en orden. Vacío si todas las vueltas son iguales. Si el día ya lo traía (ver_plan_de_atleta), y no se manda, se pierde. No se combina con "formato".'),
  lapsos: z.array(z.object({
    cantidad: z.union([z.number(), z.string()]).optional().describe('Cuánto en ESE lapso: 800, "8-10", 2… Si falta, la herramienta la pide.'),
    unidad: z.enum(['reps', 'seg', 'min', 'm', 'km', 'yd', 'cal']).optional().describe('La unidad de ESE lapso (puede cambiar de uno a otro: 1 km, luego 500 m, luego 4 min). Si falta, la del ejercicio.'),
    intensidad: z.string().optional().describe('La carga de ESE lapso, con las mismas formas que "intensidad": "4:34-5:00 min/km", "Zona 4", "85% intensidad", "250 W", "20 kg"…'),
    descanso: z.string().optional().describe('Lo que descansa al terminar ESE lapso, SOLO el tiempo: "1 min", "90 s" (no una frase). Vacío si no hay descanso.'),
  })).optional().describe('Un ejercicio con VARIOS TRAMOS SEGUIDOS, cada uno con su cantidad, su carga y su descanso: correr 800 m a 4:34-5:00 y luego 2 min a 6:39-7:00; remar 500 m y luego 1 min suave. Es UN ejercicio con varios lapsos, NO varios ejercicios repetidos ni un "formato". En un grupo (superserie o circuito), si UN ejercicio trae lapsos, el Set entero se arma en lapsos y los demás quedan con uno solo. Las "series" dicen cuántas veces se repite el Set. No se combina con "por_vuelta" ni con "formato". Si el día ya los traía (ver_plan_de_atleta), y no se mandan, se pierden.'),
  formato: FORMATO.optional().describe('Formato con reloj de ESTE grupo (o del ejercicio si va solo): AMRAP, EMOM, Tabata, intervalos, fartlek… Basta ponerlo en UN ejercicio del grupo y vale para todos. Sustituye a "series". Si el día ya lo traía (ver_plan_de_atleta), y no se manda, se pierde.'),
})

/* LOS EDITORES NUEVOS (conector v2, 23 nov 2026). Las opciones salen de los catálogos de los editores (`guiaDeEscritura`), no de una lista
   escrita aquí: si el editor gana una pieza, aparece sola. Los valores van en palabras («1 km», «4:20-4:30», «zona 2», «2 min»). */
const GUIA = guiaDeEscritura()

/* QUÉ ARMA CADA DISCIPLINA (1 dic 2026). ChatGPT propuso «Deporte» para una sesión de sprints sin saber qué ofrece cada editor, y luego leyó el código en
   GitHub para cambiar a Running. Aquí va lo que hace falta para elegir: sale de la ficha de la app (`FAMILIAS`) y de qué editor usa cada una. */
const QUE_ARMA: Record<string, string> = {
  libre: 'editor de ejercicios con todo a la vista y nada sugerido: para lo que no encaja en otra',
  pesas: 'editor de ejercicios: Sets (un ejercicio solo, biserie, triserie o circuito) con series, reps y kilos (o %1RM, RPE, RIR); formatos con reloj como EMOM, AMRAP o Tabata',
  hyrox: 'cadena de Sets de fuerza y cardio (Hyrox, CrossFit, entrenamiento mixto): por tiempo, AMRAP o EMOM',
  correr: 'editor de carrera por piezas: carrera continua, intervalos, SPRINTS (distancia, intensidad y descanso de cada repetición) y TÉCNICA DE CARRERA con ejercicios del repertorio (skips, saltos); calentamiento y enfriamiento propios',
  bici: 'editor de bici por piezas: intervalos de cardio en minutos y vatios; ruta o estática',
  nadar: 'editor de natación por piezas: intervalos de cardio en metros y ritmo de nado',
  triatlon: 'correr, bici y nadar en la misma sesión; cada pieza trae lo suyo',
  movilidad: 'editor de ejercicios para movilidad y rehab: por lado y sin series, en segundos y RPE',
  clase: 'pilates, yoga, spinning: la clase en video primero',
  deporte: 'lista de drills de cancha y juego del repertorio (con su Ejemplo y Explicación), en minutos y esfuerzo, con distancia, tiempo y descanso; calentamiento y enfriamiento propios. No tiene las herramientas de sprints de Running',
}
const GUIA_DE_DISCIPLINAS = ORDEN_DE_FAMILIAS.map((d: string) => `${(FAMILIAS as any)[d].nombre}: ${QUE_ARMA[d] ?? (FAMILIAS as any)[d].detalle}`)
const DISCIPLINA_VS_TIPO = 'DISCIPLINA y TIPO DE SESIÓN son dos cosas distintas, aunque compartan palabras (Gym, Movilidad y Clase están en las dos listas; Correr y Running, Bici y Cycling se parecen). La DISCIPLINA decide el editor y cómo ve el atleta el entreno (qué anota, si va al reloj); también la lleva cada ficha de ejercicio. El TIPO DE SESIÓN es solo la etiqueta de color del calendario (Gym, Cancha, Correr…). Di siempre cuál de las dos es. Ejemplo: sprints y técnica de carrera = Disciplina Running (tipo de sesión, el que quiera el coach, ej. Cancha).'
const TEXTO = z.union([z.string(), z.number()]).transform(String)
const EJ_DE_SET = z.object({
  nombre: z.string(), cuanto: z.string().optional().describe('«30 m», «10 reps», «20 seg».'), descanso: z.string().optional().describe('«regreso caminando», «30 seg», «sin descanso».'),
  por_lado: z.boolean().optional(), peso: z.string().optional(), material: z.union([z.string(), z.array(z.string())]).optional(), nota: z.string().optional(),
}).passthrough()
const SETS_DE_EJ = z.array(z.object({ veces: TEXTO.optional(), ejercicios: z.array(EJ_DE_SET), descanso: z.string().optional().describe('Entre este Set y el siguiente.') }).passthrough())
const TRAMO = z.object({ cuanto: z.string(), intensidad: z.string().optional() }).passthrough()
const PIEZA = z.object({
  pieza: z.string().describe(`La pieza, como en «Agregar» del editor. ${GUIA.piezas}.`),
  deporte: z.string().optional().describe('Solo Triatlón: nado, bici o correr (o la pieza con prefijo, ej. "bici-continua").'),
  cuanto: z.string().optional().describe('Cuánto: «15 min», «5 km», «400 m», «20 cal». En Intervalos es el total; en Transición, «limite».'),
  intensidad: z.string().optional().describe(`${GUIA.intensidades}. Ej.: «zona 2», «4:20-4:30» (min/km), «1:45 /100 m», «250-280 W», «140-150 pulsaciones», «RPE 7», «al máximo», «libre», «en 0:45».`),
  forma: z.string().optional().describe('Calentamiento y Enfriamiento: trote, guiado (un video) o ejercicios. En Triatlón también nado o bici.'),
  video: z.string().optional().describe('Calentamiento guiado: el nombre de un calentamiento guiado del repertorio, o una liga.'),
  como: z.string().optional().describe('Pieza continua: constante, progresiva o intervalos.'),
  tramos: z.array(TRAMO).optional().describe('Intervalos o progresiva: los renglones en orden. Todos con la MISMA forma de intensidad (todos pace, o todos zona…).'),
  veces: TEXTO.optional().describe('Intervalos: cuántas veces se repiten los tramos (ej. 8 × [1 km + 2 min]).'),
  repite: z.boolean().optional().describe('Intervalos con total: repetir los tramos hasta completar «cuanto» (por defecto sí).'),
  final: z.string().optional().describe('Intervalos: la intensidad de lo que falte para el total.'),
  empieza: z.string().optional(), termina: z.string().optional(), cada: z.string().optional().describe('Progresiva: empieza en, termina en, cada cuánto cambia («2 km»).'),
  sprints: z.array(z.object({ cuanto: z.string(), veces: TEXTO.optional(), descanso: z.string().optional().describe('«2 min», «30 seg», «hasta recuperarse».') }).passthrough()).optional().describe('Sprints o Series: cada renglón con cuántas veces.'),
  series: z.object({ veces: TEXTO, descanso: z.string().optional() }).optional().describe('Sprints: repetir el bloque N veces con descanso entre series.'),
  ejercicio: z.string().optional().describe('Sprints: el ejercicio del repertorio (ej. «Sprint con trineo»).'),
  material: z.string().optional(), peso: z.string().optional(), limite: z.string().optional().describe('Tiempo límite: «en menos de 6 seg».'),
  sets: SETS_DE_EJ.optional().describe('Técnica, o Calentamiento con forma ejercicios: Sets de ejercicios del repertorio.'),
  ejercicios: z.array(EJ_DE_SET).optional().describe('Atajo: un solo Set con estos ejercicios (y «veces»).'),
  cadencia: TEXTO.optional(), caminadora: z.object({ kmh: TEXTO.optional(), inclinacion: TEXTO.optional() }).optional(),
  resistencia: TEXTO.optional(), postura: z.string().optional(), terreno: z.string().optional(), activo: z.boolean().optional().describe('Descanso: caminando en vez de parado.'),
  nota: z.string().optional(),
}).passthrough()
const RENGLON_HIBRIDO = z.object({
  nombre: z.string(), cuanto: z.string().optional().describe('«10 reps», «500 m», «1 km», «45 seg», «15 cal».'), peso: z.string().optional().describe('«60 kg», «70% 1RM».'),
  intensidad: z.string().optional().describe(`${GUIA.intensidades_hibrido}. Ej.: «RPE 8», «zona 3», «4:30-4:45», «1:55 /500 m».`),
  descanso: z.string().optional(), por_lado: z.boolean().optional(), limite: z.string().optional().describe('«en menos de 60 seg».'), nota: z.string().optional(),
  como: z.string().optional().describe('Cardio: normal, sprints, progresiva o intervalos.'), sprints: z.array(z.object({ cuanto: z.string(), veces: TEXTO.optional(), descanso: z.string().optional() }).passthrough()).optional(),
  tramos: z.array(TRAMO).optional(), repite: z.boolean().optional(), material: z.string().optional(), cadencia: TEXTO.optional(), maquina: TEXTO.optional(),
  por_vuelta: z.array(z.object({ intensidad: z.string().optional(), peso: z.string().optional() })).optional(),
}).passthrough()
const SET_HIBRIDO = z.object({
  formato: z.string().optional().describe(`${GUIA.formatos_hibrido}.`), veces: TEXTO.optional().describe('Se repite: cuántas vueltas.'), minutos: TEXTO.optional().describe('AMRAP o EMOM: cuántos minutos.'),
  descanso_entre_vueltas: z.string().optional(), descanso_despues: z.string().optional(), ejercicios: z.array(RENGLON_HIBRIDO),
}).passthrough()
const DRILL = z.object({
  nombre: z.string(), veces: TEXTO.optional(), por_lado: z.boolean().optional(), reps: TEXTO.optional(), distancia: z.string().optional(), tiempo: z.string().optional(),
  descanso: z.string().optional(), peso: z.string().optional(), nota: z.string().optional(),
}).passthrough()
const CALENTAMIENTO = z.object({ forma: z.string().optional().describe('guiado o ejercicios'), video: z.string().optional(), cuanto: z.string().optional(), sets: SETS_DE_EJ.optional(), ejercicios: z.array(EJ_DE_SET).optional(), veces: TEXTO.optional() }).passthrough()

export const SESION = {
  nombre: z.string().optional().describe('Nombre de la sesión, ej.: "Tren inferior — fuerza".'),
  tipo: z.string().optional().describe('El TIPO DE SESIÓN: solo la etiqueta de color del calendario, NO decide el editor (eso es la Disciplina). Los de la app: Gym, Recovery, Cancha, Tests, Equipo (sesión con el equipo deportivo), Correr, Bici, Natación, Yoga, Movilidad, Terapia, Clase, OFF (descanso), o uno propio. Sin él, sale de la Disciplina.'),
  disciplina: z.string().optional().describe(`La DISCIPLINA: decide el editor y cómo ve el atleta el entreno (no es el tipo de sesión). Una de: ${GUIA.disciplinas}. Qué arma cada una: ver_catalogos. Running, Cycling, Swimming y Triatlón van en "piezas"; Híbrido en "sets"; Deporte en "deporte"; Gym, Libre, Movilidad y Clase en "ejercicios".`),
  lugar: z.string().optional().describe('Solo Cycling: "ruta" o "estatica" (por defecto estática).'),
  piezas: z.array(PIEZA).optional(),
  sets: z.array(SET_HIBRIDO).optional().describe('Híbrido: la cadena de Sets.'),
  deporte: z.array(DRILL).optional().describe(`Deporte: los ejercicios con su Ejemplo y Explicación del repertorio. Campos: ${GUIA.campos_deporte}.`),
  calentamiento: CALENTAMIENTO.optional().describe('Gym, Clase o Deporte: calentamiento guiado (video) o con ejercicios, antes del primer Set.'),
  enfriamiento: CALENTAMIENTO.optional().describe('Solo Deporte.'),
  clase: z.union([z.string(), z.object({ url: z.string(), duracion: z.number().optional(), inicio: z.number().optional(), fin: z.number().optional() })]).optional()
    .describe('Una clase en video: la liga (de pedir_subida o de YouTube/Vimeo). Si no la mandas al reescribir, la que había se queda.'),
  ejercicios: z.array(EJERCICIO).optional(),
  quitar_clase: z.boolean().optional().describe('Solo en editar_dia, y solo si la sesión traía una clase en video (clase_en_video al leer el día) y la persona pidió quitarla. Si no lo mandas, la clase se queda.'),
}
export const SESION_CON_DIA = z.object({ dia: z.string().describe('lunes … domingo'), ...SESION })

export const FASES = z.array(z.object({
  nombre: z.string(),
  subtitulo: z.string().optional(),
  enfoque: z.string().optional().describe('El enfoque en una línea.'),
  objetivo: z.string().optional(),
  color: z.string().optional().describe('Color en hex, ej. #3DD9A0.'),
  semanas: z.array(z.object({
    nombre: z.string().optional(),
    carga: z.string().optional().describe('Ej.: "4×10 al 65% · RIR 3".'),
    sesiones: z.array(SESION_CON_DIA),
  })).min(1),
})).optional().describe('Solo para "fases".')

/* ------------------------------------------------------------------ */
/* Ayudas                                                              */
/* ------------------------------------------------------------------ */

/**
 * El plan de un atleta que ESTA persona cambia: el suyo (ver `planQueEdito`).
 * `programa` viene solo si es el de un profesional del equipo: así el master,
 * que puede elegir con `de`, ve en la respuesta cuál cambió.
 */
export async function planDe(quien: Quien, ref: string, de?: string | null): Promise<{ persona: Persona; plan: Plan; programa: { programa?: string } }> {
  const persona = await buscarPersona(quien, ref)
  const r = await planQueEdito(quien, persona, de)
  if (!r.plan) {
    // La frase fija se traduce; el nombre y el profesional, no.
    const de_quien = r.profesionalId === null ? '' : r.profesionalId === quien.id ? ' tuyo' : ` de ${r.de}`
    throw new Aviso(`${nombreDe(persona)} ${palabrasDe(quien)('todavía no tiene plan')}${de_quien}. Puedes crearle uno con crear_plan.`)
  }
  return { persona, plan: r.plan, programa: r.profesionalId ? { programa: r.de } : {} }
}

/** Los programas de un atleta que esta persona ve y su estado. Con `de`, solo el de ese profesional. */
async function programasDeAtleta(quien: Quien, persona: Persona, de?: string | null) {
  const miembros = await equipoDe(quien, persona.id)
  const [programas, todo, acceso] = await Promise.all([planesActivos(quien, persona.id, miembros), estadoDe(quien, persona.id), tieneAccesoIA(quien, persona.id)])
  // Sin su autorización, de su estado solo queda en qué va su plan (`accesoIA.ts`): ni lo anotado, ni lo hecho, ni su bienestar.
  const estado = acceso ? todo : soloElPlan(todo)
  const elegidos = de && String(de).trim() ? [elegirPrograma(programas, de)] : programas
  /* Cada cosa dice de quién es si hay más de un programa, o si el que se ve no es
     el de esta persona (un fisio que lee el plan del coach de su paciente). */
  const rotular = conEquipo(programas) || programas.some((x) => x.profesionalId !== miProgramaCon(quien, persona))
  return { miembros, programas, elegidos, estado, rotular, acceso }
}

/** Un día con lo anotado. Sin autorización va solo lo planeado: tampoco dice si la hizo (un «no» sería falso). */
function diaDelAtleta(s: any, registro: any, acceso: boolean) {
  const { hecha, ...plan }: any = describirDia(s.fase, s.semana, s.i, registro)
  return acceso ? { ...plan, hecha } : plan
}

/**
 * Para leer el DETALLE de un plan (no el resumen): el de esta persona, o el que
 * diga `de`. Sin nada y con varios, se pregunta: un detalle mezclado de dos
 * programas no le sirve a nadie.
 */
function programaParaLeer(quien: Quien, persona: Persona, programas: Programa[], de?: string | null): Programa {
  if (de && String(de).trim()) return elegirPrograma(programas, de)
  const propio = programas.find((x) => x.profesionalId === miProgramaCon(quien, persona))
  if (propio) return propio
  if (programas.length === 1) return programas[0]
  throw new Aviso(`${nombreDe(persona)} tiene programas de ${programas.map((x) => x.de).join(' y ')}: di de cuál (argumento "de").`)
}

/** Programas sin plan ni profesional, para leer los registros de quien aún no tiene ninguno. */
const SIN_PROGRAMA = { plan: null, profesionalId: null, de: '', rol: 'coach', nombre: '', usuario: '', esPrincipal: true, altaEn: null } as unknown as Programa

/** Arma los días de una semana a partir de sesiones con su día; lo que falta preguntar queda anotado en `rev`. */
export function diasDesde(sesiones: any[], repertorio: any[], rev: Revision, donde = '', opciones: { decideTu?: boolean; etiquetas?: any[] } = {}) {
  return (sesiones ?? []).map((s) => {
    const clave = diaDesdeTexto(s.dia)
    const armado = diaDesdeEntrada(clave, s as SesionEntrada, repertorio, opciones)
    anotarDia(rev, `${donde}${NOMBRE_DIA[clave]}${s.nombre ? ` · ${s.nombre}` : ''}`, armado)
    return armado.dia
  })
}

/** De qué día del plan es una llave de registro ("f1-w2-d0", "wk-2026-W39-d3"). */
function diaDeLlave(plan: Plan | null, llave: string) {
  const fases = fasesDe(plan)
  const semanal = /^wk-(\d{4}-W\d{2})-d(\d+)$/.exec(llave)
  if (semanal) {
    const dia = fases[0]?.weekData?.[0]?.days?.[Number(semanal[2])]
    return dia ? { semana_del_calendario: semanal[1], dia: dia.day, sesion: nombreDelDia(dia) } : { llave }
  }
  const m = /^(.+)-w(\d+)-d(\d+)$/.exec(llave)
  if (!m) return { llave }
  const fase = fases.find((f) => f.id === m[1])
  const semana = fase?.weekData?.find((w: any) => w.num === Number(m[2]))
  const dia = semana?.days?.[Number(m[3])]
  return dia ? { fase: fase.name, semana: semana.num, dia: dia.day, sesion: nombreDelDia(dia) } : { llave }
}

const avisoSinFicha = (sinFicha: Set<string>) => (sinFicha.size
  ? { sin_ficha: [...sinFicha], nota_sin_ficha: 'Estos ejercicios se guardaron tal cual, sin ficha ni video, como la persona confirmó.' }
  : {})

/** Lo que se guardó sin ficha o sin cantidad porque la persona lo confirmó: se le dice. */
/** Cuánto trae una sesión, en pocas palabras: piezas de la lista, sets del Híbrido, drills de Deporte o ejercicios de Gym. */
export const contenidoCorto = (d: any) => (d.tramos?.length ? `${d.tramos.length} piezas`
  : d.hibrido?.sets?.length ? `${d.hibrido.sets.length} sets`
  : d.deporte?.items?.length ? `${d.deporte.items.length} ejercicios`
  : `${(d.exercises ?? []).filter((e: any) => !e.isNote).length} ejercicios`)

export const avisosDeRespuestas = (r: { sinFicha: string[]; sinCantidad: string[] }) => ({
  ...avisoSinFicha(new Set(r.sinFicha)),
  ...(r.sinCantidad.length ? { sin_cantidad: r.sinCantidad, nota_sin_cantidad: 'Estos ejercicios se guardaron sin repeticiones ni tiempo, como la persona dijo.' } : {}),
})

/** Para LEER: solo el programa de un profesional del equipo del atleta. */
const DE_LEER = z.string().optional()
  .describe('Si el atleta tiene un equipo de profesionales (su coach y otros, como un fisio), cada uno con su programa: de cuál, con su nombre, "coach" o "fisio". Sin esto, todos juntos.')

/**
 * Arma las fases que manda la IA: "rutina" (una semana que se repite) o "fases" (cada una con sus semanas). Lo que falta preguntar queda anotado en `rev`.
 * Lo usan `crear_plan` (el plan de un atleta) y `guardar_en_mis_planes` (lo que se guarda sin atleta).
 */
export function armarFasesDeLaIA(
  entrada: { tipo: 'rutina' | 'fases'; sesiones?: any[]; fases?: any[] },
  repertorio: any[],
  rev: Revision,
  opciones: { decideTu?: boolean; etiquetas?: any[] } = {},
) {
  let nuevas: any[]
  if (entrada.tipo === 'rutina') {
    if (!entrada.sesiones?.length) throw new Aviso('Para una rutina manda "sesiones", cada una con su día.')
    const base = faseNueva(1, { nombre: 'Rutina semanal' })
    base.weekData = [{ ...semanaNueva(1), days: diasDesde(entrada.sesiones, repertorio, rev, '', opciones) }]
    nuevas = [base]
  } else {
    if (!entrada.fases?.length) throw new Aviso('Para un programa por fases manda "fases", cada una con sus semanas.')
    nuevas = entrada.fases.map((f: any, i: number) => {
      const fase: any = faseNueva(i + 1, f)
      fase.weekData = f.semanas.map((w: any, j: number) => ({ ...semanaNueva(j + 1, w), days: diasDesde(w.sesiones, repertorio, rev, `${f.nombre} · semana ${j + 1} · `, opciones) }))
      return fase
    })
  }
  return { nuevas }
}

export function herramientasDelCoach(server: McpServer, quien: Quien) {
  const esMaster = quien.rol === 'master'
  const p = palabrasDe(quien)
  /* Para ESCRIBIR, cada quien cambia solo SU programa. El master es el único que
     elige (con `de`); para los demás el argumento ni existe, así no hay a quién
     pedirle "cambia el de mi fisio". */
  const PARAM_DE = esMaster
    ? { de: z.string().optional().describe('De qué profesional es el programa que se cambia: su nombre, "coach" o "fisio". Sin esto, el del coach principal.') }
    : {}

  /* ================================================================ */
  /* LEER                                                               */
  /* ================================================================ */

  server.registerTool('listar_atletas', {
    title: 'Listar mis atletas',
    description: esMaster
      ? 'Todos los atletas de Training Lab, con su coach (y su equipo, si tiene), su plan, en qué va cada uno, cuándo abrió la app por última vez y cuántas sesiones hizo en los últimos 7 días. Marca los que aún no activan su cuenta.'
      : 'Tus atletas —los que atiendes como coach principal y los que te sumaron a su equipo—, con SU plan (el tuyo), en qué va cada uno, con quién más va (coach, fisio…), cuándo abrió la app por última vez y cuántas sesiones hizo en los últimos 7 días. Marca los que aún no activan su cuenta, los que ya diste de alta y las invitaciones a un equipo que esperan respuesta.',
    inputSchema: { incluir_desactivados: z.boolean().optional().describe('También los desactivados. No, si no se dice.') },
    annotations: SOLO_LEER,
  }, seguro(async ({ incluir_desactivados }: any) => {
    const db = quien.db
    const [perfiles, planes, estados, invitaciones, coaches, equipos, misFilas] = await Promise.all([
      db.from('profiles').select('id, username, full_name, coach_id, is_active, created_at, alta_en').eq('role', 'user').order('full_name'),
      db.from('plans').select('user_id, title, data, profesional_id').eq('status', 'active'),
      db.from('user_app_state').select('user_id, updated_at, data'),
      db.from('invitaciones').select('atleta_id').is('usada_en', null).not('atleta_id', 'is', null),
      esMaster ? db.from('profiles').select('id, username, full_name').eq('role', 'admin') : Promise.resolve({ data: [] }),
      db.rpc('equipos_de_mis_atletas'),
      db.from('equipo').select('atleta_id, estado, alta_en, nombre_atleta').eq('profesional_id', quien.id),
    ])
    if (perfiles.error) throw new Error(perfiles.error.message)
    if (equipos.error) throw new Error(equipos.error.message)
    // Un atleta puede tener un plan por profesional: cada quien ve el SUYO (el del principal, si es su coach o es el master).
    const planDeId = new Map((planes.data ?? []).map((pl: any) => [`${pl.user_id}|${pl.profesional_id ?? ''}`, pl]))
    const estadoDeId = new Map((estados.data ?? []).map((s: any) => [s.user_id, s]))
    const pendientes = new Set((invitaciones.data ?? []).map((i: any) => i.atleta_id))
    const coachDeId = new Map((coaches.data ?? []).map((c: any) => [c.id, c.full_name || c.username]))
    const conAcceso = await conAccesoIA(quien, (perfiles.data ?? []).map((a: any) => a.id))
    const hoy = fechaDelAtleta()
    const hace7 = Date.now() - 7 * 86400000
    const filasDe = (id: string) => (equipos.data ?? []).filter((e: any) => e.atleta_id === id)
    const miFilaDe = (id: string) => (misFilas.data ?? []).find((e: any) => e.atleta_id === id && e.estado === 'activo')

    const atletas = (perfiles.data ?? [])
      .filter((a: any) => incluir_desactivados || a.is_active)
      .map((a: any) => {
        const miPrograma = miProgramaCon(quien, a)
        const plan = planDeId.get(`${a.id}|${miPrograma ?? ''}`) as Plan | undefined
        const estado = (estadoDeId.get(a.id) as any)?.data ?? {}
        let vaEn = null
        if (plan) {
          const aqui = dondeVa(fasesDe(plan), tipoDePlan(plan), estado[claveDeRegistro('wr:cursor', miPrograma)], hoy.date)
          const fase = fasesDe(plan).find((f) => f.id === aqui?.faseId)
          vaEn = aqui ? `${fase?.name ?? ''} · semana ${aqui.semana}` : null
        }
        const hechas7 = Object.values(estado[claveDeRegistro('wr:sessions', miPrograma)] ?? {})
          .filter((s: any) => s?.completed && s.completedAt && Date.parse(s.completedAt) >= hace7).length
        // Con quién más va: «fisio · Juan», «coach · Beto» (y si aún no acepta, se dice).
        const con = filasDe(a.id).map((e: any) =>
          `${rolDeOficio(e.otro_oficio)} · ${nombreCorto(e.otro_nombre) || e.otro_usuario}${e.estado === 'pendiente' ? ' (invitado; aún no acepta)' : ''}`)
        const alta = miPrograma === null ? a.alta_en : miFilaDe(a.id)?.alta_en
        return {
          nombre: a.full_name || a.username,
          usuario: a.username,
          estado: !a.is_active ? 'desactivado' : pendientes.has(a.id) ? 'aún no activa su cuenta' : 'activo',
          ...(alta ? { dado_de_alta_el: fechaLarga(alta) } : {}),
          ...(esMaster ? { coach: coachDeId.get(a.coach_id) ?? 'sin coach' } : {}),
          ...(con.length ? { va_tambien_con: con } : {}),
          plan: plan ? plan.title : null,
          ...(vaEn ? { va_en: vaEn } : {}),
          ultima_vez_en_la_app: (estadoDeId.get(a.id) as any)?.updated_at ?? null,
          ...(conAcceso.has(a.id) ? { sesiones_ultimos_7_dias: hechas7 } : { acceso_autorizado: false }),
        }
      })
    // Los que aún no aceptan no se ven (no hay permiso todavía): solo el aviso de que se les invitó.
    const suyos = new Map((perfiles.data ?? []).filter((a: any) => a.coach_id === quien.id).map((a: any) => [a.id, a.full_name || a.username]))
    const esperando = [
      ...(misFilas.data ?? []).filter((e: any) => e.estado === 'pendiente')
        .map((e: any) => `${e.nombre_atleta || 'Alguien'}: te invitó a su equipo; espera a que acepte.`),
      // Solo las que hizo ÉL como coach principal (no las de otro coach en un equipo compartido).
      ...(equipos.data ?? []).filter((e: any) => e.estado === 'pendiente' && suyos.has(e.atleta_id))
        .map((e: any) => `Invitaste a ${e.otro_nombre || e.otro_usuario} al equipo de ${suyos.get(e.atleta_id)}; espera a que acepte.`),
    ]
    const faltan = atletas.some((a: any) => a.acceso_autorizado === false)
    return respuesta({
      total: atletas.length, atletas,
      ...(faltan ? { nota: 'Donde dice "acceso_autorizado": false, el atleta no ha autorizado el acceso con inteligencia artificial a sus datos de salud y entrenos. Puede activarlo en su app, en Mi perfil › Inteligencia artificial.' } : {}),
      ...(esperando.length ? { esperando_que_acepten: esperando } : {}),
    })
  }))

  /* EL ÚLTIMO DIAGNÓSTICO DE APPLE SALUD (26 nov 2026; docs/sql/2026-11-26-diagnosticos-salud.sql). Solo lo lee el administrador; para cualquier otro
     la tabla contesta vacío y no se dice nada. Si algo falla, tampoco: es un extra. */
  async function ultimoDiagnosticoDeSalud(q: any, atletaId: string) {
    try {
      const { data } = await q.db.from('diagnosticos_salud')
        .select('creado_en,donde,ios,app,reloj_emparejado,escribe,primero,errores')
        .eq('usuario_id', atletaId).order('creado_en', { ascending: false }).limit(1).maybeSingle()
      if (!data) return null
      return {
        cuando: data.creado_en,
        donde: data.donde,
        ios: data.ios,
        ...(data.app ? { app: data.app } : {}),
        reloj_emparejado: data.reloj_emparejado,
        permiso_de_escribir: data.escribe,
        primer_dato_leido: data.primero,
        ...(data.errores ? { errores: data.errores } : {}),
      }
    } catch {
      return null
    }
  }

  server.registerTool('ver_atleta', {
    title: 'Ver un atleta',
    description: 'Todo de un atleta: su plan y en qué va, la sesión de HOY completa (ejercicio por ejercicio, con lo que ya anotó), sus últimas sesiones hechas con lo que anotó, su bienestar de los últimos días, sus 1RM, si aún no activa su cuenta, su link de invitación y, solo para el administrador, el último diagnóstico de conectar Apple Salud. Si el atleta tiene un equipo de profesionales (su coach y otros, como un fisio), da los programas de todos juntos, cada uno con de quién es, y quién está en su equipo; con "de", solo el de uno. Nunca trae notas de consulta.',
    inputSchema: { atleta: ATLETA, de: DE_LEER },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, de }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const [{ miembros, elegidos, estado, rotular, acceso }, invitacion, salud] = await Promise.all([
      programasDeAtleta(quien, persona, de),
      quien.db.from('invitaciones').select('token').eq('atleta_id', persona.id).is('usada_en', null).maybeSingle(),
      ultimoDiagnosticoDeSalud(quien, persona.id),
    ])
    const hoy = fechaDelAtleta()
    const ultimasDe = (pr: Programa) => Object.entries(registrosDe(estado, pr))
      .filter(([, s]: any) => s?.completed)
      .sort(([, a]: any, [, b]: any) => String(b.completedAt ?? '').localeCompare(String(a.completedAt ?? '')))
      .slice(0, 5)
      .map(([llave, s]: any) => ({ ...diaDeLlave(pr.plan, llave), hecha_el: s.completedAt ?? null, ...(s.notes ? { notas: s.notes } : {}) }))
    const resumenDe = (pr: Programa) => (pr.plan ? resumenDelPlan(pr.plan, cursorDe(estado, pr), hoy.date, cambiosDelPrograma(estado, pr)) : null)
    /* La sesión de HOY completa (la misma cuenta que ver_dia_de_atleta sin argumentos), para no tener que
       pedirla aparte: ejercicio por ejercicio y con lo que ya anotó. Sin sesión hoy, lo dice. */
    const hoyDe = (pr: Programa) => {
      if (!pr.plan) return null
      try {
        const u = ubicarDia(pr.plan, cursorDe(estado, pr), {}, diasDe(estado, pr))
        if (!u.sesiones.length) return { dia: NOMBRE_DIA[u.dia], mensaje: 'Hoy no le toca sesión.', ...loQueSeFue(u) }
        const registros = registrosDe(estado, pr)
        return u.sesiones.map((s) => ({ ...comoMovida(s), ...diaDelAtleta(s, registros[s.id], acceso) }))
      } catch (e) {
        if (e instanceof Aviso) return null
        throw e
      }
    }
    const base = {
      nombre: nombreDe(persona),
      usuario: persona.username,
      cuenta: !persona.is_active ? 'desactivada' : invitacion.data ? 'aún no la activa' : 'activa',
      ...(invitacion.data ? { link_de_invitacion: `${APP_URL}/?invitacion=${encodeURIComponent(invitacion.data.token)}` } : {}),
      unidad_de_peso: persona.unidad_peso === 'lb' ? 'lb' : 'kg',
      // Solo el administrador lo ve (la regla de la tabla): el último intento de conectar Apple Salud.
      ...(salud && acceso ? { diagnostico_salud: salud } : {}),
    }
    const compartido = !acceso ? { acceso_autorizado: false, salud_y_entrenos: mensajeSinAcceso(nombreDe(persona)) } : {
      bienestar_reciente: Object.entries(estado['wr:wellness'] ?? {}).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 7)
        .map(([fecha, v]: any) => ({ fecha, ...v })),
      un_rm_kg: estado['wr:onerm'] ?? {},
    }
    if (!rotular && elegidos.length <= 1) {
      // Sin equipo, exactamente como siempre.
      const pr = elegidos[0] ?? SIN_PROGRAMA
      return respuesta({ ...base, plan: resumenDe(pr), hoy: hoyDe(pr), ...(acceso ? { ultimas_sesiones_hechas: ultimasDe(pr) } : {}), ...compartido })
    }
    return respuesta({
      ...base,
      equipo_de_profesionales: miembros.map((m: Miembro) => ({
        nombre: m.nombre,
        rol: m.rol,
        ...(m.esPrincipal ? { es: 'coach principal' } : {}),
        ...(m.estado === 'pendiente' ? { estado: 'invitado; aún no acepta' } : {}),
        ...(m.altaEn ? { dado_de_alta_el: fechaLarga(m.altaEn) } : {}),
      })),
      programas: elegidos.map((pr) => ({
        de: pr.de,
        ...(pr.altaEn ? { dado_de_alta_el: fechaLarga(pr.altaEn) } : {}),
        plan: resumenDe(pr),
        hoy: hoyDe(pr),
        ...(acceso ? { ultimas_sesiones_hechas: ultimasDe(pr) } : {}),
      })),
      ...compartido,
    })
  }))

  server.registerTool('ver_plan_de_atleta', {
    title: 'Ver el plan de un atleta',
    description: 'El plan de un atleta. Sin fase: el resumen (fases, semanas, qué sesión hay cada día y dónde va). Con fase y semana: el detalle completo de esa semana, ejercicio por ejercicio, listo para editarlo. Sirve para revisarlo antes de cambiarlo. Si el atleta tiene un equipo de profesionales (su coach y otros, como un fisio), el resumen trae el programa de cada uno, con de quién es; el detalle es de UN programa: el tuyo, o el que pidas con "de".',
    inputSchema: {
      atleta: ATLETA,
      fase: FASE,
      semana: z.coerce.number().optional().describe('Número de semana. Si hay fase y no semana, la primera.'),
      de: DE_LEER,
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, fase, semana, de }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const { programas, elegidos, estado, rotular } = await programasDeAtleta(quien, persona, de)
    /* Sin plan no es un error (1 dic 2026): ChatGPT leyó el aviso de «todavía no tiene plan» como «esa consulta devolvió un error» cuando Andrés acababa de
       vaciar su plan a propósito. Ahora es una respuesta normal. */
    if (!programas.length) return respuesta({ atleta: nombreDe(persona), tiene_plan: false, mensaje: `${nombreDe(persona)} ${p('todavía no tiene plan')}. Puedes crearle uno con crear_plan, o darle uno de Mis planes con asignar_de_mis_planes.` })
    const hoy = fechaDelAtleta()
    const resumenCompleto = (pr: Programa) => ({
      ...(rotular ? { de: pr.de } : {}),
      ...resumenDelPlan(pr.plan, cursorDe(estado, pr), hoy.date, cambiosDelPrograma(estado, pr)),
      semanas_por_fase: fasesDe(pr.plan).map((f) => ({
        fase: f.name,
        semanas: (f.weekData ?? []).map((w: any) => ({
          semana: w.num,
          ...(w.label ? { nombre: w.label } : {}),
          ...(w.load ? { carga: w.load } : {}),
          dias: describirSemana(w).map((d: any) => `${d.dia} ${d.sesion}`),
        })),
      })),
    })
    if (fase == null && semana == null && (elegidos.length > 1 || tipoDePlan(elegidos[0].plan) !== 'weekly')) {
      if (elegidos.length === 1) return respuesta({ atleta: nombreDe(persona), ...resumenCompleto(elegidos[0]) })
      return respuesta({ atleta: nombreDe(persona), programas: elegidos.map(resumenCompleto) })
    }
    // El detalle es de UN programa.
    const pr = programaParaLeer(quien, persona, programas, de)
    const fases = fasesDe(pr.plan)
    const fIdx = buscarFase(pr.plan, fase)
    const f = fases[fIdx]
    const sIdx = semana != null ? buscarSemana(f, semana) : 0
    const w = f.weekData[sIdx]
    return respuesta({
      atleta: nombreDe(persona),
      ...(rotular ? { de: pr.de } : {}),
      plan: pr.plan.title,
      fase: { n: fIdx + 1, nombre: f.name, subtitulo: f.fullName || undefined, enfoque: f.focus || undefined, objetivo: f.objective || undefined, color: f.color },
      semana: { num: w.num, nombre: w.label || undefined, carga: w.load || undefined },
      semanas_de_la_fase: f.weekData.map((x: any) => x.num),
      dias: (w.days ?? []).map((_: any, i: number) => describirDia(f, w, i)),
    })
  }))

  server.registerTool('ver_dia_de_atleta', {
    title: 'Ver el día de un atleta',
    description: 'La sesión de un atleta en un día, con lo que anotó (pesos y lo que hizo) y si la marcó como hecha. Sin fecha ni día, la de HOY con la misma cuenta que su app. Si el atleta tiene un equipo de profesionales (su coach y otros, como un fisio), trae las sesiones de todos, cada una con de quién es; con "de", solo las de uno. Si el atleta pasó una sesión a otro día («Cambiar de día» en su app), sale en su día nuevo con "movida" (de qué día era), y el día que dejó lo dice en "cambiadas_de_dia".',
    inputSchema: {
      atleta: ATLETA,
      fecha: z.string().optional().describe('AAAA-MM-DD'),
      fase: FASE,
      semana: z.coerce.number().optional(),
      dia: z.string().optional().describe('lunes … domingo'),
      de: DE_LEER,
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, de, ...args }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const { programas, elegidos, estado, rotular, acceso } = await programasDeAtleta(quien, persona, de)
    if (!programas.length) throw new Aviso(`${nombreDe(persona)} ${p('todavía no tiene plan')}. Puedes crearle uno con crear_plan.`)
    const ubicados = ubicarEnTodos(elegidos, estado, args)
    const conSesion = ubicados.filter((x) => x.u.sesiones.length)
    const { u: primero } = ubicados[0]
    if (!conSesion.length) {
      return respuesta({ atleta: nombreDe(persona), fecha: primero.fecha.texto, mensaje: `Ese día (${NOMBRE_DIA[primero.dia]}) no tiene sesión.`, ...loQueSeFue({ seFueron: ubicados.flatMap((x) => x.u.seFueron) }) })
    }
    return respuesta({
      atleta: nombreDe(persona),
      fecha: primero.fecha.texto,
      sesiones: conSesion.flatMap(({ pr, u, registros }) => u.sesiones.map((s) => {
        const d = { ...comoMovida(s), ...diaDelAtleta(s, registros[s.id], acceso) }
        return rotular ? { de: pr.de, ...d } : d
      })),
      ...(acceso ? {} : { acceso_autorizado: false, lo_que_anoto: mensajeSinAcceso(nombreDe(persona)) }),
    })
  }))

  server.registerTool('ver_registros_de_atleta', {
    title: 'Ver los registros de un atleta',
    description: 'Lo que un atleta ha anotado. Con "ejercicio": todos sus pesos en ese ejercicio, en orden, para ver su progreso. Sin "ejercicio": sus últimas sesiones hechas con lo anotado en cada ejercicio. Si el atleta tiene un equipo de profesionales (su coach y otros, como un fisio), junta lo de todos los programas, con de quién es cada cosa; con "de", solo un programa.',
    inputSchema: {
      atleta: ATLETA,
      ejercicio: z.string().optional().describe('Nombre del ejercicio tal como está en su plan.'),
      ultimas: z.coerce.number().min(1).max(40).optional().describe('Cuántas sesiones. 10 si no se dice.'),
      de: DE_LEER,
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, ejercicio, ultimas, de }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const { elegidos, estado, rotular, acceso } = await programasDeAtleta(quien, persona, de)
    if (!acceso) return respuesta(sinAcceso(persona))
    // Quien aún no tiene plan puede tener registros: se leen en las claves de siempre.
    const lista = elegidos.length ? elegidos : [SIN_PROGRAMA]
    const u = quien.unidad
    const rotula = (pr: Programa) => (rotular ? { de: pr.de } : {})
    if (ejercicio) {
      const encontrados = lista
        .map((pr) => ({ pr, hist: historialDePeso(fasesDe(pr.plan), registrosDe(estado, pr), ejercicio, tipoDePlan(pr.plan)) as any[] }))
        .filter((x) => x.hist.length)
      if (!encontrados.length) throw new Aviso(`${nombreDe(persona)} no tiene pesos anotados en "${ejercicio}".`)
      const detalle = ({ pr, hist }: (typeof encontrados)[number]) => ({
        ...rotula(pr),
        registros: hist.map((h: any) => ({ peso: desdeKilos(h.kilos, u), cuando: h.cuando, donde: h.donde })),
      })
      if (encontrados.length === 1) return respuesta({ atleta: nombreDe(persona), ejercicio, unidad: u, ...detalle(encontrados[0]) })
      return respuesta({ atleta: nombreDe(persona), ejercicio, unidad: u, por_programa: encontrados.map(detalle) })
    }
    const sesiones = lista
      .flatMap((pr) => Object.entries(registrosDe(estado, pr)).map(([llave, s]: any) => ({ pr, llave, s })))
      .filter(({ s }) => s?.completed || Object.keys(s?.exercises ?? {}).length)
      .sort((a, b) => String(b.s.completedAt ?? '').localeCompare(String(a.s.completedAt ?? '')))
      .slice(0, ultimas ?? 10)
      .map(({ pr, llave, s }) => {
        const plan = pr.plan
        const donde = diaDeLlave(plan, llave) as any
        const dia = (() => {
          const m = /^(.+)-w(\d+)-d(\d+)$/.exec(llave) ?? /^wk-.+-d(\d+)$/.exec(llave)
          if (!m || !plan) return null
          const fases = fasesDe(plan)
          if (llave.startsWith('wk-')) return { semana: fases[0]?.weekData?.[0], idx: Number(m[1]) }
          const f = fases.find((x) => x.id === m[1])
          return { semana: f?.weekData?.find((w: any) => w.num === Number(m[2])), idx: Number(m[3]) }
        })()
        const nombres: Record<string, string> = {}
        if (dia?.semana?.days?.[dia.idx]) {
          const d = dia.semana.days[dia.idx]
          ;(d.exercises ?? []).forEach((e: any, i: number) => { nombres[`${i}`] = e.name })
        }
        return {
          ...rotula(pr),
          ...donde,
          hecha: !!s.completed,
          ...(s.completedAt ? { hecha_el: s.completedAt } : {}),
          anotado: Object.entries(s.exercises ?? {}).map(([k, v]: any) => ({
            ejercicio: nombres[k] ?? `#${k}`,
            ...(v.weight ? { peso: `${desdeKilos(Number(v.weight), u)} ${u}` } : {}),
            ...(v.repsHechas ? { hecho: v.repsHechas } : {}),
          })),
          ...(s.notes ? { notas: s.notes } : {}),
        }
      })
    return respuesta({ atleta: nombreDe(persona), sesiones })
  }))

  server.registerTool('ver_catalogos', {
    title: 'Ver categorías, Disciplinas y tipos de sesión',
    description: 'Tus catálogos: las categorías de ejercicio, los grupos musculares, el equipo del ejercicio que más se usa, las DISCIPLINAS (qué arma cada una; sirve para elegir la de una sesión o de un ejercicio) y los TIPOS DE SESIÓN (la etiqueta de color del calendario). Lo guardado (programas, rutinas, workouts, clases) está en ver_mis_planes.',
    inputSchema: {},
    annotations: SOLO_LEER,
  }, seguro(async () => {
    const { data: masterId } = await quien.db.rpc('master_id')
    const [cats, tipos, grupos, repertorio, estadoCoach] = await Promise.all([
      quien.db.from('exercise_categories').select('id, name, created_by').order('sort_order'),
      quien.db.from('session_types').select('nombre, color').eq('coach_id', quien.id).order('nombre'),
      gruposMusculares(),
      repertorioVisible(quien),
      estadoDe(quien, quien.id),
    ])
    // Quien ve las categorías de todos (el dueño) necesita saber de quién es cada una (p80).
    const ajenas = [...new Set((cats.data ?? []).map((c: any) => c.created_by).filter((id: string | null) => id && id !== quien.id && id !== masterId))] as string[]
    const nombresDe = new Map<string, string>()
    if (esMaster && ajenas.length) {
      const { data: perfiles } = await quien.db.from('profiles').select('id, full_name, username').in('id', ajenas)
      for (const x of perfiles ?? []) nombresDe.set(x.id, x.full_name || x.username)
    }
    return respuesta({
      categorias: (cats.data ?? [])
        .filter((c: any) => esMaster || !c.created_by || c.created_by === masterId || c.created_by === quien.id)
        .map((c: any) => ({ nombre: c.name, propia: c.created_by === quien.id, ...(esMaster && nombresDe.has(c.created_by) ? { de: nombresDe.get(c.created_by) } : {}) })),
      grupos_musculares: grupos,
      equipo_del_ejercicio_mas_usado: equiposMasUsados(repertorio),
      disciplinas: GUIA_DE_DISCIPLINAS,
      que_es_cada_cosa: DISCIPLINA_VS_TIPO,
      tipos_de_sesion_propios: tipos.data ?? [],
      // Los que el coach quitó en la app (`ui:tipos-quitados`) ya no se ofrecen; «OFF» no se quita nunca (p81).
      // Los que editó (`ui:tipos-editados`, 3 dic 2026: «Gym» → «Pesas») se enseñan con SU nombre, como en su editor.
      tipos_de_sesion_de_la_app: Object.entries(CAT_COLORS as Record<string, { label: string }>)
        .filter(([slug]) => slug === 'off' || !(Array.isArray(estadoCoach['ui:tipos-quitados']) ? estadoCoach['ui:tipos-quitados'] : []).includes(slug))
        .map(([slug, v]) => {
          const editado = (estadoCoach['ui:tipos-editados'] as Record<string, { nombre?: string }> | undefined)?.[slug]
          return slug !== 'off' && editado?.nombre ? editado.nombre : v.label
        }),
    })
  }))

  server.registerTool('ver_invitaciones_pendientes', {
    title: 'Ver invitaciones pendientes',
    description: 'Los atletas que agregaste y todavía no activan su cuenta, con su link de invitación para volver a mandárselo.',
    inputSchema: {},
    annotations: SOLO_LEER,
  }, seguro(async () => {
    const { data, error } = await quien.db
      .from('invitaciones').select('token, atleta_id, creada_en, nombre, apellido')
      .is('usada_en', null).not('atleta_id', 'is', null).order('creada_en', { ascending: false })
    if (error) throw new Error(error.message)
    return respuesta({
      pendientes: (data ?? []).map((i: any) => ({
        nombre: [i.nombre, i.apellido].filter(Boolean).join(' '),
        creada_el: i.creada_en,
        link: `${APP_URL}/?invitacion=${encodeURIComponent(i.token)}`,
      })),
    })
  }))

  server.registerTool('ver_historial_del_plan', {
    title: 'Ver el historial de cambios de un plan',
    description: 'Las versiones anteriores del plan de un atleta (el tuyo, si tiene un equipo de profesionales): cuándo cambió, quién lo cambió y si fue desde una IA. Cada una se puede recuperar con deshacer_cambio_del_plan.',
    inputSchema: { atleta: ATLETA, ...PARAM_DE },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, de }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const { profesionalId } = await programaQueEdito(quien, persona, de)
    const versiones = quien.db
      .from('plan_versiones').select('id, title, creada_en, cambiada_por, cliente_ia, motivo')
      .eq('user_id', persona.id)
    const { data, error } = await (profesionalId ? versiones.eq('profesional_id', profesionalId) : versiones.is('profesional_id', null))
      .order('creada_en', { ascending: false }).limit(20)
    if (error) throw new Error(error.message)
    const ids = [...new Set((data ?? []).map((v: any) => v.cambiada_por).filter(Boolean))]
    const { data: gente } = ids.length ? await quien.db.from('profiles').select('id, full_name, username').in('id', ids) : { data: [] }
    const nombreDeId = new Map((gente ?? []).map((g: any) => [g.id, g.full_name || g.username]))
    return respuesta({
      atleta: nombreDe(persona),
      versiones: (data ?? []).map((v: any) => ({
        version: v.id,
        es_como_estaba_antes_de: v.motivo === 'borrado' ? 'que se borrara el plan' : v.motivo === 'restauracion' ? 'regresar a una versión anterior' : 'un cambio',
        cuando: v.creada_en,
        cambio_hecho_por: nombreDeId.get(v.cambiada_por) ?? 'desconocido',
        ...(v.cliente_ia ? { desde_la_ia: v.cliente_ia } : {}),
        titulo: v.title,
      })),
    })
  }))

  /* ================================================================ */
  /* ESCRIBIR PLANES                                                    */
  /* ================================================================ */

  server.registerTool('crear_plan', {
    title: 'Crear el plan de un atleta',
    description: 'Crea el plan de un atleta. Dos tipos: "rutina" (una semana que se repite siempre; manda "sesiones") o "fases" (manda "fases", cada una con sus semanas y cada semana con sus sesiones). Cada sesión lleva su día. Para semanas iguales, agregar_semanas con copiar_de repite la primera. Si el atleta ya tiene plan, falla, salvo con reemplazar: true (el plan anterior queda en el historial y se puede recuperar). EN DOS PASOS: la primera llamada NO guarda: te devuelve, TODO JUNTO, las dudas que bloquean (ejercicios que no están en el catálogo) o, si no hay, la VISTA PREVIA (semana por semana, supuestos y así lo verá el atleta). La misma llamada con confirmado: true lo hace. Si el plan sale de un documento (un PDF), NO revises ejercicio por ejercicio en varias rondas: compara una vez con ver_nombres_del_repertorio, arma el plan completo y llama aquí; las dudas que queden vuelven todas en un solo mensaje. Cada ejercicio va con su nombre EXACTO del catálogo. La cantidad que falte (3 × 10), «por lado» y las biseries se suponen y vuelven en "supuestos". Running, Cycling, Swimming, Triatlón, Híbrido y Deporte van con "disciplina" y "piezas" / "sets" / "deporte" en palabras; la respuesta trae "asi_lo_vera_el_atleta".',
    inputSchema: {
      atleta: ATLETA,
      titulo: z.string().describe('Título del plan.'),
      tipo: z.enum(['rutina', 'fases']),
      sesiones: z.array(SESION_CON_DIA).optional().describe('Solo para "rutina": las sesiones de la semana que se repite.'),
      fases: FASES,
      reemplazar: z.boolean().optional().describe('true para reemplazar el plan que ya tiene.'),
      confirmado: z.boolean().optional().describe('true = la persona ya vio la vista previa (la primera respuesta) y dijo que sí. Sin esto no se guarda nada.'),
      sin_ficha_ok: SIN_FICHA_OK,
      sin_cantidad_ok: SIN_CANTIDAD_OK,
      estructura_ok: ESTRUCTURA_OK,
      decide_tu: DECIDE_TU,
      ...PARAM_DE,
    },
    annotations: { ...ESCRIBE, destructiveHint: true },
  }, seguro(async ({ atleta, titulo, tipo, sesiones, fases, reemplazar, confirmado, sin_ficha_ok, sin_cantidad_ok, estructura_ok, decide_tu, de }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const repertorio = await repertorioVisible(quien)
    const rev = nuevaRevision()
    const { nuevas } = armarFasesDeLaIA({ tipo, sesiones, fases }, repertorio, rev, { decideTu: decide_tu === true, etiquetas: await etiquetasDelCoach(quien) })
    const kind = tipo === 'rutina' ? 'weekly' : 'periodized'
    // El programa de ESTA persona con este atleta: su coach principal, el principal; un profesional del equipo, el suyo.
    const { plan: existente, profesionalId, de: deProfesional } = await planQueEdito(quien, persona, de)
    if (existente && !reemplazar) {
      throw new Aviso(`${nombreDe(persona)} ya tiene ${profesionalId ? (profesionalId === quien.id ? 'un programa tuyo' : `un programa de ${deProfesional}`) : p('el plan')} "${existente.title}". Para reemplazarlo manda reemplazar: true (el anterior queda en el historial). Para cambiar partes, usa editar_dia, agregar_semanas, etc.`)
    }
    // Lo que falta no se guarda en silencio: se le pregunta a la persona, todo junto (ver `preguntas.ts`). Al reemplazar, lo que ya tenía el plan anterior no se vuelve a discutir.
    const aceptado = exigirRespuestas({
      revision: rev,
      catalogo: repertorio,
      plan: existente ? { nombres: nombresDeEjercicios(existente), firmas: firmasDeGrupos(existente) } : null,
      respuestas: { sin_ficha_ok, sin_cantidad_ok, estructura_ok },
    })
    // Sin dudas que bloqueen: antes de guardar, la vista previa y el sí de la persona (1 dic 2026).
    if (confirmado !== true) {
      return respuesta({
        guardado: false,
        motivo: 'falta_confirmacion',
        atleta: nombreDe(persona),
        plan: titulo,
        ...vistaPreviaDelPlan({ kind, phases: normalizar(nuevas) }),
        ...(existente ? { reemplazaria: `Su plan actual "${existente.title}" (quedaría en el historial).` } : {}),
        ...avisosDeRespuestas(aceptado),
        ...lineasDeRevision(rev),
        pista: 'No se guardó nada. Enséñale a la persona la semana por semana, los supuestos (en una línea) y cómo lo verá el atleta. Si dice que sí, vuelve a llamar con lo mismo y confirmado: true.',
      })
    }
    if (existente) {
      const { data, error } = await quien.db.from('plans')
        .update({
          title: titulo,
          /* Reemplazar el plan cambia lo que se entrena, no la foto que el coach le puso: esa se queda. («Ciencia» ya no existe
             desde el 26 oct 2026: la del plan viejo queda en el historial.) */
          data: {
            kind, phases: normalizar(nuevas),
            ...(existente.data?.foto ? { foto: existente.data.foto } : {}),
          },
          updated_at: new Date().toISOString(),
        })
        .eq('id', existente.id).select('id').maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) throw new Aviso('No tienes permiso para cambiar el plan de esta persona.')
    } else {
      const { error } = await quien.db.from('plans').insert({
        user_id: persona.id,
        // null = el del coach principal; si no, el programa de este profesional del equipo.
        profesional_id: profesionalId,
        title: titulo,
        status: 'active',
        data: { kind, phases: normalizar(nuevas) },
        created_by: quien.id,
      })
      if (error) {
        if (/row-level security|permission/i.test(error.message)) throw new Aviso(`No puedes crearle ${p('plan')} a ${nombreDe(persona)}: ${p('no es tu atleta')}.`)
        throw new Error(error.message)
      }
    }
    const semanas = nuevas.reduce((s, f) => s + f.weekData.length, 0)
    return respuesta({
      listo: true,
      atleta: nombreDe(persona),
      ...(profesionalId ? { programa: deProfesional } : {}),
      plan: titulo,
      tipo: tipo === 'rutina' ? 'rutina que se repite' : `${nuevas.length} fase(s), ${semanas} semana(s)`,
      ...(existente ? { reemplazo: `El plan anterior "${existente.title}" quedó en el historial.` } : {}),
      ...avisosDeRespuestas(aceptado),
      ...lineasDeRevision(rev),
      mensaje: `Ya lo ve ${nombreDe(persona)} en su app.`,
    })
  }))

  server.registerTool('editar_dia', {
    title: 'Cambiar las sesiones de un día',
    description: 'Reemplaza TODAS las sesiones de un día de la semana, en una semana de una fase, por las que mandes. Para cambiar un solo ejercicio va la sesión completa (como la da ver_plan_de_atleta) con el cambio. "sesiones": [] deja el día sin sesión. En una rutina que se repite no hace falta fase ni semana. Cada ejercicio NUEVO va con su nombre EXACTO del catálogo. Solo frena por un ejercicio que no está en el catálogo (devuelve qué falta saber, todo junto). La cantidad que falte (3 × 10), «por lado» y las biseries se suponen y vuelven en "supuestos". Running, Cycling, Swimming, Triatlón, Híbrido y Deporte van con "disciplina" y "piezas" / "sets" / "deporte" en palabras; la respuesta trae "asi_lo_vera_el_atleta". Lo que ya estaba en el día no se vuelve a preguntar.',
    inputSchema: {
      atleta: ATLETA,
      fase: FASE,
      semana: z.coerce.number().optional().describe('Número de semana. En una rutina no hace falta.'),
      dia: z.string().describe('lunes … domingo'),
      sesiones: z.array(z.object(SESION)).describe('Las sesiones de ese día. Normalmente una; dos si entrena mañana y tarde.'),
      sin_ficha_ok: SIN_FICHA_OK,
      sin_cantidad_ok: SIN_CANTIDAD_OK,
      estructura_ok: ESTRUCTURA_OK,
      decide_tu: DECIDE_TU,
      ...PARAM_DE,
    },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, fase, semana, dia, sesiones, sin_ficha_ok, sin_cantidad_ok, estructura_ok, decide_tu, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    const fases = structuredClone(fasesDe(plan))
    const fIdx = buscarFase(plan, fase)
    const sIdx = buscarSemana(fases[fIdx], tipoDePlan(plan) === 'weekly' ? (semana ?? fases[fIdx].weekData[0]?.num) : semana)
    const clave: Dia = diaDesdeTexto(dia)
    const repertorio = await repertorioVisible(quien)
    const rev = nuevaRevision()
    const etiquetas = await etiquetasDelCoach(quien)
    // La clase en video de una sesión no viaja en lo que manda la IA: se toma de la sesión que ya estaba (la del mismo nombre, o la que ocupaba ese lugar).
    const antes = (fases[fIdx].weekData[sIdx]?.days ?? []).filter((d: any) => d.day === clave)
    const nuevos = sesiones.map((s: any, i: number) => {
      const armado = diaDesdeEntrada(clave, s, repertorio, { decideTu: decide_tu === true, etiquetas })
      const previa = antes.find((d: any) => s.nombre && d.name && mismoTexto(d.name, s.nombre)) ?? antes[i]
      if (claseDe(previa) && s.quitar_clase !== true && s.clase === undefined) (armado.dia as any).clase = structuredClone(previa.clase)
      /* Lo de un editor nuevo (piezas de Running, sets del Híbrido, drills de Deporte, calentamiento) tampoco se pierde si la IA reescribe la
         sesión sin mandarlo (solo el nombre, o el tipo). Si manda ejercicios de Gym, la sesión pasa a ser de Gym: no se deja nada escondido. */
      if (previa && !traeEditorNuevo(s) && !(s.ejercicios ?? []).length) {
        for (const k of CAMPOS_DE_EDITOR) if (previa[k] !== undefined) (armado.dia as any)[k] = structuredClone(previa[k])
        armado.vista = asiLoVera(armado.dia)
      }
      anotarDia(rev, `${NOMBRE_DIA[clave]}${s.nombre ? ` · ${s.nombre}` : ''}`, armado)
      return armado.dia
    })
    // Leer un día y reescribirlo no debe volver a discutir lo que el plan ya tenía; lo nuevo que falte, sí se pregunta, todo junto.
    const aceptado = exigirRespuestas({
      revision: rev,
      catalogo: repertorio,
      plan: { nombres: nombresDeEjercicios(plan), firmas: firmasDeGrupos(plan) },
      respuestas: { sin_ficha_ok, sin_cantidad_ok, estructura_ok },
    })
    const w = fases[fIdx].weekData[sIdx]
    const primero = w.days.findIndex((d: any) => d.day === clave)
    const resto = w.days.filter((d: any) => d.day !== clave)
    const donde = primero < 0 ? resto.length : w.days.slice(0, primero).filter((d: any) => d.day !== clave).length
    w.days = [...resto.slice(0, donde), ...nuevos, ...resto.slice(donde)]
    await guardarFases(quien, plan, fases)
    return respuesta({
      listo: true,
      atleta: nombreDe(persona),
      ...programa,
      cambio: `${fases[fIdx].name} · semana ${w.num} · ${NOMBRE_DIA[clave]}`,
      ahora: nuevos.length ? nuevos.map((d: any) => `${d.name} (${claseDe(d) ? 'clase en video + ' : ''}${contenidoCorto(d)})`) : 'sin sesión',
      ...avisosDeRespuestas(aceptado),
      ...lineasDeRevision(rev),
      deshacer: 'Si no quedó bien: deshacer_cambio_del_plan.',
    })
  }))

  server.registerTool('copiar_semana', {
    title: 'Copiar una semana a otras',
    description: 'Copia todas las sesiones de una semana a otras semanas de la MISMA fase (las reemplaza). Útil para armar la semana 1 y repetirla.',
    inputSchema: {
      atleta: ATLETA,
      fase: FASE,
      de_semana: z.coerce.number().describe('La semana que se copia.'),
      a_semanas: z.union([z.array(z.coerce.number()), z.literal('todas')]).describe('Las semanas destino, o "todas" las demás de la fase.'),
      ...PARAM_DE,
    },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, fase, de_semana, a_semanas, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    const fases = structuredClone(fasesDe(plan))
    const f = fases[buscarFase(plan, fase)]
    const origen = f.weekData[buscarSemana(f, de_semana)]
    const destinos = a_semanas === 'todas'
      ? f.weekData.filter((w: any) => w.num !== origen.num)
      : a_semanas.map((n: number) => f.weekData[buscarSemana(f, n)])
    destinos.forEach((w: any) => { w.days = structuredClone(origen.days) })
    await guardarFases(quien, plan, fases)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, fase: f.name, copiada: origen.num, a: destinos.map((w: any) => w.num) })
  }))

  server.registerTool('agregar_semanas', {
    title: 'Agregar semanas a una fase',
    description: 'Agrega semanas al final de una fase: vacías, o copiando una que ya existe.',
    inputSchema: {
      atleta: ATLETA,
      fase: FASE,
      cuantas: z.coerce.number().min(1).max(20).optional().describe('1 si no se dice.'),
      copiar_de: z.coerce.number().optional().describe('Número de la semana que se copia en cada una.'),
      nombre: z.string().optional(),
      carga: z.string().optional(),
      ...PARAM_DE,
    },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, fase, cuantas, copiar_de, nombre, carga, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    if (tipoDePlan(plan) === 'weekly') throw new Aviso('Una rutina que se repite tiene una sola semana. Para tener varias hay que pasarla a programa por fases en la app.')
    const fases = structuredClone(fasesDe(plan))
    const f = fases[buscarFase(plan, fase)]
    const molde = copiar_de != null ? f.weekData[buscarSemana(f, copiar_de)] : null
    const nuevas: number[] = []
    for (let i = 0; i < (cuantas ?? 1); i++) {
      const num = siguienteNumSemana(f)
      f.weekData.push({
        ...semanaNueva(num, { nombre, carga }),
        ...(molde && !nombre ? { label: molde.label } : {}),
        ...(molde && !carga ? { load: molde.load } : {}),
        days: molde ? structuredClone(molde.days) : [],
      })
      nuevas.push(num)
    }
    await guardarFases(quien, plan, fases)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, fase: f.name, semanas_nuevas: nuevas, ...(molde ? { copia_de: molde.num } : {}) })
  }))

  server.registerTool('editar_semana', {
    title: 'Nombre y carga de una semana',
    description: 'Cambia el nombre (título) y la carga de una semana. No toca sus sesiones.',
    inputSchema: {
      atleta: ATLETA,
      fase: FASE,
      semana: z.coerce.number(),
      nombre: z.string().optional().describe('Título de la semana. "" lo quita.'),
      carga: z.string().optional().describe('Ej.: "4×10 al 65% · RIR 3". "" la quita.'),
      ...PARAM_DE,
    },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, fase, semana, nombre, carga, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    const fases = structuredClone(fasesDe(plan))
    const f = fases[buscarFase(plan, fase)]
    const w = f.weekData[buscarSemana(f, semana)]
    if (nombre !== undefined) w.label = nombre
    if (carga !== undefined) w.load = carga
    await guardarFases(quien, plan, fases)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, fase: f.name, semana: w.num, nombre: w.label, carga: w.load })
  }))

  server.registerTool('agregar_fase', {
    title: 'Agregar una fase',
    description: 'Agrega una fase al programa: al final o después de otra. Con semanas vacías, o copiando las semanas de otra fase.',
    inputSchema: {
      atleta: ATLETA,
      nombre: z.string(),
      subtitulo: z.string().optional(),
      enfoque: z.string().optional(),
      objetivo: z.string().optional(),
      color: z.string().optional().describe('Hex, ej. #FFA047. Si no, el siguiente de la paleta.'),
      semanas: z.coerce.number().min(1).max(30).optional().describe('Cuántas semanas vacías. 1 si no se dice.'),
      copiar_semanas_de: z.coerce.string().optional().describe('Fase de la que se copian todas las semanas.'),
      despues_de: z.coerce.string().optional().describe('Fase después de la cual va. Al final si no se dice.'),
      ...PARAM_DE,
    },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, nombre, subtitulo, enfoque, objetivo, color, semanas, copiar_semanas_de, despues_de, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    if (tipoDePlan(plan) === 'weekly') throw new Aviso('Una rutina que se repite no tiene fases. Para tenerlas hay que pasarla a programa por fases en la app.')
    const fases = structuredClone(fasesDe(plan))
    const nueva = faseNueva(siguienteNumFase(fases), { nombre, subtitulo, enfoque, objetivo, color })
    if (copiar_semanas_de != null) {
      nueva.weekData = structuredClone(fases[buscarFase(plan, copiar_semanas_de)].weekData)
    } else {
      nueva.weekData = Array.from({ length: semanas ?? 1 }, (_, i) => semanaNueva(i + 1))
    }
    const pos = despues_de != null ? buscarFase(plan, despues_de) + 1 : fases.length
    fases.splice(pos, 0, nueva)
    await guardarFases(quien, plan, fases)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, fase_nueva: nueva.name, posicion: pos + 1, semanas: nueva.weekData.length })
  }))

  server.registerTool('editar_fase', {
    title: 'Cambiar una fase',
    description: 'Cambia el nombre, subtítulo, enfoque, objetivo o color de una fase, o la mueve de lugar. No toca sus semanas.',
    inputSchema: {
      atleta: ATLETA,
      fase: z.coerce.string(),
      nombre: z.string().optional(),
      subtitulo: z.string().optional(),
      enfoque: z.string().optional(),
      objetivo: z.string().optional(),
      color: z.string().optional(),
      mover_a_posicion: z.coerce.number().min(1).optional().describe('Nueva posición: 1 = primera.'),
      ...PARAM_DE,
    },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, fase, nombre, subtitulo, enfoque, objetivo, color, mover_a_posicion, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    const fases = structuredClone(fasesDe(plan))
    const i = buscarFase(plan, fase)
    const f = fases[i]
    if (nombre !== undefined) f.name = nombre
    if (subtitulo !== undefined) f.fullName = subtitulo
    if (enfoque !== undefined) f.focus = enfoque
    if (objetivo !== undefined) f.objective = objetivo
    if (color !== undefined) f.color = color
    if (mover_a_posicion != null) {
      fases.splice(i, 1)
      fases.splice(Math.min(mover_a_posicion - 1, fases.length), 0, f)
    }
    await guardarFases(quien, plan, fases)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, fase: f.name, posicion: fases.indexOf(f) + 1 })
  }))

  server.registerTool('cambiar_titulo_del_plan', {
    title: 'Cambiar el título del plan',
    description: 'Cambia el título del plan de un atleta.',
    inputSchema: { atleta: ATLETA, titulo: z.string(), ...PARAM_DE },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, titulo, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    await guardarFases(quien, plan, structuredClone(fasesDe(plan)), titulo)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, titulo })
  }))

  server.registerTool('deshacer_cambio_del_plan', {
    title: 'Deshacer un cambio del plan',
    description: 'Regresa el plan de un atleta a como estaba antes del último cambio, o a una versión del historial (ver_historial_del_plan). También recupera un plan borrado. Deshacer también queda en el historial: se puede rehacer.',
    inputSchema: {
      atleta: ATLETA,
      version: z.string().optional().describe('El id de una versión del historial. Si no se da, la más reciente.'),
      ...PARAM_DE,
    },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, version, de }: any) => {
    const persona = await buscarPersona(quien, atleta)
    // Solo versiones del programa de ESTA persona (el suyo; el master, el del principal o el que diga).
    const { profesionalId, de: deProfesional } = await programaQueEdito(quien, persona, de)
    let id = version
    if (!id) {
      const ultima = quien.db.from('plan_versiones').select('id').eq('user_id', persona.id)
      const { data } = await (profesionalId ? ultima.eq('profesional_id', profesionalId) : ultima.is('profesional_id', null))
        .order('creada_en', { ascending: false }).limit(1).maybeSingle()
      if (!data) throw new Aviso(`${p('El plan')} de ${nombreDe(persona)} no tiene cambios anteriores guardados.`)
      id = data.id
    }
    const { data: v } = await quien.db.from('plan_versiones').select('title, creada_en, user_id, profesional_id').eq('id', id).maybeSingle()
    if (!v || v.user_id !== persona.id) throw new Aviso(`Esa versión no es de ${p('este atleta')}.`)
    if ((v.profesional_id ?? null) !== profesionalId) throw new Aviso(`Esa versión es de otro programa de ${nombreDe(persona)}, no del tuyo.`)
    const { error } = await quien.db.rpc('regresar_plan_a_version', { p_version: id })
    if (error) throw new Aviso(error.message)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...(profesionalId ? { programa: deProfesional } : {}), plan: v.title, regreso_a: `como estaba antes del cambio del ${v.creada_en}` })
  }))

  server.registerTool('quitar_semana', {
    title: 'Quitar una semana',
    description: 'Quita una semana de una fase, con todas sus sesiones. Se puede recuperar con deshacer_cambio_del_plan.',
    inputSchema: { atleta: ATLETA, fase: FASE, semana: z.coerce.number(), ...PARAM_DE },
    annotations: BORRA,
  }, seguro(async ({ atleta, fase, semana, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    const fases = structuredClone(fasesDe(plan))
    const f = fases[buscarFase(plan, fase)]
    if (f.weekData.length <= 1) throw new Aviso('Es la única semana de la fase. Para quitar la fase entera usa quitar_fase.')
    const i = buscarSemana(f, semana)
    f.weekData.splice(i, 1)
    await guardarFases(quien, plan, fases)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, fase: f.name, semana_quitada: semana, deshacer: 'deshacer_cambio_del_plan la regresa.' })
  }))

  server.registerTool('quitar_fase', {
    title: 'Quitar una fase',
    description: 'Quita una fase entera del plan, con todas sus semanas y sesiones. Se puede recuperar con deshacer_cambio_del_plan.',
    inputSchema: { atleta: ATLETA, fase: z.coerce.string(), ...PARAM_DE },
    annotations: BORRA,
  }, seguro(async ({ atleta, fase, de }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    const fases = structuredClone(fasesDe(plan))
    if (fases.length <= 1) throw new Aviso('Es la única fase del plan. Para quitar todo usa borrar_plan.')
    const i = buscarFase(plan, fase)
    const [quitada] = fases.splice(i, 1)
    await guardarFases(quien, plan, fases)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, fase_quitada: quitada.name, deshacer: 'deshacer_cambio_del_plan la regresa.' })
  }))

  server.registerTool('borrar_plan', {
    title: 'Borrar el plan de un atleta',
    description: 'Borra el plan activo de un atleta. Sus registros (pesos, sesiones hechas) no se borran. El plan queda en el historial y se puede recuperar con deshacer_cambio_del_plan.',
    inputSchema: { atleta: ATLETA, ...PARAM_DE, confirmado: z.boolean().optional().describe(TEXTO_CONFIRMADO_BORRAR), },
    annotations: BORRA,
  }, seguro(async ({ atleta, de, confirmado }: any) => {
    const { persona, plan, programa } = await planDe(quien, atleta, de)
    const antes = sinConfirmarBorrado(confirmado, `Se borrará el plan "${plan.title}" de ${nombreDe(persona)}. Sus registros (pesos, sesiones hechas) no se borran y el plan queda en el historial (deshacer_cambio_del_plan lo recupera).`)
    if (antes) return antes
    const { data, error } = await quien.db.from('plans').delete().eq('id', plan.id).select('id')
    if (error) throw new Error(error.message)
    if (!data?.length) throw new Aviso(`No tienes permiso para borrar ${p('este plan')}.`)
    return respuesta({ listo: true, atleta: nombreDe(persona), ...programa, plan_borrado: plan.title, recuperar: 'deshacer_cambio_del_plan lo recupera.' })
  }))

  /* LAS «PLANTILLAS» SE QUITARON (1 dic 2026). En la app esa palabra no existe: un día guardado es un WORKOUT y una semana, una RUTINA, en Mis planes. Había
     tres herramientas aparte para lo mismo (guardar_plantilla, aplicar_plantilla, borrar_plantilla); ahora hay un solo camino: guardar_en_mis_planes,
     asignar_de_mis_planes (una rutina con fase/semana va dentro de esa semana) y borrar_de_mis_planes. */

  /* ================================================================ */
  /* ATLETAS                                                            */
  /* ================================================================ */

  server.registerTool('agregar_atleta', {
    title: 'Agregar un atleta',
    description: 'Agrega un atleta con su nombre y apellido (sin correo) y devuelve su link de invitación. Desde ya aparece en tu lista y se le puede armar el plan; él o ella elige su usuario y contraseña al abrir el link. El link no caduca.',
    inputSchema: { nombre: z.string(), apellido: z.string() },
    annotations: ESCRIBE,
  }, seguro(async ({ nombre, apellido }: any) => {
    let r: any
    try {
      r = await llamarFuncion(quien, 'invitar-atleta', { nombre, apellido })
    } catch (e: any) {
      // Solo con los cobros abiertos hay tope (5 atletas gratis a mano, después dos caminos). Se le explica a la persona, no se reintenta.
      if (e?.codigo === 'LIMITE_DE_ATLETAS') {
        return respuesta({
          listo: false,
          sin_lugares: true,
          mensaje: 'Ya agregaste todos tus atletas gratis. Para agregar más hay dos caminos: (1) que compren un programa tuyo (quien compra no cuenta entre tus atletas), o (2) pagar derechos para tener más lugares, desde la app en «Mis atletas» → «Agregar atleta». Cuéntaselo así a la persona; no hay otra forma de agregarlo.',
        })
      }
      throw e
    }
    return respuesta({
      listo: true,
      atleta: r.full_name ?? `${nombre} ${apellido}`,
      link_de_invitacion: `${APP_URL}/?invitacion=${encodeURIComponent(r.token)}`,
      mensaje: 'Mándale este link. Ya puedes armarle su plan aunque todavía no lo abra.',
    })
  }))

  if (!esMaster) {
    server.registerTool('quitar_atleta_de_mi_lista', {
      title: 'Eliminar de mis atletas',
      description: 'Elimina a este atleta de tus atletas: pierde el acceso a tus planes (el que le armaste y los gratis de tu vitrina) y deja de aparecer en tu lista. Su cuenta y su historial se conservan. Se puede recuperar completo desde la app, en «Eliminados», al final de «Mis atletas».',
      inputSchema: { atleta: ATLETA },
      annotations: BORRA,
    }, seguro(async ({ atleta }: any) => {
      const persona = await buscarPersona(quien, atleta)
      const { error } = await quien.db.rpc('quitar_atleta_de_mi_lista', { atleta: persona.id })
      if (error) throw new Aviso(error.message)
      return respuesta({ listo: true, atleta: nombreDe(persona), mensaje: `${nombreDe(persona)} fue eliminado de tus atletas. Su cuenta y su historial se conservan. Para regresarlo: en la app, «Mis atletas» → «Eliminados» → «Recuperar».` })
    }))
  }

  /* ================================================================ */
  /* PAUSAR, REANUDAR Y MOVER EL PLAN (p79, 26 oct 2026)                  */
  /* ================================================================ */

  const CONFIRMA_EQUIPO = z.boolean().optional().describe('true = la persona ya vio lo que va a pasar y dijo que sí. Sin esto no hace nada y devuelve lo que pasaría.')

  /** El puntero del atleta en el programa que ESTA persona cambia, puesto al día igual que la app (`MoverElPlan`). */
  async function punteroDelAtleta(atleta: string, de?: string | null) {
    const persona = await buscarPersona(quien, atleta)
    const r = await planQueEdito(quien, persona, de)
    if (!r.plan) throw new Aviso(`${nombreDe(persona)} todavía no tiene plan${r.profesionalId === null ? '' : r.profesionalId === quien.id ? ' tuyo' : ` de ${r.de}`}.`)
    const fases = fasesDe(r.plan)
    if (tipoDePlan(r.plan) === 'weekly') throw new Aviso('Es una rutina que se repite cada semana: no tiene fases ni semanas donde moverla o pausarla.')
    const estado = await estadoDe(quien, persona.id)
    const clave = claveDeRegistro('wr:cursor', r.profesionalId)
    const guardado = estado[clave]
    const base = reparaCursor(fases, guardado).cursor
    const actual = cursorAlDia(fases, base)
    const dondeEsta = (c: any) => {
      const f = fases.find((x: any) => x.id === c.phaseId)
      return `${f?.name ?? 'su fase'}, semana ${c.weekNum}`
    }
    return { persona, r, fases, clave, actual, dondeEsta }
  }

  const ROL_DE_QUIEN_MUEVE = () => `Tu ${quien.salud ? 'fisio' : 'coach'}`

  async function guardaPuntero(persona: Persona, clave: string, cursor: any, texto: string, detalle: string) {
    const el = new Date().toISOString()
    // `motivo: 'ia'`: queda en el historial de la base (`historial_del_marcador`) que esto lo movió la IA del coach.
    const conAviso = { ...cursor, motivo: 'ia', aviso: { id: el, texto, detalle, de: quien.nombre || null, el } }
    const { error } = await quien.db.rpc('mover_plan_de_atleta', { p_atleta: persona.id, p_clave: clave, p_cursor: conAviso })
    if (error) throw new Aviso(error.message)
  }

  const DE_PROGRAMA = z.string().optional().describe('Solo si el atleta tiene programas de varios profesionales: de cuál (nombre, "coach" o "fisio"). Sin esto, el tuyo.')

  server.registerTool('pausar_plan_de_atleta', {
    title: 'Pausar el plan de un atleta',
    description: 'Pausa el plan de un atleta: se queda en la semana donde va hasta que lo reanudes (no se salta ninguna). El atleta ve «Tu coach pausó tu plan» con un botón Entendido. Sin "confirmado": true no hace nada y te devuelve lo que pasaría.',
    inputSchema: { atleta: ATLETA, de: DE_PROGRAMA, confirmado: CONFIRMA_EQUIPO },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, de, confirmado }: any) => {
    const { persona, clave, actual, dondeEsta } = await punteroDelAtleta(atleta, de)
    if (estaEnPausa(actual)) throw new Aviso(`El plan de ${nombreDe(persona)} ya está en pausa (desde el ${actual.pausa}).`)
    if (confirmado !== true) {
      return respuesta({ hecho: false, motivo: 'falta_confirmacion', va_a_pasar: `Se pausará el plan de ${nombreDe(persona)}: se queda en ${dondeEsta(actual)} hasta que lo reanudes. Verá un aviso «${ROL_DE_QUIEN_MUEVE()} pausó tu plan».`, pista: 'Enséñale esto a la persona. Si dice que sí, vuelve a llamar con confirmado: true.' })
    }
    await guardaPuntero(persona, clave, pausarPlan(actual), `${ROL_DE_QUIEN_MUEVE()} pausó tu plan`, `Se queda en ${dondeEsta(actual)} hasta que lo reanude.`)
    return respuesta({ listo: true, atleta: nombreDe(persona), en_pausa: true, se_queda_en: dondeEsta(actual) })
  }))

  server.registerTool('reanudar_plan_de_atleta', {
    title: 'Reanudar el plan de un atleta',
    description: 'Reanuda el plan pausado de un atleta: sigue desde la misma semana, sin saltarse ninguna. El atleta ve «Tu coach reanudó tu plan». Sin "confirmado": true no hace nada y te devuelve lo que pasaría.',
    inputSchema: { atleta: ATLETA, de: DE_PROGRAMA, confirmado: CONFIRMA_EQUIPO },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, de, confirmado }: any) => {
    const { persona, clave, actual, dondeEsta } = await punteroDelAtleta(atleta, de)
    if (!estaEnPausa(actual)) throw new Aviso(`El plan de ${nombreDe(persona)} no está en pausa.`)
    if (confirmado !== true) {
      return respuesta({ hecho: false, motivo: 'falta_confirmacion', va_a_pasar: `Se reanudará el plan de ${nombreDe(persona)}: sigue en ${dondeEsta(actual)}. Verá un aviso «${ROL_DE_QUIEN_MUEVE()} reanudó tu plan».`, pista: 'Enséñale esto a la persona. Si dice que sí, vuelve a llamar con confirmado: true.' })
    }
    await guardaPuntero(persona, clave, reanudarPlan(actual), `${ROL_DE_QUIEN_MUEVE()} reanudó tu plan`, `Sigues en ${dondeEsta(actual)}.`)
    return respuesta({ listo: true, atleta: nombreDe(persona), en_pausa: false, sigue_en: dondeEsta(actual) })
  }))

  server.registerTool('mover_plan_de_atleta_a', {
    title: 'Mover a un atleta a otra fase y semana de su plan',
    description: 'Cambia DÓNDE VA un atleta en su plan (por ejemplo «se lastimó, regresa una semana»). No cambia lo que hace cada día; el día sale del calendario. Conserva la pausa si la tenía. El atleta ve «Tu coach movió tu plan». Sin "confirmado": true no hace nada y te devuelve lo que pasaría.',
    inputSchema: { atleta: ATLETA, fase: FASE, semana: z.coerce.number().optional().describe('Número de la semana dentro de esa fase.'), de: DE_PROGRAMA, confirmado: CONFIRMA_EQUIPO },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, fase, semana, de, confirmado }: any) => {
    const { persona, r, fases, clave, actual, dondeEsta } = await punteroDelAtleta(atleta, de)
    const f = fases[buscarFase(r.plan!, fase)]
    const w = f.weekData[buscarSemana(f, semana)]
    if (w.bloqueada) throw new Aviso('Esa semana todavía no se abre (es de un plan comprado y la ventana aún no llega).')
    const destino = `${f.name}, semana ${w.num}`
    if (f.id === actual.phaseId && w.num === actual.weekNum) throw new Aviso(`${nombreDe(persona)} ya va en ${destino}.`)
    if (confirmado !== true) {
      return respuesta({ hecho: false, motivo: 'falta_confirmacion', va_a_pasar: `Se moverá a ${nombreDe(persona)} de ${dondeEsta(actual)} a ${destino}. Verá un aviso «${ROL_DE_QUIEN_MUEVE()} movió tu plan».`, pista: 'Enséñale esto a la persona. Si dice que sí, vuelve a llamar con confirmado: true.' })
    }
    await guardaPuntero(persona, clave, moverPlanA(fases, actual, f.id, w.num), `${ROL_DE_QUIEN_MUEVE()} movió tu plan`, `Ahora vas en ${destino}.`)
    return respuesta({ listo: true, atleta: nombreDe(persona), va_en: destino })
  }))

  /* ================================================================ */
  /* EQUIPO Y ALTA (p82, 26 oct 2026)                                    */
  /* ================================================================ */

  server.registerTool('invitar_al_equipo_de_un_atleta', {
    title: 'Invitar a un profesional al equipo de un atleta',
    description: 'Invita a otro profesional (un fisio, un nutriólogo, otro coach…) al equipo de un atleta TUYO. Queda PENDIENTE hasta que el profesional acepta; el atleta lo ve en su equipo. Sin "confirmado": true no invita a nadie y devuelve lo que pasaría.',
    inputSchema: { atleta: ATLETA, profesional: z.string().describe('Su usuario (@beto) o su código de invitación.'), confirmado: CONFIRMA_EQUIPO },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, profesional, confirmado }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const ref = String(profesional ?? '').trim()
    if (!ref) throw new Aviso('Di a quién invitas: su usuario o su código.')
    if (confirmado !== true) {
      return respuesta({
        invitado: false, motivo: 'falta_confirmacion',
        va_a_pasar: `Se invitará a "${ref}" al equipo de ${nombreDe(persona)}. Queda pendiente hasta que acepte; entonces verá a ${nombreDe(persona)} en su lista.`,
        pista: 'Enséñale esto a la persona. Si dice que sí, vuelve a llamar con confirmado: true.',
      })
    }
    const { data, error } = await quien.db.rpc('invitar_al_equipo', { p_atleta: persona.id, p_ref: ref })
    if (error) throw new Aviso(error.message)
    return respuesta({ listo: true, atleta: nombreDe(persona), invitado: ref, estado: 'pendiente: falta que acepte', ...(data && typeof data === 'object' ? { detalle: data } : {}) })
  }))

  server.registerTool('dar_de_alta', {
    title: 'Dar de alta (o reabrir) a un atleta o paciente',
    description: 'Da de ALTA a un atleta o paciente que ya terminó con tu atención: tu programa deja de mandarle sesiones (queda para consultar) y nada se borra. Con alta=false lo REABRES. Sirve para tu atleta o para alguien de quien eres parte del equipo. Sin "confirmado": true no hace nada y te devuelve lo que pasaría.',
    inputSchema: { atleta: ATLETA, alta: z.boolean().optional().describe('true (por defecto) para dar de alta; false para reabrir.'), confirmado: CONFIRMA_EQUIPO },
    annotations: ESCRIBE,
  }, seguro(async ({ atleta, alta, confirmado }: any) => {
    const persona = await buscarPersona(quien, atleta)
    const dar = alta !== false
    if (confirmado !== true) {
      return respuesta({
        hecho: false, motivo: 'falta_confirmacion',
        va_a_pasar: dar
          ? `Se dará de ALTA a ${nombreDe(persona)}: tu programa dejará de mandarle sesiones (queda solo para consultar). No se borra nada y lo puedes reabrir.`
          : `Se REABRIRÁ a ${nombreDe(persona)}: tu programa vuelve a mandarle sesiones.`,
        pista: 'Enséñale esto a la persona. Si dice que sí, vuelve a llamar con confirmado: true.',
      })
    }
    // El coach principal usa `cambiar_alta`; un profesional del equipo, `cambiar_alta_de_equipo` (la base solo deja a quien de verdad lo atiende).
    const miembros = await equipoDe(quien, persona.id)
    const yo = miembros.find((m) => m.profesionalId === quien.id)
    const funcion = yo && !yo.esPrincipal ? 'cambiar_alta_de_equipo' : 'cambiar_alta'
    const { data, error } = await quien.db.rpc(funcion, { p_atleta: persona.id, p_alta: dar })
    if (error) throw new Aviso(error.message)
    // `cambiar_alta` devuelve la fila del perfil (con `alta_en`); `cambiar_alta_de_equipo`, la fecha.
    const cuando = typeof data === 'string' ? data : (data as any)?.alta_en ?? null
    return respuesta({ listo: true, atleta: nombreDe(persona), alta: dar, ...(dar && cuando ? { dada_de_alta_el: String(cuando).slice(0, 10) } : {}), mensaje: dar ? 'Listo: tu programa ya no le manda sesiones, pero lo puedes consultar.' : 'Listo: lo reabriste.' })
  }))

  /* ================================================================ */
  /* REPERTORIO                                                         */
  /* ================================================================ */

  /** Las categorías de ejercicio que esta persona ve: las de la app y las suyas. */
  async function categoriasVisibles() {
    const { data } = await quien.db.from('exercise_categories').select('id, name, slug, created_by').order('sort_order')
    const { data: masterId } = await quien.db.rpc('master_id')
    return (data ?? []).filter((c: any) => esMaster || !c.created_by || c.created_by === masterId || c.created_by === quien.id) as { id: string; name: string; slug: string; created_by?: string | null }[]
  }

  async function categoriaPorNombre(nombre?: string) {
    if (!nombre) return null
    const visibles = await categoriasVisibles()
    // Si hay varias con ese nombre (el dueño ve las de todos), la PROPIA primero, luego la de la app, y solo al final cualquiera (p80).
    const iguales = visibles.filter((x) => mismoTexto(x.name, nombre) || mismoTexto(x.slug, nombre)) as any[]
    const c = iguales.find((x) => x.created_by === quien.id) ?? iguales.find((x) => !x.created_by) ?? iguales[0]
    if (!c) throw new Aviso(`No existe la categoría "${nombre}". Las que hay: ${[...new Set(visibles.map((x) => x.name))].join(', ')}. Puedes crear una con crear_categoria.`)
    return c.id
  }

  /** Varias categorías por nombre → sus ids, sin repetir y sin la principal (no tiene sentido que sea secundaria de sí misma). */
  async function categoriasPorNombres(nombres: string[], principal?: string | null) {
    const ids = new Set<string>()
    for (const n of nombres) {
      const id = await categoriaPorNombre(n)
      if (id && id !== principal) ids.add(id)
    }
    return [...ids]
  }

  /** Los grupos musculares que se ofrecen: los de siempre y los que agregó cada coach (como en la app). */
  async function gruposMusculares() {
    const { data } = await quien.db.from('grupos_musculares').select('id, name')
    return (gruposConPropios(data ?? []) as { label: string }[]).map((g) => g.label)
  }

  const CAMPOS_EJERCICIO = {
    descripcion: z.string().optional().describe('La nota o descripción del ejercicio.'),
    categoria: z.string().optional().describe('Nombre de la categoría (ver_catalogos).'),
    categorias_secundarias: z.array(z.string()).optional().describe('Otras categorías a las que también pertenece (por nombre). En editar, [] las quita.'),
    equipo: z.string().optional().describe('El equipo del ejercicio, es decir, el aparato: barra, mancuernas, banda, peso corporal.'),
    musculos_principales: z.array(z.string()).optional().describe('Grupos o músculos que trabaja (ver_catalogos: grupos_musculares), ej.: Piernas, Glúteo.'),
    musculos_secundarios: z.array(z.string()).optional(),
    video: z.string().url().optional().describe('Liga de YouTube, TikTok, Instagram o Vimeo. Un archivo se sube con pedir_subida y se pone con poner_medio_a_ejercicio.'),
    // La ficha de los editores nuevos (migraciones 07 y 08). Las opciones salen de la ficha de la app (`fichaDelEjercicio.js`).
    // Con los nombres de la app (1 dic 2026); el nombre interno («pesas», «correr») también se entiende, pero nunca se enseña.
    disciplinas: z.array(z.string()).optional()
      .describe(`La Disciplina del ejercicio: decide cómo lo ve el atleta al entrenar (qué se anota: reps y kilos, km y ritmo, minutos y vatios…). Opciones: ${ORDEN_DE_FAMILIAS.map((d: string) => `${(FAMILIAS as any)[d].nombre} (${(FAMILIAS as any)[d].detalle})`).join('; ')}. [] = ninguna a propósito.`),
    unidad: z.enum(MEDIDAS_DE_FICHA.map((m: any) => m.valor) as [string, ...string[]]).optional()
      .describe(`Cómo se mide: ${MEDIDAS_DE_FICHA.map((m: any) => `${m.valor} (${m.etiqueta})`).join(', ')}.`),
    carga: z.enum(Object.keys(CARGAS_DE_FICHA) as [string, ...string[]]).optional()
      .describe(`Peso o intensidad: ${Object.entries(CARGAS_DE_FICHA).map(([k, v]) => `${k} (${v})`).join(', ')}.`),
    guiado: z.boolean().optional().describe('true si es un calentamiento en video que se sigue completo.'),
    duracion_s: z.number().positive().optional().describe('Cuánto dura ese video guiado, en segundos.'),
  }
  /** Las Disciplinas que escribió la IA (nombre de la app o interno) → los ids que se guardan. Una que no existe frena, con las opciones. */
  const idsDeDisciplinas = (lista: string[]) => lista.map((t) => {
    const id = disciplinaDesdeTexto(t)
    if (!id) throw new Aviso(`«${t}» no es una Disciplina. Puede ser: ${ORDEN_DE_FAMILIAS.map((d: string) => nombreDeDisciplina(d)).join(', ')}.`)
    return id
  })
  /** Los campos nuevos de la ficha, como columnas de `exercises`. */
  const fichaNueva = (a: any) => ({
    ...(a.disciplinas !== undefined ? { disciplinas: [...new Set(idsDeDisciplinas(a.disciplinas))] } : {}), ...(a.unidad !== undefined ? { medida: a.unidad } : {}),
    ...(a.carga !== undefined ? { carga_tipo: a.carga } : {}), ...(a.guiado !== undefined ? { guiado: a.guiado } : {}),
    ...(a.duracion_s !== undefined ? { duracion_s: Math.round(a.duracion_s) } : {}),
  })

  /* Lo que se va a guardar de un ejercicio nuevo, sin guardarlo: la fila, los supuestos y si ya existe. Lo usan crear_ejercicio y crear_ejercicios. */
  async function preparaEjercicio(a: any, repertorio: any[]) {
    const ya = repertorio.find((r) => mismoNombre(r.name, a.nombre))
    if (ya) return { ya: ya.name as string }
    /* «Se supone y se dice» (Andrés, 23 nov 2026): sin categoría ni grupo muscular, se toman del ejercicio más parecido del catálogo y se
       dice; no se pregunta. Video, foto y nota nunca se preguntan al crear. */
    const supuestos: string[] = []
    const b = { ...a }
    if (!b.sin_datos && !b.categoria && !b.musculos_principales?.length) {
      const parecido = parecidosA(b.nombre, repertorio).find((r: any) => r.category?.name || r.muscle_primary?.length)
      if (parecido) {
        if ((parecido as any).category?.name) { b.categoria = (parecido as any).category.name }
        if ((parecido as any).muscle_primary?.length) { b.musculos_principales = (parecido as any).muscle_primary }
        supuestos.push(`Categoría ${b.categoria ?? '—'}${b.musculos_principales ? ` y grupo ${[].concat(b.musculos_principales).join(', ')}` : ''}, como «${parecido.name}»`)
      } else supuestos.push('Sin categoría ni grupo muscular (no se parece a ninguno del catálogo)')
    }
    const categoriaId = await categoriaPorNombre(b.categoria)
    const fila = {
      name: String(b.nombre).trim(),
      category_id: categoriaId,
      categorias_secundarias: await categoriasPorNombres(b.categorias_secundarias ?? [], categoriaId),
      description: b.descripcion ?? null,
      equipment: b.equipo ?? null,
      muscle_primary: b.musculos_principales ?? null,
      muscle_secondary: b.musculos_secundarios ?? null,
      video_link: b.video ?? null,
      ...fichaNueva(b),
      created_by: quien.id,
    }
    return { fila, supuestos, categoria: b.categoria as string | undefined }
  }
  /** Cómo quedará la ficha, en las palabras de la app (para enseñarla antes de crear). */
  const comoQueda = (f: any, categoria?: string) => ({
    nombre: f.name,
    disciplinas: Array.isArray(f.disciplinas) ? (f.disciplinas.length ? f.disciplinas.map(nombreDeDisciplina) : 'ninguna, a propósito') : 'SIN DISCIPLINA',
    ...(categoria ? { categoria } : {}),
    ...(f.equipment ? { equipo_del_ejercicio: f.equipment } : {}),
    ...(f.muscle_primary?.length ? { musculos: f.muscle_primary } : {}),
    ...(f.medida ? { unidad: (MEDIDAS_DE_FICHA as any[]).find((m) => m.valor === f.medida)?.etiqueta ?? f.medida } : {}),
    video: f.video_link ? 'sí' : 'no',
  })

  server.registerTool('crear_ejercicio', {
    title: 'Crear un ejercicio',
    description: 'Agrega UN ejercicio a tu repertorio. Para varios a la vez (los de un PDF o un plan) está crear_ejercicios. Basta el nombre: sin categoría ni grupo muscular, se toman del ejercicio más parecido y vuelven en "supuestos". La Disciplina decide cómo lo ve el atleta al entrenar. Video, foto y nota son opcionales. Opcional: equipo del ejercicio, nota, liga de video, disciplinas, unidad, carga, guiado.',
    inputSchema: {
      nombre: z.string(),
      ...CAMPOS_EJERCICIO,
      sin_datos: z.boolean().optional().describe('true para guardarlo solo con el nombre, sin suponer categoría ni grupo.'),
    },
    annotations: ESCRIBE,
  }, seguro(async (a: any) => {
    const repertorio = await repertorioVisible(quien)
    const r = await preparaEjercicio(a, repertorio)
    if ('ya' in r) throw new Aviso(`Ya existe "${r.ya}" en el repertorio. Úsalo, o ponle otro nombre al nuevo.`)
    const { data, error } = await quien.db.from('exercises').insert(r.fila).select('id, name').single()
    if (error) throw new Error(error.message)
    return respuesta({
      listo: true, ejercicio: data.name, id: data.id,
      quedo_asi: comoQueda(r.fila, r.categoria),
      ...(r.supuestos.length ? { supuestos: r.supuestos } : {}),
      ...(!a.video ? { nota: 'Sin video: se agrega cuando quieras (liga, o un archivo con pedir_subida).' } : {}),
    })
  }))

  /* VARIOS EJERCICIOS DE UNA VEZ, ENSEÑANDO ANTES (1 dic 2026). Andrés dijo «ojo con lo que pones en la ficha» y ChatGPT creó 34 en 3 minutos sin que
     viera nada. Ahora la primera llamada NO crea: devuelve la tabla de cómo quedará cada ficha; con el sí de la persona, se manda confirmado: true. */
  server.registerTool('crear_ejercicios', {
    title: 'Crear varios ejercicios (enseñando antes)',
    description: 'Crea VARIOS ejercicios del repertorio de una vez (hasta 60), por ejemplo los que faltan de un PDF. Sin confirmado: true NO crea nada: devuelve la tabla de cómo quedará cada ficha (nombre, Disciplina, categoría, equipo del ejercicio, video). La misma llamada con confirmado: true los crea. Cada uno lleva su Disciplina (decide cómo lo ve el atleta al entrenar). Los que ya existen se saltan y se dicen.',
    inputSchema: {
      ejercicios: z.array(z.object({ nombre: z.string(), ...CAMPOS_EJERCICIO, sin_datos: z.boolean().optional() })).min(1).max(60),
      confirmado: z.boolean().optional().describe('true = la persona ya vio la tabla y dijo que sí.'),
    },
    annotations: ESCRIBE,
  }, seguro(async ({ ejercicios, confirmado }: any) => {
    const repertorio = await repertorioVisible(quien)
    const nuevos: any[] = []
    const yaExisten: string[] = []
    const vistos = new Set<string>()
    for (const a of ejercicios) {
      const llave = sinAcentos(String(a.nombre ?? '').trim()).toLowerCase()
      if (!llave || vistos.has(llave)) continue
      vistos.add(llave)
      const r = await preparaEjercicio(a, repertorio)
      if ('ya' in r) yaExisten.push(`${a.nombre} → ya existe como «${r.ya}»`)
      else nuevos.push({ ...r, video: !!a.video })
    }
    const tabla = nuevos.map((n) => comoQueda(n.fila, n.categoria))
    const sinDisciplina = tabla.filter((t) => t.disciplinas === 'SIN DISCIPLINA').map((t) => t.nombre)
    if (confirmado !== true) {
      return respuesta({
        creado: false,
        motivo: 'falta_confirmacion',
        se_van_a_crear: tabla,
        ...(yaExisten.length ? { ya_existen_no_se_crean: yaExisten } : {}),
        ...(sinDisciplina.length ? { ojo: `Sin Disciplina: ${sinDisciplina.join(', ')}. Pregúntale cuál lleva cada uno antes de crear.` } : {}),
        supuestos: nuevos.flatMap((n) => n.supuestos.map((x: string) => `${n.fila.name}: ${x}`)),
        pista: 'No se creó nada. Enséñale esta tabla a la persona tal cual (una fila por ejercicio). Si dice que sí, vuelve a llamar con lo mismo y confirmado: true.',
      })
    }
    if (!nuevos.length) return respuesta({ creado: false, motivo: 'todos_existen', ya_existen_no_se_crean: yaExisten })
    const { data, error } = await quien.db.from('exercises').insert(nuevos.map((n) => n.fila)).select('id, name')
    if (error) throw new Error(error.message)
    return respuesta({
      listo: true,
      creados: (data ?? []).length,
      ejercicios: tabla,
      ...(yaExisten.length ? { ya_existian: yaExisten } : {}),
      ...(nuevos.some((n) => !n.video) ? { nota: `${nuevos.filter((n) => !n.video).length} sin video: se agrega cuando quieras.` } : {}),
      para_revisar: 'Para comprobarlo contra la app: buscar_ejercicios con creados_por_mi: true y desde (la fecha de hoy).',
    })
  }))

  server.registerTool('editar_ejercicio', {
    title: 'Cambiar un ejercicio',
    description: esMaster
      ? 'Cambia un ejercicio del repertorio. Los de la app los ven todos los coaches.'
      : 'Cambia un ejercicio. Si es tuyo, se cambia. Si es de la app, se guarda TU versión (solo la ven tú y tus atletas), igual que "Mi versión" en la app.',
    inputSchema: { ejercicio: z.string().describe('Nombre exacto o id.'), nombre: z.string().optional(), ...CAMPOS_EJERCICIO },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }, // sobrescribe la ficha del ejercicio
  }, seguro(async (a: any) => {
    const { filas } = await repertorioConFicha(quien)
    const e = filas.find((f) => f.id === a.ejercicio) ?? filas.find((f) => mismoTexto(f.name, a.ejercicio))
    if (!e) throw new Aviso(`No encontré "${a.ejercicio}" en tu repertorio.`)
    const cambios: Record<string, unknown> = {}
    if (a.nombre !== undefined) cambios.name = a.nombre
    if (a.descripcion !== undefined) cambios.description = a.descripcion
    if (a.categoria !== undefined) cambios.category_id = await categoriaPorNombre(a.categoria)
    if (a.categorias_secundarias !== undefined) {
      const principal = (cambios.category_id as string | null | undefined) ?? e.category_id ?? null
      cambios.categorias_secundarias = await categoriasPorNombres(a.categorias_secundarias, principal)
    }
    if (a.equipo !== undefined) cambios.equipment = a.equipo
    if (a.musculos_principales !== undefined) cambios.muscle_primary = a.musculos_principales
    if (a.musculos_secundarios !== undefined) cambios.muscle_secondary = a.musculos_secundarios
    if (a.video !== undefined) cambios.video_link = a.video
    Object.assign(cambios, fichaNueva(a))
    if (!Object.keys(cambios).length) throw new Aviso('No hay nada que cambiar.')

    if (e.created_by === quien.id || esMaster) {
      const { error } = await quien.db.from('exercises').update({ ...cambios, updated_at: new Date().toISOString() }).eq('id', e.id)
      if (error) throw new Error(error.message)
      return respuesta({ listo: true, ejercicio: cambios.name ?? e.name })
    }
    // De la app: la versión del coach, con la ficha COMPLETA (igual que la app).
    const campos = ['name', 'description', 'category_id', 'categorias_secundarias', 'cover_image_url', 'video_url', 'video_link', 'muscle_primary', 'muscle_secondary', 'equipment', 'medida', 'carga_tipo', 'disciplinas', 'guiado', 'duracion_s']
    const ficha: Record<string, unknown> = {}
    campos.forEach((k) => { if (e[k] !== undefined) ficha[k] = e[k] })
    Object.assign(ficha, cambios)
    const { error } = await quien.db.from('exercise_overrides').upsert(
      { coach_id: quien.id, exercise_id: e.id, data: ficha, updated_at: new Date().toISOString() },
      { onConflict: 'coach_id,exercise_id' },
    )
    if (error) throw new Error(error.message)
    return respuesta({ listo: true, ejercicio: ficha.name, nota: 'Es un ejercicio de la app: se guardó tu versión. El original no cambia.' })
  }))

  /** Dónde se usa una ficha: los planes de atletas y lo guardado en Mis planes que esta persona puede ver (cada ejercicio lleva su `exercise_id`). */
  async function dondeSeUsa(id: string) {
    const aguja = `"${id}"`
    const [planes, programas, rutinas] = await Promise.all([
      // Solo los planes vigentes (el historial no cuenta) y lo guardado por esta persona: el dueño ve todos los planes de la app y bajarlos todos pesaría.
      quien.db.from('plans').select('title, user_id, data').eq('status', 'active'),
      quien.db.from('programas_guardados').select('name, data').eq('created_by', quien.id),
      quien.db.from('routine_templates').select('name, kind, data').eq('created_by', quien.id),
    ])
    const usos: string[] = []
    const conEl = (filas: any[] | null) => (filas ?? []).filter((f) => JSON.stringify(f.data ?? {}).includes(aguja))
    const deAtletas = conEl(planes.data)
    if (deAtletas.length) {
      const { data: perfiles } = await quien.db.from('profiles').select('id, full_name, username').in('id', [...new Set(deAtletas.map((f) => f.user_id))])
      const nombre = new Map((perfiles ?? []).map((x: any) => [x.id, x.full_name || x.username]))
      deAtletas.forEach((f) => usos.push(`el plan «${f.title}» de ${nombre.get(f.user_id) ?? 'un atleta'}`))
    }
    conEl(programas.data).forEach((f) => usos.push(`el programa «${f.name}» de Mis planes`))
    conEl(rutinas.data).forEach((f) => usos.push(`${f.kind === 'week' ? 'la rutina' : 'el workout'} «${f.name}» de Mis planes`))
    return usos
  }

  server.registerTool('borrar_ejercicio', {
    title: 'Borrar un ejercicio',
    description: esMaster ? 'Borra un ejercicio del repertorio.' : 'Borra un ejercicio tuyo. Los de la app no se pueden borrar.',
    inputSchema: { ejercicio: z.string().describe('Nombre exacto o id.'), confirmado: z.boolean().optional().describe(TEXTO_CONFIRMADO_BORRAR), },
    annotations: BORRA,
  }, seguro(async ({ ejercicio, confirmado }: any) => {
    const { filas } = await repertorioConFicha(quien)
    const e = filas.find((f) => f.id === ejercicio) ?? filas.find((f) => mismoTexto(f.name, ejercicio))
    if (!e) throw new Aviso(`No encontré "${ejercicio}".`)
    if (e.created_by !== quien.id && !esMaster) throw new Aviso(`"${e.name}" es de la app: no se puede borrar.`)
    /* EL AVISO DICE LA VERDAD (1 dic 2026). Antes decía siempre «(y sus videos)»: ChatGPT advirtió que se perderían videos de tres fichas que no tenían
       ninguno. Ahora se mira si tiene video y en qué planes se usa (planes de atletas y Mis planes que la persona puede ver). */
    if (confirmado !== true) {
      const medios = await primerMedioDe(quien, [e.id])
      const usos = await dondeSeUsa(e.id)
      const video = tieneVideo(e, medios) ? 'Tiene video: se borra con la ficha.' : 'No tiene video.'
      const enPlanes = usos.length
        ? `Se usa en: ${usos.slice(0, 10).join('; ')}${usos.length > 10 ? ` y ${usos.length - 10} más` : ''}. Ahí se queda el nombre, pero sin su ficha ni su video.`
        : 'No se usa en ningún plan ni en Mis planes.'
      const antes = sinConfirmarBorrado(confirmado, `Se borrará el ejercicio "${e.name}". ${video} ${enPlanes} No se puede deshacer.`)
      if (antes) return antes
    }
    const { data, error } = await quien.db.from('exercises').delete().eq('id', e.id).select('id')
    if (error) throw new Error(error.message)
    if (!data?.length) throw new Aviso('No tienes permiso para borrar ese ejercicio.')
    return respuesta({ listo: true, ejercicio_borrado: e.name })
  }))

  server.registerTool('crear_categoria', {
    title: 'Crear una categoría de ejercicios',
    description: 'Crea una categoría propia para tus ejercicios.',
    inputSchema: { nombre: z.string() },
    annotations: ESCRIBE,
  }, seguro(async ({ nombre }: any) => {
    const limpio = nombre.trim()
    const base = sinAcentos(limpio).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'categoria'
    const { count } = await quien.db.from('exercise_categories').select('id', { count: 'exact', head: true }).eq('created_by', quien.id)
    const colores = ['#FFA047', '#3DD9A0', '#5DA0FF', '#FF80B8', '#E8B400', '#00B8D9', '#9B6BFF', '#6C7A8A']
    const { error } = await quien.db.from('exercise_categories').insert({
      name: limpio,
      slug: `${base}-${Math.random().toString(36).slice(2, 6)}`,
      color: colores[(count ?? 0) % colores.length],
      sort_order: 100 + (count ?? 0),
      created_by: quien.id,
    })
    if (error) {
      if (error.code === '23505') throw new Aviso('Ya tienes una categoría con ese nombre.')
      throw new Error(error.message)
    }
    return respuesta({ listo: true, categoria: limpio })
  }))

  server.registerTool('borrar_categoria', {
    title: 'Borrar una categoría',
    description: 'Borra una categoría tuya. Sus ejercicios NO se borran: se quedan sin categoría.',
    inputSchema: { nombre: z.string(), confirmado: z.boolean().optional().describe(TEXTO_CONFIRMADO_BORRAR), },
    annotations: BORRA,
  }, seguro(async ({ nombre, confirmado }: any) => {
    const { data } = await quien.db.from('exercise_categories').select('id, name, created_by')
    const c = (data ?? []).find((x: any) => mismoTexto(x.name, nombre) && (x.created_by === quien.id || esMaster))
    if (!c) throw new Aviso(`No tienes una categoría "${nombre}" que se pueda borrar.`)
    const antes = sinConfirmarBorrado(confirmado, `Se borrará la categoría "${c.name}". Sus ejercicios no se borran: se quedan sin categoría.`)
    if (antes) return antes
    const { error } = await quien.db.from('exercise_categories').delete().eq('id', c.id)
    if (error) throw new Error(error.message)
    return respuesta({ listo: true, categoria_borrada: c.name })
  }))

  server.registerTool('crear_tipo_de_sesion', {
    title: 'Crear un tipo de sesión',
    description: 'Crea un tipo de sesión propio (ej.: "Vinyasa", "Fisio"), con su color, para usarlo en tus planes.',
    inputSchema: { nombre: z.string(), color: z.string().optional().describe('Hex. Si no, uno de la paleta.') },
    annotations: ESCRIBE,
  }, seguro(async ({ nombre, color }: any) => {
    const { count } = await quien.db.from('session_types').select('id', { count: 'exact', head: true }).eq('coach_id', quien.id)
    // Con ícono, igual que en la app: el que mejor le va al nombre («Boxeo» → boxeo); si nada se parece, la etiqueta neutra (null).
    const catalogo = await cargaCatalogo().catch(() => null)
    const icono = catalogo ? sugiereIcono(catalogo, nombre) : null
    const { error } = await quien.db.from('session_types').insert({
      nombre: nombre.trim(),
      color: color || COLORES_TIPO[(count ?? 0) % COLORES_TIPO.length],
      icono,
      coach_id: quien.id,
    })
    if (error) throw new Error(error.message)
    return respuesta({ listo: true, tipo_de_sesion: nombre.trim() })
  }))

  server.registerTool('borrar_tipo_de_sesion', {
    title: 'Borrar un tipo de sesión',
    description: 'Borra un tipo de sesión propio. Las sesiones que ya lo usan no cambian.',
    inputSchema: { nombre: z.string(), confirmado: z.boolean().optional().describe(TEXTO_CONFIRMADO_BORRAR), },
    annotations: BORRA,
  }, seguro(async ({ nombre, confirmado }: any) => {
    const { data } = await quien.db.from('session_types').select('id, nombre').eq('coach_id', quien.id)
    const t = (data ?? []).find((x: any) => mismoTexto(x.nombre, nombre))
    if (!t) throw new Aviso(`No tienes un tipo de sesión "${nombre}".`)
    const antes = sinConfirmarBorrado(confirmado, `Se borrará el tipo de sesión "${t.nombre}". Las sesiones que ya lo usan no cambian.`)
    if (antes) return antes
    const { error } = await quien.db.from('session_types').delete().eq('id', t.id)
    if (error) throw new Error(error.message)
    return respuesta({ listo: true, tipo_borrado: t.nombre })
  }))
}

