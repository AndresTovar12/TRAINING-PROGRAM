// «Tu primera sesión es hoy» (2 dic 2026): que sea verdad. Corre desde supabase/functions/avisos-push:
//   deno run -A --config deno.json ../../../scripts/prueba-primera-sesion.ts
import { cuandoEmpieza, textoDePlanNuevo } from '../supabase/functions/avisos-push/primeraSesion.ts'

let n = 0
const ok = (t: string) => { n += 1; console.log(`OK    ${t}`) }
const igual = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: salió ${JSON.stringify(a)}, esperaba ${JSON.stringify(b)}`) }

const dia = (d: string, cat = 'gym') => ({ day: d, name: `Sesión ${d}`, cat, exercises: [{ name: 'Sentadilla', sets: '3', reps: '5' }] })
const plan = (dias: any[], extra: Record<string, unknown> = {}) => ({
  status: 'active', profesional_id: null,
  data: { kind: 'program', phases: [{ id: 'f1', name: 'Fase 1', weekData: [{ num: 1, days: dias }, { num: 2, days: [dia('Lun')] }] }] },
  ...extra,
})
// 2026-12-02 es miércoles.
const en = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12, 0, 0)
const lmv = plan([dia('Lun'), dia('Mié'), dia('Vie'), dia('Dom', 'off')])

igual(cuandoEmpieza(lmv, {}, en(2026, 12, 2)), 'hoy', 'miércoles con sesión el miércoles')
igual(cuandoEmpieza(lmv, {}, en(2026, 12, 1)), 'mañana', 'martes: la siguiente es el miércoles')
igual(cuandoEmpieza(lmv, {}, en(2026, 12, 3)), 'mañana', 'jueves: la siguiente es el viernes, mañana')
igual(cuandoEmpieza(plan([dia('Lun'), dia('Vie')]), {}, en(2026, 12, 2)), 'el viernes', 'miércoles con lunes y viernes: el viernes')
igual(cuandoEmpieza(lmv, {}, en(2026, 12, 5)), null, 'sábado: el domingo es descanso y la semana que sigue no se puede asegurar')
ok('hoy, mañana, el viernes y nada si no queda sesión esta semana')

// Un puntero de OTRO plan (ids viejos): el plan nuevo empieza en la semana 1, como en el teléfono.
igual(cuandoEmpieza(lmv, { 'wr:cursor': { phaseId: 'vieja', weekNum: 7, dayIdx: 2, fijadoEn: '2026-W40' } }, en(2026, 12, 2)), 'hoy', 'puntero viejo')
// El coach lo puso en la semana 2 (sí es de este plan): manda la semana 2, que solo tiene lunes → nada esta semana.
igual(cuandoEmpieza(lmv, { 'wr:cursor': { phaseId: 'f1', weekNum: 2, dayIdx: 0, fijadoEn: '2026-W49' } }, en(2026, 12, 2)), null, 'semana 2 sin sesión lo que queda de la semana')
ok('respeta el puntero: uno viejo empieza al principio; uno de este plan manda');

// En pausa: no se dice nada.
igual(cuandoEmpieza(lmv, { 'wr:cursor': { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: '2026-W49', pausa: '2026-12-01' } }, en(2026, 12, 2)), null, 'en pausa')
// El plan de un profesional usa SU puntero.
const delFisio = plan([dia('Lun'), dia('Mié')], { profesional_id: 'fisio-1' })
igual(cuandoEmpieza(delFisio, { 'wr:cursor@fisio-1': { phaseId: 'f1', weekNum: 2, dayIdx: 0, fijadoEn: '2026-W49' } }, en(2026, 12, 2)), null, 'puntero del fisio')
igual(cuandoEmpieza(delFisio, { 'wr:cursor': { phaseId: 'f1', weekNum: 2, dayIdx: 0, fijadoEn: '2026-W49' } }, en(2026, 12, 2)), 'hoy', 'el del coach no cuenta para el plan del fisio')
// Sin fases o datos raros: nada.
igual(cuandoEmpieza({ data: {} }, {}), null, 'sin fases')
igual(cuandoEmpieza(null, {}), null, 'sin plan')
ok('pausa, puntero por profesional y datos raros')

igual(textoDePlanNuevo('Tu nuevo plan ya está disponible.', 'hoy'), 'Tu nuevo plan ya está disponible. Tu primera sesión es hoy.', 'texto')
igual(textoDePlanNuevo('Tu nuevo plan ya está disponible.', null), 'Tu nuevo plan ya está disponible.', 'sin día')
ok('el texto del aviso')

console.log(`\nTodo bien: ${n} grupos de la primera sesión`)
