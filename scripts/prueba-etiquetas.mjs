// Editar etiquetas (3 dic 2026): los tonos de la tarjeta y el cambio de la copia en las sesiones. `node scripts/prueba-etiquetas.mjs`
import assert from 'node:assert/strict';
import { tonosDeEtiqueta, reetiqueta } from '../src/lib/etiquetas.js';

const COLORES_TIPO = ['#A480FF', '#FFA047', '#3DD9A0', '#5DA0FF', '#F2555A', '#00B3C7', '#EC7FB0', '#22C08A', '#F0A81F', '#9090A0'];
const calidos = new Set(['#FFA047', '#F0A81F']);
for (const c of COLORES_TIPO) {
  const t = tonosDeEtiqueta(c);
  assert.ok(t, c);
  assert.ok(t.contraste >= (calidos.has(c) ? 3.6 : 4.6), `${c}: contraste ${t.contraste.toFixed(2)}`);
}
assert.equal(tonosDeEtiqueta('red'), null, 'un color que no es #RRGGBB no da tonos');

// Propia por id y por nombre viejo (sesión de antes, sin catTipoId): las dos cambian y la segunda gana su id.
const plan = { phases: [{ weekData: [{ days: [
  { day: 'Lun', name: 'A', cat: 'otro', catNombre: 'Boxeo', catColor: '#111111', catIcono: 'guante', catTipoId: 't1' },
  { day: 'Mar', name: 'B', cat: 'otro', catNombre: ' boxéo ', catColor: '#111111' },
  { day: 'Mié', name: 'C', cat: 'otro', catNombre: 'Boxeo', catTipoId: 'otro-id' },
  { day: 'Jue', name: 'D', cat: 'gym' },
] }] }] };
const nuevo = { nombre: 'Box', color: '#F2555A', icono: 'guante' };
const p2 = reetiqueta(plan, { modo: 'propio', tipoId: 't1', viejo: 'Boxeo', nuevo });
const d = p2.phases[0].weekData[0].days;
assert.deepEqual([d[0].catNombre, d[1].catNombre, d[2].catNombre], ['Box', 'Box', 'Boxeo'], 'otra etiqueta con el mismo nombre pero otro id no cambia');
assert.equal(d[1].catTipoId, 't1', 'la de antes se queda con su id');
assert.equal(d[3], plan.phases[0].weekData[0].days[3], 'lo que no cambia es el mismo objeto');

// De la app: pone la copia y «Volver al original» la quita.
const conCopia = reetiqueta(plan, { modo: 'app', slug: 'gym', nuevo: { nombre: 'Pesas', color: '#5DA0FF', icono: null } });
assert.equal(conCopia.phases[0].weekData[0].days[3].catNombre, 'Pesas');
const original = reetiqueta(conCopia, { modo: 'app', slug: 'gym', nuevo: null });
assert.deepEqual(original.phases[0].weekData[0].days[3], { day: 'Jue', name: 'D', cat: 'gym' });

// Un objeto que solo trae `cat` (no es una sesión) no se toca.
const raro = { cat: 'gym', algo: 1 };
assert.equal(reetiqueta(raro, { modo: 'app', slug: 'gym', nuevo }), raro);
console.log('Todo bien: etiquetas (10 colores, propias por id y por nombre, de la app y su original)');
