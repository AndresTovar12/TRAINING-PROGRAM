/* El plan en el calendario (pestaña Entrenos, 12 dic 2026): `node scripts/prueba-semanas-del-plan.mjs`.
   Qué semana del plan fue cada semana, cómo le fue cada día, y que nunca se marque una sesión como saltada por adivinar. */
import assert from 'node:assert/strict';
import { calendarioDelPlan, diaQueSeAbre, entrenosPorDia, lunesDeSemanaIso, otroMes, semanasDelMes } from '../src/lib/semanasDelPlan.js';
import { isoWeekKey, semanaDelAtleta } from '../src/lib/training-utils.js';
import { comoEntreno } from '../src/lib/metricas/porSerie.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const dia = (d, name, cat = 'gym') => ({ day: d, name, cat });
const semana = (num) => ({ num, days: [dia('Lun', 'Glute Focus · ~60 min'), dia('Mar', 'Pull'), dia('Mié', 'Cardio'), dia('Jue', 'Off', 'off'), dia('Vie', 'Push')] });
const fases = [{ id: 'f1', name: 'Inicial', weekData: [semana(1), semana(2)] }, { id: 'f2', name: 'Base', weekData: [semana(1), semana(2)] }, { id: 'f3', name: 'Fuerza', weekData: [semana(1), semana(2), semana(3)] }];
const hoy = '2026-12-12'; // sábado; esta semana: lunes 7 dic
const LUNES = '2026-12-07';
const a = (d, h = 12) => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x, h).toISOString(); };
const hecha = (d) => ({ completed: true, completedAt: a(d) });
const clave = (d) => isoWeekKey(new Date(a(d)));
const cursor = (o = {}) => ({ phaseId: 'f2', weekNum: 1, dayIdx: 0, fijadoEn: clave(hoy), ...o });
const estados = (s) => s.dias.map((d) => d.estado).join(' ');
const cal = (o = {}) => calendarioDelPlan({ fases, cursor: cursor(), sesiones: {}, hoy, ...o });

