/* «Volver a empezar» un plan: la vuelta nueva sale sin palomitas y lo de antes no se pierde. `node scripts/prueba-volver-a-empezar.mjs`. */
import assert from 'node:assert/strict';
import { sesionParaOtraVuelta, sesionesParaOtraVuelta } from '../src/lib/vueltaNueva.js';
import { aplicarParche, diferencia } from '../src/lib/estadoPorPartes.js';
import { findPreviousWeight, historialDePeso, isoWeekKey, semanaDelAtleta } from '../src/lib/training-utils.js';
import { sesionesDelPlan } from '../src/lib/entrenosDelPlan.js';
import { sesionesGuiadas } from '../src/lib/metricas/porSerie.js';
import { calendarioDelPlan } from '../src/lib/semanasDelPlan.js';
import { entrenoCompleto } from '../src/lib/metricas/entrenoCompleto.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const ms = (d, h = 12) => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x, h).getTime(); };
const iso = (d, h) => new Date(ms(d, h)).toISOString();
const dia = (day) => ({ day, name: 'Pierna', cat: 'gym', exercises: [{ name: 'Sentadilla', sets: 3, reps: '8', carga: true }] });
const fases = [{ id: 'f1', name: 'Base', weekData: [1, 2, 3].map((num) => ({ num, days: [dia('Lun'), dia('Mié')] })) }];
const guiado = (d) => ({ v: 1, nombre: 'Pierna', inicio: ms(d, 11), fin: ms(d, 12), hechos: { '0.1.0': { n: 'Sentadilla', t: ms(d, 11) + 600000 } }, saltados: {}, empezados: {} });
const hecha = (d, kg, mas) => ({ completed: true, completedAt: iso(d), entreno: guiado(d), exercises: { 0: { weight: String(kg), repsHechas: '8' } }, ...mas });

// La vuelta pasada (nov): seis sesiones, una marcada a mano y una con pesos escritos sin finalizar. La nueva empieza el lunes 28 de diciembre.
const HOY = '2026-12-28';
const antes = {
  'f1-w1-d0': hecha('2026-11-02', 60, { notes: 'Me costó', delReloj: { id: 'r1', en: ms('2026-11-02') } }),
  'f1-w1-d1': hecha('2026-11-04', 62),
  'f1-w2-d0': hecha('2026-11-09', 65),
  'f1-w2-d1': { completed: true, completedAt: iso('2026-11-11') },
  'f1-w3-d0': hecha('2026-11-16', 70),
  'f1-w3-d1': { exercises: { 0: { weight: '72' } } },
};
const copia = structuredClone(antes);
const nueva = sesionesParaOtraVuelta(antes, { inicio: HOY, ahora: ms(HOY) });
const estado = (s) => ({ 'wr:sessions@compra:x': s });
const programas = [{ clave: 'compra:x', phases: fases, kind: 'periodized' }];
const cursor = { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: isoWeekKey(new Date(ms(HOY))), motivo: 'de-nuevo' };

