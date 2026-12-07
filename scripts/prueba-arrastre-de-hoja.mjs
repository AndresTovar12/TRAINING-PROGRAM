/* LA HOJA QUE BAJA CON EL DEDO (7 dic 2026). La regla de la hoja de stickers (`HojaDeStickers`), ahora compartida con el editor de foto
   (`EditorDeCarrete`), que solo se cerraba tocando el velo o con «Listo». Lo puro: `src/lib/arrastreDeHoja.js`. */
import assert from 'node:assert/strict';
import { resiste, cierraAlSoltar, opacidadDelVelo, UMBRAL_PX, VELOCIDAD } from '../src/lib/arrastreDeHoja.js';

assert.equal(UMBRAL_PX, 120);
assert.equal(VELOCIDAD, 0.11);
// Hacia abajo sigue al dedo; hacia arriba se resiste (como en HojaDeStickers: -(|dy|·60)/(60+|dy|)).
assert.equal(resiste(80), 80);
assert.equal(resiste(-60), -30);
assert.ok(resiste(-1000) > -60, 'hacia arriba nunca pasa de 60 px');
// Al soltar: más de 120 px o rápido cierra; si no, regresa.
assert.equal(cierraAlSoltar(121, 0), true);
assert.equal(cierraAlSoltar(120, 0), false);
assert.equal(cierraAlSoltar(30, 0.2), true, 'un jalón rápido cierra aunque sea corto');
assert.equal(cierraAlSoltar(30, 0.05), false);
assert.equal(cierraAlSoltar(-40, 0.5), true, 'la velocidad manda, como en HojaDeStickers');
// El velo se aclara mientras baja.
assert.equal(opacidadDelVelo(0, 600), 1);
assert.ok(opacidadDelVelo(270, 600) < 1 && opacidadDelVelo(270, 600) > 0);
assert.equal(opacidadDelVelo(1000, 600), 0);
assert.equal(opacidadDelVelo(-50, 600), 1, 'hacia arriba no se aclara');

console.log('prueba-arrastre-de-hoja: todo bien');