console.log('El plan en el calendario');
prueba('la semana de hoy es la del puntero, y dice lo MISMO que la ficha del coach', () => {
  const sesiones = { 'f2-w1-d0': hecha('2026-12-07'), 'f2-w1-d1': hecha('2026-12-08') };
  const s = cal({ sesiones }).semana(LUNES);
  assert.equal(s.etiqueta, 'F2 · S1');
  assert.equal(estados(s), 'hecha hecha saltada libre saltada libre libre');
  assert.equal(s.dias[0].nombre, 'Glute Focus', 'sin la duración');
  const ficha = semanaDelAtleta(fases, 'periodized', cursor(), sesiones, new Date(a(hoy)));
  assert.deepEqual(ficha.dias.map((d) => d.estado === 'hecha'), s.dias.map((d) => d.estado === 'hecha'));
  assert.deepEqual(ficha.dias.map((d) => d.estado === 'saltada'), s.dias.map((d) => d.estado === 'saltada'));
});
prueba('una semana pasada con sesiones hechas: su semana del plan, y lo que no hizo sale saltado', () => {
  const c = cal({ sesiones: { 'f1-w2-d0': hecha('2026-11-30') } });
  const s = c.semana('2026-11-30');
  assert.equal(s.etiqueta, 'F1 · S2');
  assert.equal(estados(s), 'hecha saltada saltada libre saltada libre libre');
});
prueba('entre dos semanas conocidas se llena si la cuenta cuadra (una semana sin entrenar sí se sabe)', () => {
  const c = cal({ cursor: cursor({ phaseId: 'f2', weekNum: 1 }), sesiones: { 'f1-w1-d0': hecha('2026-11-23') } });
  assert.equal(c.semana('2026-11-30').etiqueta, 'F1 · S2');
  assert.equal(estados(c.semana('2026-11-30')), 'saltada saltada saltada libre saltada libre libre');
  assert.equal(c.semana('2026-11-16').estado, 'antes', 'antes de la semana 1: antes del plan');
});
prueba('si la cuenta NO cuadra (movieron el plan), esa semana no se sabe: nada sale saltado', () => {
  const c = cal({ cursor: cursor({ phaseId: 'f3', weekNum: 1 }), sesiones: { 'f1-w1-d0': hecha('2026-11-23') } });
  const s = c.semana('2026-11-30');
  assert.equal(s.estado, 'sinDato');
  assert.equal(estados(s), Array(7).fill('libre').join(' '));
});
prueba('empezó a media fase y no hay nada marcado: lo de antes no se sabe; antes de crear el plan, «Antes del plan»', () => {
  const c = cal({ creado: a('2026-12-01') });
  assert.equal(c.semana('2026-11-30').estado, 'sinDato');
  assert.equal(c.semana('2026-11-23').estado, 'antes');
});
prueba('el puntero guardado hace 2 semanas ya dice cuáles fueron esas semanas', () => {
  const c = cal({ cursor: { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: clave('2026-11-25') } });
  assert.equal(c.semana(LUNES).etiqueta, 'F2 · S1');
  assert.equal(c.semana('2026-11-30').etiqueta, 'F1 · S2');
  assert.equal(c.semana('2026-11-23').etiqueta, 'F1 · S1');
});
prueba('una sesión atrasada de la semana anterior no cambia de semana a la que la hizo', () => {
  const c = cal({ sesiones: { 'f1-w1-d4': hecha('2026-11-30'), 'f1-w2-d0': hecha('2026-12-01') } });
  assert.equal(c.semana('2026-11-30').etiqueta, 'F1 · S2');
  assert.equal(c.semana('2026-11-30').dias[0].sesiones[0].hechaEl, '2026-12-01', 'se hizo el martes: se dice');
});
prueba('le regresaron una semana: cada vez cuenta solo lo que hizo esa semana', () => {
  const registro = { ...hecha('2026-11-30'), anteriores: [hecha('2026-11-23')] };
  const c = cal({ sesiones: { 'f1-w2-d0': registro, 'f1-w2-d1': hecha('2026-11-24') } });
  assert.equal(c.semana('2026-11-23').etiqueta, 'F1 · S2');
  assert.equal(estados(c.semana('2026-11-23')), 'hecha hecha saltada libre saltada libre libre');
  assert.equal(estados(c.semana('2026-11-30')), 'hecha saltada saltada libre saltada libre libre');
});
prueba('en pausa no hay saltadas ni semanas por venir', () => {
  const c = cal({ cursor: cursor({ pausa: '2026-12-01', fijadoEn: clave('2026-12-01') }) });
  assert.equal(c.semana(LUNES).etiqueta, 'En pausa');
  assert.ok(!estados(c.semana(LUNES)).includes('saltada'));
  assert.ok(!estados(c.semana('2026-11-30')).includes('saltada'));
  assert.equal(c.semana('2026-12-14').estado, 'despues');
});
prueba('las semanas por venir llevan su fase; cuando el plan se acaba, nada', () => {
  const c = cal();
  assert.equal(c.semana('2026-12-14').etiqueta, 'F2 · S2');
  assert.equal(c.semana('2026-12-21').etiqueta, 'F3 · S1');
  assert.equal(c.semana('2027-01-11').estado, 'despues');
});
prueba('una rutina que se repite: cada semana con su llave del calendario', () => {
  const rutina = [{ id: 'r', weekData: [{ num: 1, days: [dia('Lun', 'A'), dia('Jue', 'B')] }] }];
  const c = calendarioDelPlan({ fases: rutina, kind: 'weekly', estructura: 'rutina', cursor: null, hoy, sesiones: { [`wk-${clave('2026-11-23')}-d0`]: hecha('2026-11-23') } });
  assert.equal(estados(c.semana('2026-11-23')), 'hecha libre libre saltada libre libre libre');
  assert.equal(estados(c.semana('2026-11-30')), 'saltada libre libre saltada libre libre libre');
  assert.equal(c.semana('2026-11-16').estado, 'sinDato');
});
prueba('un día con dos sesiones: hecho solo si hizo las dos', () => {
  const doble = [{ id: 'f1', weekData: [{ num: 1, days: [dia('Lun', 'Velocidad'), dia('Lun', 'Fuerza')] }] }];
  const c = calendarioDelPlan({ fases: doble, hoy, cursor: { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: clave(hoy) }, sesiones: { 'f1-w1-d0': hecha('2026-12-07') } });
  const d = c.semana(LUNES).dias[0];
  assert.deepEqual([d.estado, d.nombre, d.sesiones.map((s) => s.estado).join(' ')], ['saltada', 'Velocidad + Fuerza', 'hecha saltada']);
});
prueba('sin plan: null', () => assert.equal(calendarioDelPlan({ fases: [], hoy }), null));

console.log('Los entrenos de cada día');
prueba('por hora, y «de su plan» solo lo de SU plan (lo del fisio y lo suelto, fuera)', () => {
  const ms = (d, h) => Date.parse(a(d, h));
  const s = (id, almacen, h) => ({ id, almacen, nombre: id, registro: {}, inicio: ms('2026-12-08', h), fin: ms('2026-12-08', h) + 3e6 });
  const delPlan = s('f2-w1-d1', 'wr:sessions', 19);
  const desfase = -new Date(a('2026-12-08')).getTimezoneOffset();
  const actividades = [{ id: 1, inicio: a('2026-12-08', 19), desfase_min: desfase }, { id: 2, inicio: a('2026-12-08', 7), desfase_min: desfase }];
  const dias = entrenosPorDia({ actividades, sesionDe: new Map([[1, delPlan]]), sueltas: [s('x-w1-d0', 'wr:sessions@fisio', 9)], comoEntreno });
  assert.deepEqual(dias.get('2026-12-08').map((x) => x.delPlan), [false, false, true]);
  const c = cal();
  assert.equal(diaQueSeAbre(LUNES, c.semana(LUNES), dias, hoy), '2026-12-08', 'el último día que tiene algo');
  assert.equal(diaQueSeAbre(LUNES, c.semana(LUNES), new Map(), hoy), hoy, 'sin nada esta semana: hoy');
});
prueba('el calendario: las filas de un mes y el cambio de año', () => {
  assert.deepEqual(semanasDelMes('2026-12'), ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  assert.equal(otroMes('2026-12', 1), '2027-01');
  assert.equal(otroMes('2027-01', -1), '2026-12');
  assert.equal(lunesDeSemanaIso('2026-W50'), '2026-12-07');
  assert.equal(lunesDeSemanaIso(isoWeekKey(new Date(2027, 0, 1))), '2026-12-28');
});
console.log(`\nprueba-semanas-del-plan: ${n} pruebas, todo bien.`);
