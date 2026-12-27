/* Edad mínima: 13 años (encargo App Store, punto 5): la cuenta, el día de México y lo que contestan las funciones que crean cuentas. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fechaValida, hoyEnMexico, revisaFecha, tieneLaEdadMinima, TEXTO_MENOR } from '../src/lib/edadMinima.js';

const HOY = '2026-12-26';
assert.equal(tieneLaEdadMinima('2013-12-26', HOY), true, 'cumple 13 hoy');
assert.equal(tieneLaEdadMinima('2013-12-27', HOY), false, 'los cumple mañana');
assert.equal(tieneLaEdadMinima('2012-02-29', '2025-02-28'), false, '29 de febrero: todavía no');
assert.equal(tieneLaEdadMinima('2012-02-29', '2025-03-01'), true, '29 de febrero: ya');
for (const mala of ['', null, 'hola', '2013-02-30', '1899-12-31', '2026-12-27', '26/12/1990']) assert.equal(fechaValida(mala, HOY), false, `no es fecha: ${mala}`);
// A las 23:30 del 25 en México ya es 26 en UTC: manda el día de México.
assert.equal(hoyEnMexico(new Date('2026-12-26T05:30:00Z')), '2026-12-25');

assert.deepEqual(revisaFecha(undefined), { fecha: null, error: null }, 'una app vieja no manda la fecha y sigue');
assert.deepEqual(revisaFecha('1990-05-01'), { fecha: '1990-05-01', error: null });
const hoy = hoyEnMexico();
const menor = revisaFecha(`${Number(hoy.slice(0, 4)) - 10}-01-01`);
assert.equal(menor.error.codigo, 'MENOR_DE_EDAD'); assert.equal(menor.error.error, TEXTO_MENOR); assert.equal(menor.fecha, null);
assert.equal(revisaFecha('2013-02-30').error.codigo, 'FECHA_INVALIDA');

// Las dos funciones la revisan ANTES de crear o activar la cuenta.
for (const [f, crea] of [['signup', 'auth.admin.createUser('], ['activar-invitacion', 'auth.admin.updateUserById(']]) {
  const t = readFileSync(new URL(`../supabase/functions/${f}/index.ts`, import.meta.url), 'utf8');
  const i = t.indexOf('if (nacimiento.error) return json(');
  assert.ok(i > 0 && i < t.indexOf(crea), `${f} revisa la edad antes de crear`);
}
console.log('✓ edad mínima: todo bien');
