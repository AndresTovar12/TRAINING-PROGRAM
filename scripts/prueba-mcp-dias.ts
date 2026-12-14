// deno-lint-ignore-file no-explicit-any
// «Cambiar de día» en el conector (14 dic 2026): una sesión que el atleta pasó a otro día sale ahí para su coach («movida por el atleta, era el martes 8»), y en el que dejó se dice a dónde.
// Corre desde supabase/functions/mcp:  deno run -A --config deno.json ../../../scripts/prueba-mcp-dias.ts
import { herramientasDelCoach } from '../supabase/functions/mcp/coach.ts'
import { herramientasDelAtleta } from '../supabase/functions/mcp/atleta.ts'
import { baseEnMemoria, cierto, igual } from './mcp-prueba-comun.ts'

let n = 0
const ok = (nombre: string) => { n += 1; console.log(`OK    ${nombre}`) }
const ATLETA = { id: 'atleta-1', username: 'juan', full_name: 'Juan Pérez', role: 'user', is_owner: false, coach_id: 'coach-1', is_active: true, unidad_peso: 'kg' }
const s = (day: string, name: string) => ({ day, cat: 'gym', name, exercises: [{ set: 1, name: `Ejercicio de ${name}`, sets: '3', reps: '8', exercise_id: 'ex-1' }] })
const semana = (num: number) => ({ num, days: [s('Lun', `Fuerza ${num}`), s('Mar', `Velocidad ${num}`)] })
const PLAN = { id: 'pl-1', user_id: 'atleta-1', title: 'Plan', status: 'active', profesional_id: null, updated_at: '2026-10-20T00:00:00Z', data: { kind: 'periodized', phases: [{ id: 'f1', name: 'Base', weekData: [1, 2, 3].map(semana) }] } }
// Semana 50 = la del 7 de diciembre: va en la 2. La velocidad del martes 8 la pasó al lunes 14.
const ESTADO = { 'wr:cursor': { phaseId: 'f1', weekNum: 2, dayIdx: 0, fijadoEn: '2026-W50' }, 'wr:dias': { 'f1-w2-d1': { de: '2026-12-08', a: '2026-12-14' } }, 'wr:sessions': { 'f1-w2-d1': { exercises: { 0: { weight: '60' } } } } }

function armar(estado: any) {
  const escritos: any[] = []
  const { db } = baseEnMemoria({ profiles: [ATLETA], plans: [structuredClone(PLAN)], user_app_state: [{ user_id: 'atleta-1', data: structuredClone(estado) }] }, {
    rpcs: {
      nombres_del_equipo: () => [{ profesional_id: 'coach-1', full_name: 'Laura', username: 'laura', profesion: 'Entrenador', es_principal: true, estado: 'activo', alta_en: null }],
      mezclar_mi_estado: (a: any) => { escritos.push(a); return null },
    },
  })
  const tools: Record<string, (a: any) => Promise<any>> = {}
  const server: any = { registerTool: (nombre: string, _d: unknown, fn: (a: any) => Promise<any>) => { tools[nombre] = fn } }
  const quien = (o: any): any => ({ salud: false, unidad: 'kg', db, token: 't', ...o })
  herramientasDelCoach(server, quien({ id: 'coach-1', usuario: 'laura', nombre: 'Laura', rol: 'coach' }))
  const delCoach = { ...tools }
  herramientasDelAtleta(server, quien({ id: 'atleta-1', usuario: 'juan', nombre: 'Juan', rol: 'atleta', coach_id: 'coach-1' }))
  return { delCoach, delAtleta: tools, escritos }
}
const { delCoach, delAtleta, escritos } = armar(ESTADO)
const r = async (p: Promise<any>) => (await p).structuredContent

let x = await r(delCoach.ver_dia_de_atleta({ atleta: 'juan', fecha: '2026-12-14' }))
igual(x.sesiones.map((d: any) => [d.sesion, d.semana, d.movida]), [['Fuerza 3', 3, undefined], ['Velocidad 2', 2, 'movida por el atleta, era el martes 8']], 'el lunes 14 trae la suya y la movida')
igual(x.sesiones[1].ejercicios[0].anotado, { peso_kg: 60 }, 'con lo que anotó bajo su llave de siempre')
ok('ver_dia_de_atleta: en su día nuevo, con el que era')
x = await r(delCoach.ver_dia_de_atleta({ atleta: 'juan', fecha: '2026-12-08' }))
cierto(/no tiene sesión/.test(x.mensaje), 'el martes 8 ya no tiene')
igual(x.cambiadas_de_dia, ['Velocidad 2: movida por el atleta al lunes 14 dic'], 'y dice a dónde pasó')
x = await r(delCoach.ver_dia_de_atleta({ atleta: 'juan', fase: '1', semana: 2, dia: 'martes', fecha: '2026-12-14' }))
igual(x.cambiadas_de_dia?.length, 1, 'también pidiendo la semana y el día del plan')
ok('ver_dia_de_atleta: el día que dejó')

x = await r(delAtleta.ver_mi_dia({ fecha: '2026-12-14' }))
igual(x.sesiones.map((d: any) => d.sesion), ['Fuerza 3', 'Velocidad 2'], 'el atleta ve lo mismo')
x = await r(delAtleta.ver_mi_semana({ fecha: '2026-12-08' }))
igual(x.dias.map((d: any) => d.movida), [undefined, 'movida por el atleta al lunes 14 dic'], 'su semana lo dice')
await delAtleta.anotar_entrenamiento({ fecha: '2026-12-14', ejercicios: [{ ejercicio: 'Ejercicio de Velocidad 2', peso: 65 }], terminada: true })
igual(Object.keys(escritos[0].p_cambios['wr:sessions']), ['f1-w2-d1'], 'lo que anota ese día cae en la llave de la sesión, no en la del día')
ok('ver_mi_dia, ver_mi_semana y anotar_entrenamiento')

// El plan se movió: el cambio ya no cuenta, aunque siga guardado.
const otro = armar({ ...ESTADO, 'wr:cursor': { ...ESTADO['wr:cursor'], weekNum: 1 } })
x = await r(otro.delCoach.ver_dia_de_atleta({ atleta: 'juan', fecha: '2026-12-14' }))
igual(x.sesiones.map((d: any) => [d.sesion, d.movida]), [['Fuerza 2', undefined]], 'con el plan movido, cada sesión en su día')
ok('con el plan movido el cambio se descarta')
console.log(`\nprueba-mcp-dias: ${n} pruebas, todo bien`)
