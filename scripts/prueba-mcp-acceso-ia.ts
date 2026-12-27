// deno-lint-ignore-file no-explicit-any
// EL ACCESO CON IA (27 dic 2026): sin la autorización del atleta, la IA de su coach no ve su salud ni sus entrenos; su plan sí.
import { accesos } from '../supabase/functions/mcp/accesoIA.ts'
import { herramientasDelCoach } from '../supabase/functions/mcp/coach.ts'
import { herramientasDeMensajes } from '../supabase/functions/mcp/mensajes.ts'
import { herramientasDeMetricas } from '../supabase/functions/mcp/metricas.ts'
import { fechaDelAtleta } from '../supabase/functions/mcp/util.ts'
import { baseEnMemoria, cierto, igual } from './mcp-prueba-comun.ts'

let n = 0
const ok = (nombre: string) => { n += 1; console.log(`OK    ${nombre}`) }
const hoy = fechaDelAtleta().texto
const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const semana = { num: 1, label: '', load: '', days: dias.map((d) => ({ day: d, name: `Sesión ${d}`, cat: 'gym', exercises: [{ name: 'Back Squat', sets: '4', reps: '8' }] })) }
const PLAN = { id: 'plan-1', user_id: 'a1', title: 'Fuerza base', status: 'active', profesional_id: null, data: { kind: 'phased', phases: [{ id: 'f1', num: 1, name: 'Base', weekData: [semana] }] } }
// Los valores que NUNCA deben salir sin permiso llevan marcas fáciles de buscar.
const registro = { completed: true, completedAt: `${hoy}T15:00:00Z`, notes: 'SECRETO-nota', exercises: { 0: { weight: 7777, repsHechas: 'SECRETO-reps' } } }
const ESTADO = {
  'wr:sessions': Object.fromEntries(dias.map((_, i) => [`f1-w1-d${i}`, registro])),
  'wr:wellness': { [hoy]: { dolor: 7777 } }, 'wr:onerm': { 'Back Squat': 7777 }, 'wr:algo_nuevo': 'SECRETO-nuevo',
}
const fila = (id: string, extra = {}) => ({ id, username: id, full_name: id === 'a1' ? 'Ana Prueba' : id, role: 'user', is_owner: false, coach_id: 'c1', is_active: true, unidad_peso: 'kg', ...extra })

function arma() {
  const { db } = baseEnMemoria({
    profiles: [fila('a1')], plans: [PLAN], user_app_state: [{ user_id: 'a1', updated_at: '2026-12-26', data: ESTADO }], equipo: [], invitaciones: [],
    actividades: [{ id: 'act1', atleta_id: 'a1', deporte: 'correr', inicio: `${hoy}T13:00:00Z`, duracion_s: 1800, distancia_m: 7777, fc_media: 150, titulo: 'SECRETO-carrera', origen: 'apple' }],
    recuperacion_diaria: [{ atleta_id: 'a1', dia: hoy, fc_reposo: 7777 }], actividades_previas: [], recuperacion_previa: [], dispositivos_conectados: [],
    diagnosticos_salud: [{ usuario_id: 'a1', creado_en: '1', primero: 'SECRETO-salud' }],
    tecnicas: [{ id: 't1', atleta_id: 'a1', profesional_id: 'c1', ejercicio: 'Back Squat', detalle: '7777 kg', estado: 'por_revisar', video_borrado: false, creada_en: '1' }],
    mensajes: [{ id: 'm1', atleta_id: 'a1', profesional_id: 'c1', autor_id: 'a1', tipo: 'tecnica', tecnica_id: 't1', creado_en: '1' }],
  }, { memoria: ['profiles', 'plans', 'user_app_state', 'actividades', 'recuperacion_diaria', 'tecnicas', 'mensajes', 'equipo'], rpcs: { equipos_de_mis_atletas: () => [], nombres_del_equipo: () => [], puede_escribir: () => true } })
  const quien: any = { id: 'c1', usuario: 'c1', nombre: 'Coach', rol: 'coach', salud: false, unidad: 'kg', db }
  const tools: Record<string, any> = {}
  const server: any = { registerTool: (nombre: string, _d: unknown, fn: any) => { tools[nombre] = fn } }
  herramientasDelCoach(server, quien); herramientasDeMetricas(server, quien); herramientasDeMensajes(server, quien)
  return tools
}
const LECTURAS: [string, any][] = [
  ['listar_atletas', {}], ['ver_atleta', { atleta: 'a1' }], ['ver_plan_de_atleta', { atleta: 'a1' }], ['ver_dia_de_atleta', { atleta: 'a1' }], ['ver_registros_de_atleta', { atleta: 'a1' }],
  ['ver_registros_de_atleta', { atleta: 'a1', ejercicio: 'Back Squat' }], ['ver_metricas_de_atleta', { atleta: 'a1' }], ['ver_entrenos_de_atleta', { atleta: 'a1' }],
  ['abrir_entreno_de_atleta', { id: 'act1' }], ['ver_recuperacion_de_atleta', { atleta: 'a1' }], ['ver_tecnicas_por_revisar', {}], ['leer_conversacion', { atleta: 'a1' }],
]
const tools = arma()
const texto = async (t: string, a: any) => { const r = await tools[t](a); cierto(!r.isError, `${t}: ${r.content?.[0]?.text}`); return JSON.stringify(r.structuredContent) }

accesos.con = async () => []
for (const [t, a] of LECTURAS) {
  const x = await texto(t, a)
  cierto(!/SECRETO|7777|7\.78|"hecha"|sesiones_ultimos_7_dias"|ultimas_sesiones_hechas|bienestar|un_rm/.test(x), `${t} enseña algo sin permiso: ${x}`)
}
ok('apagado: ninguna lectura enseña salud ni entrenos')
const v = (await tools.ver_atleta({ atleta: 'a1' })).structuredContent
cierto(v.plan && v.hoy[0].ejercicios[0] && v.acceso_autorizado === false && /no ha autorizado/.test(v.salud_y_entrenos), 'el plan sí, y dice por qué falta lo demás')
cierto(/no ha autorizado/.test(await texto('ver_dia_de_atleta', { atleta: 'a1' })) && /no ha autorizado/.test(await texto('ver_metricas_de_atleta', { atleta: 'a1' })), 'con su mensaje')
cierto(/Fuerza base/.test(await texto('listar_atletas', {})) && /no ha autorizado/.test(await texto('listar_atletas', {})), 'la lista sigue sirviendo')
ok('apagado: el plan se sigue viendo y el mensaje lo explica')

accesos.con = async (ids) => ids
for (const [t, a] of LECTURAS.filter(([t]) => t !== 'ver_plan_de_atleta')) {
  const x = await texto(t, a)
  cierto(!/acceso_autorizado|no ha autorizado/.test(x), `${t} encendido`)
  if (t !== 'listar_atletas') cierto(/SECRETO|7777|7\.78|"hecha"/.test(x), `${t} encendido trae los datos: ${x}`)
}
igual((await tools.listar_atletas({})).structuredContent.atletas[0].sesiones_ultimos_7_dias, 7, 'encendido: la lista dice sus sesiones')
ok('encendido: todo como antes')

accesos.con = async () => { throw new Error('caída') }
cierto((await tools.ver_metricas_de_atleta({ atleta: 'a1' })).isError, 'si no se puede preguntar, no enseña nada')
ok('si no se puede preguntar, avisa y no enseña nada')
console.log(`\n${n} pruebas del acceso con IA: bien`)
