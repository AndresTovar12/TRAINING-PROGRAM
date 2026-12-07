/* POR QUÉ SALIÓ «GRABA CON LA CÁMARA DEL TELÉFONO» (7 dic 2026). Hay 4 caminos a esa pantalla; antes se tiraba la razón y nadie sabía cuál pasó.
   Ahora cada uno manda un código corto y el error real (`razonDeCamara`), y la pantalla lo enseña en letra chica.
   Y la red de seguridad: si la cámara con micrófono falla por CUALQUIER error, se reintenta una vez sin micrófono (`reintentaSinMicrofono`). */
import assert from 'node:assert/strict';
import { razonDeCamara, reintentaSinMicrofono, CAMINO } from '../src/lib/razonDeCamara.js';

assert.deepEqual(Object.values(CAMINO), ['1', '2', '3', '4'], 'los 4 caminos, con su número');
assert.equal(razonDeCamara(CAMINO.sinGrabador), '1');
const e = Object.assign(new Error('Could not start video source'), { name: 'NotReadableError' });
assert.equal(razonDeCamara(CAMINO.noAbrio, e), '2 NotReadableError: Could not start video source');
assert.equal(razonDeCamara(CAMINO.sinImagen, null, 'pesa 1200 bytes'), '3 pesa 1200 bytes');
assert.equal(razonDeCamara(CAMINO.tocoElBoton, null, 'No se pudo empezar a grabar.'), '4 No se pudo empezar a grabar.');
assert.equal(razonDeCamara('2', 'texto suelto'), '2 texto suelto', 'un error que no es Error también se guarda');
assert.ok(razonDeCamara('2', Object.assign(new Error('x'.repeat(400)), { name: 'E' })).length <= 160, 'corto: cabe en una foto');

// El reintento sin micrófono: con CUALQUIER error, si se pidió con sonido. Sin sonido no hay nada que quitar.
assert.equal(reintentaSinMicrofono({ name: 'NotAllowedError' }, true), true);
assert.equal(reintentaSinMicrofono({ name: 'NotReadableError' }, true), true, 'antes solo con NotAllowed');
assert.equal(reintentaSinMicrofono({ name: 'OverconstrainedError' }, true), true);
assert.equal(reintentaSinMicrofono(new Error('raro'), true), true);
assert.equal(reintentaSinMicrofono({ name: 'NotReadableError' }, false), false);

console.log('prueba-razon-de-camara: todo bien');
