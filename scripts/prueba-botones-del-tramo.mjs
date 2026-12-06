// Los botones de la pantalla del tramo (auditoría del 4 dic 2026, falla 1): ningún botón visible puede quedarse sin hacer nada, y toda pausa se puede quitar
// desde la misma pantalla, haya o no hoja de opciones (los lapsos del Set con reloj no tienen hoja). Ver `src/lib/botonesDelTramo.js`.
import assert from 'node:assert/strict';
import { botonesDelTramo } from '../src/lib/botonesDelTramo.js';

const ACCIONES = ['empezar', 'cancelar', 'seguirResultado', 'pausa', 'reanudar', 'llegue', 'cambiar'];
const todos = (b) => [b.aparte, b.grande].filter(Boolean);
const valida = (b, caso) => todos(b).forEach((x) => assert.ok(ACCIONES.includes(x.accion), `${caso}: «${x.texto}» no hace nada`));

// En pausa y SIN hoja (lapsos): debe haber un botón que quite la pausa.
for (const fin of ['auto', 'manual']) {
  const b = botonesDelTramo({ fase: 'corriendo', fin, pausado: true, conHoja: false });
  valida(b, `pausa sin hoja ${fin}`);
  assert.ok(todos(b).some((x) => x.accion === 'reanudar'), `pausa sin hoja (${fin}): falta «Seguir»`);
  assert.ok(!todos(b).some((x) => x.accion === 'pausa'), `pausa sin hoja (${fin}): «Pausar» ya no hace nada`);
}
// En pausa CON hoja: la hoja trae «Seguir»; los botones siguen sirviendo.
valida(botonesDelTramo({ fase: 'corriendo', fin: 'auto', pausado: true, conHoja: true }), 'pausa con hoja');
// Corriendo: Automático solo «Pausar»; Manual (o atorado) «Pausar» y «Llegué».
assert.deepEqual(todos(botonesDelTramo({ fase: 'corriendo', fin: 'auto', pausado: false, conHoja: false })).map((x) => x.accion), ['pausa']);
assert.deepEqual(todos(botonesDelTramo({ fase: 'corriendo', fin: 'manual', pausado: false, conHoja: false })).map((x) => x.accion), ['pausa', 'llegue']);
assert.deepEqual(todos(botonesDelTramo({ fase: 'corriendo', fin: 'auto', atorado: true, pausado: false, conHoja: false })).map((x) => x.accion), ['pausa', 'llegue']);
// Antes, en la cuenta y al llegar.
assert.equal(botonesDelTramo({ fase: 'antes', fin: 'manual' }).grande.accion, 'empezar');
assert.equal(botonesDelTramo({ fase: 'cuenta', fin: 'manual' }).grande.accion, 'cancelar');
assert.equal(botonesDelTramo({ fase: 'llego', fin: 'auto', lleno: true }).grande.accion, 'seguirResultado');
// Al llegar, «Cambiar» el resultado vuelve (Andrés, 4 dic), si se puede anotar.
assert.equal(botonesDelTramo({ fase: 'llego', fin: 'auto', lleno: true, conCambiar: true }).aparte?.accion, 'cambiar');
assert.equal(botonesDelTramo({ fase: 'llego', fin: 'auto', lleno: true, conCambiar: false }).aparte, null);
// Todas las combinaciones: ningún botón sin acción.
for (const fase of ['antes', 'cuenta', 'corriendo', 'llego']) for (const fin of ['auto', 'manual', null]) for (const pausado of [false, true]) for (const conHoja of [false, true]) for (const atorado of [false, true]) {
  valida(botonesDelTramo({ fase, fin, pausado, conHoja, atorado, lleno: fase === 'llego' }), `${fase}/${fin}/${pausado}/${conHoja}/${atorado}`);
}
console.log('prueba-botones-del-tramo: todo bien');
