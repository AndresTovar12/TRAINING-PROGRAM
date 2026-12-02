// Arreglos al entrenar (1 dic 2026): lo que dicen los círculos, el aviso al terminar una serie y la pastilla del descanso.
// Corre: node scripts/prueba-indicador-de-series.mjs
import assert from 'node:assert/strict';
import { avisoDeHecha, cuentaDelPaso, descansoDelPaso, textoDeAvance, tiempoDeDescanso } from '../src/lib/enQueVas.js';
import { pasosDeLaLista } from '../src/lib/pasosDeLaLista.js';
import { pasosDeLaSesion } from '../src/lib/entreno.js';

let n = 0;
const ok = (t) => { n += 1; console.log(`OK  ${t}`); };

/* La línea chica bajo los círculos */
{
  assert.equal(textoDeAvance('Serie', 1, 3), 'Faltan 3');
  assert.equal(textoDeAvance('Serie', 2, 3), '1 hecha · faltan 2');
  assert.equal(textoDeAvance('Serie', 3, 5), '2 hechas · faltan 3');
  assert.equal(textoDeAvance('Serie', 3, 3), 'Última serie');
  assert.equal(textoDeAvance('Vuelta', 2, 3), '1 hecha · faltan 2');
  assert.equal(textoDeAvance('Tramo', 13, 30), '12 hechos · faltan 18');
  assert.equal(textoDeAvance('Sprint', 2, 4), '1 hecho · faltan 3');
  assert.equal(textoDeAvance('Sprint', 4, 4), 'Último sprint');
  assert.equal(textoDeAvance('Serie', 1, 1), '', 'una sola: nada');
  ok('«Faltan 3», «1 hecha · faltan 2», «Última serie», «12 hechos · faltan 18»');
}

/* El aviso chico y los tiempos del descanso */
{
  assert.equal(avisoDeHecha({ rotulo: 'Serie', n: 1 }), 'Serie 1 hecha');
  assert.equal(avisoDeHecha({ rotulo: 'Sprint', n: 2 }), 'Sprint 2 hecho');
  assert.equal(avisoDeHecha({ rotulo: 'Vuelta', n: 2 }), 'Vuelta 2 hecha');
  assert.equal(tiempoDeDescanso(30), '30 s');
  assert.equal(tiempoDeDescanso(120), '2 min');
  assert.equal(tiempoDeDescanso(90), '1:30');
  ok('«✓ Serie 1 hecha» y «Descanso de 30 s / 2 min / 1:30»');
}

/* Bi-series y circuitos cuentan la vuelta */
{
  const plan = pasosDeLaSesion({ day: 'L', name: 'x', cat: 'gym', exercises: [{ name: 'Sentadilla', sets: '3', reps: '8', set: 1 }, { name: 'Dominadas', sets: '3', reps: '8', set: 1 }, { name: 'Press', sets: '3', reps: '5' }] });
  const a = plan.pasos.find((p) => p.nombre === 'Sentadilla' && p.vuelta === 2);
  assert.deepEqual(cuentaDelPaso(a), { rotulo: 'Vuelta', n: 2, de: 3, extra: '' });
  const solo = plan.pasos.find((p) => p.nombre === 'Press' && p.vuelta === 1);
  assert.equal(cuentaDelPaso(solo).rotulo, 'Serie');
  ok('bi-serie: «Vuelta 2 de 3»; un ejercicio solo: «Serie»');
}

/* La pastilla del descanso en técnica de carrera */
{
  const dia = (du, dq = '') => ({ tramos: [{ k: 'tec', sets: [{ veces: 3, items: [{ name: 'A Skips', q: '20', u: 'yd', du, dq }] }] }] });
  const en = (d) => { const { pasos } = pasosDeLaLista(d); return { plan: { pasos }, serie: (v) => pasos.find((p) => p.tipo === 'ejercicio' && p.vuelta === v) }; };
  let x = en(dia('camina'));
  assert.deepEqual(descansoDelPaso(x.plan, x.serie(1)), { tipo: 'camina', texto: 'Regreso caminando' });
  x = en(dia('trota'));
  assert.deepEqual(descansoDelPaso(x.plan, x.serie(2)), { tipo: 'trota', texto: 'Regreso trotando' });
  assert.equal(descansoDelPaso(x.plan, x.serie(3)), null, 'en la última serie no sale');
  x = en(dia('s', '30'));
  assert.deepEqual(descansoDelPaso(x.plan, x.serie(1)), { tipo: 'tiempo', texto: 'Descanso de 30 s' });
  x = en(dia('min', '2'));
  assert.deepEqual(descansoDelPaso(x.plan, x.serie(1)), { tipo: 'tiempo', texto: 'Descanso de 2 min' });
  x = en(dia('nada'));
  assert.deepEqual(descansoDelPaso(x.plan, x.serie(1)), { tipo: 'directo', texto: 'Sin descanso: sigue directo' });
  assert.equal(descansoDelPaso(x.plan, null), null);
  ok('técnica: regreso caminando / trotando, 30 s, 2 min, sin descanso, y nada en la última serie');
}

console.log(`\nTodo bien: ${n} grupos del indicador de series`);
