// «Fin de cada tramo» (3 dic 2026): cuándo se pregunta, la fila fija y cómo termina cada tramo. Ver `src/lib/finDeTramo.js`.
import assert from 'node:assert/strict';
import { AUTOMATICO, MANUAL, finDeTramoDeLaSesion, finDelTramo, lineasDeLaHoja, pastillaDelTramo, textoDelFinAutomatico } from '../src/lib/finDeTramo.js';

const dist = (m, extra = {}) => ({ tipo: 'ejercicio', termina: { por: 'distancia', min: m, cantidad: String(m), unidad: 'm' }, ...extra });
const tiempo = { tipo: 'ejercicio', termina: { por: 'tiempo', min: 60 } };
const gym = { tipo: 'ejercicio', termina: { por: 'reps', min: 8 } };

// Se pregunta con un tramo de 200 m o más; gym o solo tramos cortos, no.
assert.deepEqual(finDeTramoDeLaSesion({ pasos: [dist(400), tiempo] }), { pregunta: true, fija: null });
assert.deepEqual(finDeTramoDeLaSesion({ pasos: [gym, tiempo] }), { pregunta: false, fija: null });
assert.deepEqual(finDeTramoDeLaSesion({ pasos: [dist(100), gym] }), { pregunta: false, fija: { sub: 'En menos de 200 m no se mide bien.' } });
// Caminadora: con el reloj se pregunta; solo con el teléfono, fila fija.
assert.equal(finDeTramoDeLaSesion({ pasos: [dist(1000, { sinGps: true })] }, 'ambos').pregunta, true);
assert.deepEqual(finDeTramoDeLaSesion({ pasos: [dist(1000, { sinGps: true })] }, 'telefono'), { pregunta: false, fija: { sub: 'En caminadora el teléfono no mide.' } });
// Lapsos por distancia de un Set con reloj cuentan.
assert.equal(finDeTramoDeLaSesion({ pasos: [{ tipo: 'reloj', deLapsos: true, tramos: [{ tipo: 'trabajo', seg: null, metros: 400 }] }] }).pregunta, true);

// Cada tramo.
assert.equal(finDelTramo(dist(400), { elegido: AUTOMATICO }), AUTOMATICO);
assert.equal(finDelTramo(dist(400), { elegido: MANUAL }), MANUAL);
assert.equal(finDelTramo(dist(100), { elegido: AUTOMATICO }), MANUAL, 'menos de 200 m: siempre manual');
assert.equal(finDelTramo(dist(400, { sinGps: true }), { elegido: AUTOMATICO, aparato: 'telefono' }), MANUAL, 'caminadora solo con el teléfono');
assert.equal(finDelTramo(dist(400, { sinGps: true }), { elegido: AUTOMATICO, aparato: 'ambos' }), AUTOMATICO, 'caminadora con el reloj');
assert.equal(finDelTramo(tiempo, { elegido: AUTOMATICO }), null, 'por tiempo: como siempre');
assert.equal(pastillaDelTramo(dist(100), AUTOMATICO), 'Menos de 200 m: manual');
assert.equal(pastillaDelTramo(dist(100), MANUAL), null);
assert.equal(pastillaDelTramo(dist(400), AUTOMATICO), null);
assert.equal(textoDelFinAutomatico(dist(400)), 'Fin automático al completar 400 m');

// Las líneas grises.
assert.deepEqual(lineasDeLaHoja('ambos'), { manual: 'Tocas «Llegué» en el reloj o el teléfono', auto: 'Lo mide tu reloj' });
assert.deepEqual(lineasDeLaHoja('telefono'), { manual: 'Tocas «Llegué»', auto: 'Lo mide el GPS de tu teléfono' });
assert.deepEqual(lineasDeLaHoja('reloj'), { manual: 'Tocas «Llegué» en el reloj', auto: 'Lo mide tu reloj' });

console.log('prueba-fin-de-tramo: todo bien');