console.log('Volver a empezar un plan');
prueba('ninguna sesión queda hecha, ni con avance, y lo de antes no se cambia', () => {
  assert.ok(Object.values(nueva).every((r) => !r.completed && !r.completedAt && !r.entreno && !r.exercises && !r.notes && !r.delReloj));
  assert.deepEqual(antes, copia, 'no muta');
  assert.ok(semanaDelAtleta(fases, 'periodized', cursor, antes, new Date(ms(HOY))).dias.some((d) => d.estado === 'hecha'), 'este era el problema');
  assert.ok(semanaDelAtleta(fases, 'periodized', cursor, nueva, new Date(ms(HOY))).dias.every((d) => d.estado !== 'hecha'));
});
prueba('todo lo de la vez pasada se guarda: entreno, pesos, nota, reloj y lo que no finalizó', () => {
  assert.deepEqual(nueva['f1-w1-d0'].anteriores, [{ completedAt: antes['f1-w1-d0'].completedAt, entreno: antes['f1-w1-d0'].entreno, exercises: antes['f1-w1-d0'].exercises, delReloj: antes['f1-w1-d0'].delReloj, notes: 'Me costó' }]);
  assert.deepEqual(nueva['f1-w3-d1'].anteriores, [{ completedAt: null, exercises: { 0: { weight: '72' } } }]);
});
prueba('«Tus entrenos» y las métricas del coach enseñan los mismos entrenos, con los mismos días', () => {
  const fechas = (lista) => lista.map((x) => x.s.inicio).sort();
  assert.equal(sesionesDelPlan(estado(antes), programas).length, 5);
  assert.deepEqual(fechas(sesionesDelPlan(estado(nueva), programas)), fechas(sesionesDelPlan(estado(antes), programas)));
  assert.ok(sesionesDelPlan(estado(nueva), programas).every((x) => x.lugar), 'cada uno sabe qué día del plan fue');
  assert.deepEqual(sesionesGuiadas(estado(nueva)).map((s) => s.inicio), sesionesGuiadas(estado(antes)).map((s) => s.inicio));
  assert.equal(entrenoCompleto({ registro: nueva['f1-w1-d0'], dia: fases[0].weekData[0].days[0] }).veces_anteriores[0].nota_del_atleta, 'Me costó');
});
prueba('«la vez pasada» recuerda el último peso de la otra vuelta; en cuanto hay uno de esta, manda ese', () => {
  assert.equal(findPreviousWeight(fases, nueva, 'Sentadilla', { actual: 'f1-w1-d0' }).weight, '70');
  const conUna = { ...nueva, 'f1-w1-d0': { ...nueva['f1-w1-d0'], ...hecha('2026-12-28', 64) } };
  assert.equal(findPreviousWeight(fases, conUna, 'Sentadilla', { actual: 'f1-w1-d1' }).weight, '64');
  assert.equal(findPreviousWeight(fases, conUna, 'Sentadilla', { actual: 'f1-w1-d0' }).weight, '70', 'no el que acaba de anotar');
  assert.equal(findPreviousWeight(fases, antes, 'Sentadilla', { actual: 'f1-w1-d0' }), null, 'sin veces anteriores, como siempre');
});
prueba('el progreso del ejercicio conserva todos los pesos, en orden, con los de la vuelta nueva al final', () => {
  const conUna = { ...nueva, 'f1-w1-d0': { ...nueva['f1-w1-d0'], ...hecha('2026-12-28', 64) } };
  assert.deepEqual(historialDePeso(fases, conUna, 'Sentadilla').map((r) => r.kilos), [72, 60, 62, 65, 70, 64]);
  assert.deepEqual(historialDePeso(fases, antes, 'Sentadilla').map((r) => r.kilos), [60, 62, 65, 70, 72], 'sin veces anteriores, el orden del plan');
});
prueba('el calendario: esta semana y las que vienen salen limpias; las de noviembre siguen hechas', () => {
  const cal = calendarioDelPlan({ fases, cursor, sesiones: nueva, hoy: HOY });
  const estados = (lunes) => cal.semana(lunes).dias.map((d) => d.estado).join(' ');
  assert.equal(estados('2026-12-28'), 'hoy libre viene libre libre libre libre');
  assert.equal(estados('2027-01-04'), 'viene libre viene libre libre libre libre');
  assert.equal(estados('2026-11-02'), 'hecha libre hecha libre libre libre libre');
  assert.equal(estados('2026-11-09'), 'hecha libre hecha libre libre libre libre');
});
prueba('el entreno que está en curso no se toca', () => {
  const corriendo = { entreno: { v: 1, inicio: ms(HOY, 11), hechos: { '0.1.0': { n: 'x', t: ms(HOY, 11) + 60000 } }, saltados: {} } };
  const r = sesionesParaOtraVuelta({ ...antes, 'f1-w3-d1': corriendo }, { inicio: HOY, ahora: ms(HOY) });
  assert.equal(r['f1-w3-d1'], corriendo);
  assert.equal(r['f1-w1-d0'].completed, false);
});
prueba('una rutina que se repite: solo se limpia desde la semana en que empieza', () => {
  const [pasada, esta] = ['2026-12-21', HOY].map((d) => `wk-${isoWeekKey(new Date(ms(d)))}-d0`);
  const s = { [pasada]: hecha('2026-12-21', 50), [esta]: hecha(HOY, 52) };
  const hoy = sesionesParaOtraVuelta(s, { kind: 'weekly', inicio: HOY, ahora: ms(HOY, 20) });
  assert.equal(hoy[pasada], s[pasada]);
  assert.equal(hoy[esta].completed, false);
  assert.equal(sesionesParaOtraVuelta(s, { kind: 'weekly', inicio: '2027-01-04', ahora: ms(HOY, 20) }), s, 'si empieza el otro lunes, esta semana se queda');
});
prueba('dos veces seguidas no duplica, sin nada no cambia, y varias vueltas se juntan (hasta 20)', () => {
  assert.equal(sesionesParaOtraVuelta(nueva, { inicio: HOY, ahora: ms(HOY) }), nueva);
  assert.equal(sesionesParaOtraVuelta(null), null);
  let r = antes['f1-w1-d0'];
  for (let i = 0; i < 25; i += 1) r = { ...sesionParaOtraVuelta(r), ...hecha('2026-12-28', 60 + i) };
  assert.equal(r.anteriores.length, 20);
});
prueba('se guarda en la base por partes y llega completo', () => {
  assert.deepEqual(aplicarParche(estado(antes), diferencia(estado(antes), estado(nueva))), estado(nueva));
});
console.log(`prueba-volver-a-empezar: ${n} pruebas, todo bien`);
