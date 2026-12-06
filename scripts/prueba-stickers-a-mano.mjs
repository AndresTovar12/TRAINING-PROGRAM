/* UN WORKOUT DEL PLAN ANOTADO A MANO TAMBIÉN TIENE STICKERS (6 dic 2026, «Compartir no hace nada», punto 4).

   El caso: sin el cronómetro del entreno guiado no hay marcas con hora (`tramoDeLaSesion` da null) y `cargaSesionHecha` devolvía null: la hoja decía
   «Todavía no hay nada que contar» aunque el atleta hubiera anotado sus series. Ahora lo anotado (ejercicios, series, reps, kilos) sale en la ficha, sin tiempo.
   `entrenoAMano` (lib/stickers/ficha.js) es lo puro que usa `cargaSesionHecha`. */
import assert from 'node:assert/strict';
import { ficha, entrenoAMano } from '../src/lib/stickers/ficha.js';
import { catalogo } from '../src/lib/stickers/catalogo.js';

const dia = {
  day: 'Lun', name: 'Fuerza A',
  exercises: [
    { name: 'Back Squat', sets: '4', reps: '5' },
    { isNote: true, text: 'Calienta bien' },
    { name: 'Press banca', sets: '3', reps: '8' },
    { name: 'Remo', sets: '3', reps: '10' },
    { name: 'Peso muerto', sets: '3', reps: '5' },
  ],
};
// Squat con kilos y reps; press solo con reps; remo sin nada; peso muerto por vueltas (dos anotadas de tres).
const registro = {
  completed: true, completedAt: '2026-12-05T15:30:00.000Z',
  exercises: {
    0: { weight: '100', repsHechas: '5' },
    2: { repsHechas: '8' },
    3: {},
    4: { vueltas: { 0: { weight: '120', repsHechas: '5' }, 1: { weight: '130', repsHechas: '3' } } },
  },
};

const e = entrenoAMano({ registro, dia, nombre: 'Fuerza A', id: 'f1-w1-d0', unidadPeso: 'kg' });
assert.ok(e, 'lo anotado a mano da un entreno');
assert.equal(e.duracionS, null, 'sin tiempo: nadie lo midió');
assert.equal(e.inicioMs, Date.parse('2026-12-05T15:30:00.000Z'), 'el día: el de «Marcar como hecha»');
assert.equal(e.plan, true);
assert.deepEqual(e.guiado.lista.map((x) => x.n), ['Back Squat', 'Press banca', 'Peso muerto'], 'solo lo anotado, en el orden del día; la nota y el remo vacío no');
assert.equal(e.guiado.ejercicios, 3);
assert.equal(e.guiado.series, 4 + 3 + 2, 'squat y press: las series del plan; peso muerto: las vueltas anotadas');
assert.equal(e.guiado.volumen, 100 * 5 * 4 + (120 * 5 + 130 * 3), 'volumen: kilos × reps de cada serie');
assert.deepEqual(e.guiado.lista[0], { n: 'Back Squat', s: 4, r: 5, kg: 100, seg: null });
assert.deepEqual(e.guiado.lista[2], { n: 'Peso muerto', s: 2, r: 3, kg: 130, seg: null });

// La ficha sale con stickers y sin «N/A» ni tiempo inventado.
const f = ficha(e, Date.parse('2026-12-06T12:00:00Z'));
assert.ok(catalogo(f).length > 0, 'hay stickers');
assert.ok(!Object.values(f.datos).some((d) => /N\/A|undefined|NaN/.test(d.v)), 'nunca N/A');
assert.ok(!f.datos.tiempo && !f.datos.min, 'sin tiempo');

// Nada anotado: sigue sin haber nada que contar. Sin día o sin registro: tampoco truena.
assert.equal(entrenoAMano({ registro: { completed: true, exercises: { 3: {} } }, dia }), null);
assert.equal(entrenoAMano({ registro: { completed: true }, dia }), null);
assert.equal(entrenoAMano({ registro, dia: null }), null);
assert.equal(entrenoAMano({ registro: null, dia }), null);
// Sin fecha de «hecha»: la de hoy (como la ficha cuando no sabe la hora).
assert.ok(Number.isFinite(entrenoAMano({ registro: { exercises: { 0: { weight: '60' } } }, dia }).inicioMs));

console.log('prueba-stickers-a-mano: todo bien');
