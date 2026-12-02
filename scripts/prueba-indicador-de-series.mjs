// Arreglos al entrenar (1 dic 2026): lo que dicen los círculos, el aviso al terminar una serie y la pastilla del descanso.
// Corre: node scripts/prueba-indicador-de-series.mjs
import assert from 'node:assert/strict';
import { avisoDeHecha, cuentaDelPaso, descansoDelPaso, textoDeAvance, tiempoDeDescanso } from '../src/lib/enQueVas.js';
import { pasosDeLaLista } from '../src/lib/pasosDeLaLista.js';
import { pasosDeLaSesion } from '../src/lib/entreno.js';
import { anchoDeCirculos, cabenBien, formaDeLaFila, medidasDeCirculos } from '../src/lib/circulosDeSeries.js';

let n = 0;
const ok = (t) => { n += 1; console.log(`OK  ${t}`); };

/* La línea chica bajo los círculos (2 dic: sin «1 hecha ·», los círculos ya lo enseñan) */
{
  assert.equal(textoDeAvance('Serie', 1, 3), 'Faltan 3');
  assert.equal(textoDeAvance('Serie', 2, 3), 'Faltan 2');
  assert.equal(textoDeAvance('Serie', 3, 3), 'Última serie');
  assert.equal(textoDeAvance('Tramo', 13, 30), 'Faltan 18');
  assert.equal(textoDeAvance('Sprint', 4, 4), 'Último sprint');
  assert.equal(textoDeAvance('Serie', 1, 1), '', 'una sola: nada');
  ok('«Faltan 3», «Faltan 2», «Última serie»');
}

/* Los círculos: el orden de la sección C */
{
  // 1. Caben de 26 pt: se quedan igual.
  assert.equal(medidasDeCirculos(200, 3).base, 26);
  // 2. Hasta 15 % más chicos (22 pt): se achican y se quedan.
  const justo26 = 3 * 26 + 2 * 10 + 8; // 106
  assert.equal(medidasDeCirculos(justo26, 3).base, 26);
  assert.equal(medidasDeCirculos(justo26 - 1, 3).base, 22);
  assert.equal(cabenBien(justo26 - 1, 3), true, '22 pt todavía es «bien»');
  // 3 y 4. Más chicos que 22 ya no es «bien» (la pantalla prueba otro acomodo) y bajan hasta 10 pt; luego la barra.
  const m18 = medidasDeCirculos(85, 3);
  assert.equal(m18.base, 18);
  assert.equal(cabenBien(85, 3), false);
  assert.equal(formaDeLaFila(85, 3), 'chicos');
  assert.equal(formaDeLaFila(40, 6), 'barra', 'ni de 10 pt: barra');
  assert.equal(formaDeLaFila(400, 15), 'barra', 'más de 12: barra');
  assert.equal(cabenBien(50, 15), true, 'la barra siempre cabe');
  // Con la letra más grande (`--k`), todo se mide más grande.
  assert.equal(medidasDeCirculos(200, 4, 1.4).s, 26 * 1.4);
  ok('26 → 22 (se queda) → otro acomodo → puntos → barra; todo por k');
}

/* Nunca se salen de su tarjeta, y el anillo nunca toca al vecino */
{
  let revisadas = 0;
  for (const k of [0.74, 1, 1.4, 1.8]) {
    for (let W = 20; W <= 420; W += 3) {
      for (let de = 2; de <= 12; de += 1) {
        const m = medidasDeCirculos(W, de, k);
        if (!m) continue;
        revisadas += 1;
        assert.ok(anchoDeCirculos(m, de) <= W + 0.01, `se salen: W=${W} de=${de} k=${k}`);
        assert.ok(m.gap >= 2 * m.p + 2 * k - 0.01, `el anillo toca al vecino: W=${W} de=${de} k=${k}`);
        assert.ok(m.lineas, 'siempre con línea (el mismo estilo en todas las tarjetas)');
      }
    }
  }
  ok(`nunca se salen (${revisadas} combinaciones de ancho, series y letra)`);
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
