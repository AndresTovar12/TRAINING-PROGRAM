/* Pruebas del APPLE WATCH SIN EL IPHONE (1 nov 2026, encargo «inicio, sin conexión y reloj», parte 3; ver `src/lib/relojSinTelefono.js` y
   `docs/entreno-y-reloj.md`, sección 10): `node scripts/prueba-reloj-sin-iphone.mjs`.
   Sin reloj, sin iPhone, sin red: lo que viaja en el contexto de WatchConnectivity (el plan), lo que el reloj devuelve (el resultado), cómo entra a la cola y
   al estado, y que nada llegue dos veces (lo de Salud que ya llegó del reloj se salta). */
import assert from 'node:assert/strict';
import {
  BUNDLE_DEL_RELOJ, MARCA_DEL_RELOJ, MAX_BYTES_DEL_PLAN, TIPO_PULSO_DEL_RELOJ, TIPO_SESION_DEL_RELOJ, aplicaSesionDelReloj, catalogoParaElReloj, conLlegado,
  cosaDelReloj, crudoDelReloj, enCursoDelReloj, esDelRelojDeTrainingLab, fechasDelReloj, firmaDelPlan, kilosDelPaso, leeResultado, llegoDelReloj, pasosParaElReloj,
  idDeSesionDelReloj, natacionDe, planParaElReloj, preparaLibreDelReloj, saltaLosDelReloj, sesionParaElReloj,
} from '../src/lib/relojSinTelefono.js';
import { leeAvance, marcaListo, pasosDeLaSesion, terminaEntreno, vistaDelEntreno } from '../src/lib/entreno.js';
import { aplicaLoDelReloj, leeToqueDelReloj } from '../src/lib/relojGuiado.js';
import { readFileSync } from 'node:fs';
import { construyeActividad, preparaEntreno, separaRepetidos } from '../src/lib/metricas/construye.js';
import { estimaUmbrales } from '../src/lib/metricas/calculos.js';
import { claveDeLaCola, creaCola } from '../src/lib/colaDeSubida.js';
import { CATALOGO } from '../src/lib/actividades.js';
import { catalogo } from '../src/lib/stickers/catalogo.js';
import { entrenoDeActividad, ficha } from '../src/lib/stickers/ficha.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const vuelta = () => new Promise((r) => { setImmediate(r); });
const ex = (name, o = {}) => ({ name, ...o });

const USUARIO = '11111111-2222-3333-4444-555555555555';
const UUID_1 = 'A1B2C3D4-0000-4000-8000-000000000001';
const UUID_2 = 'A1B2C3D4-0000-4000-8000-000000000002';

// Un día del plan como lo escribe el coach: un peso fijo, uno por % del 1RM, «por lado», descansos en seg y en min, y una plancha por tiempo.
const fuerza = {
  day: 'Sáb', name: 'Fuerza · tren inferior · ~50 min', cat: 'gym',
  exercises: [
    ex('Back Squat', { sets: '4', reps: '8', intensity: '75%', descanso: '90 seg', descansoSet: '2 min' }),
    ex('Peso muerto rumano', { sets: '3', reps: '10', intensity: '50 kg', descanso: '75 seg', descansoSet: '2 min' }),
    ex('Zancada búlgara', { sets: '3', reps: '8', porLado: true, intensity: '16 kg', descanso: '60 seg' }),
    ex('Plancha', { sets: '2', reps: '30', unidad: 'seg', descanso: '45 seg' }),
  ],
};
const ONE_RMS = { back_squat: 100 };

console.log('1. Del iPhone al reloj: el plan');
const pasos = pasosParaElReloj(fuerza, { oneRMs: ONE_RMS, unidad: 'kg' });
const delPlan = pasosDeLaSesion(fuerza);
prueba('los pasos del reloj son los MISMOS del iPhone (mismas claves, mismo orden): lo que marca el reloj es el mismo avance', () => {
  assert.deepEqual(pasos.map((p) => p.c), delPlan.pasos.map((p) => p.clave));
  assert.equal(pasos[0].c, '0.1.0');
  assert.equal(pasos[1].c, 'd.0.1.0');
  assert.equal(pasos[0].t, 'e');
  assert.equal(pasos[1].t, 'd');
});
prueba('cada serie trae su ejercicio, su vuelta, sus reps, sus kilos (del 1RM o fijos), si lleva peso y si va «por lado»', () => {
  const squat = pasos[0];
  assert.equal(squat.n, 'Back Squat');
  assert.equal(squat.v, 1);
  assert.equal(squat.vs, 4);
  assert.equal(squat.reps, '8');
  assert.equal(squat.rv, 8);
  assert.equal(squat.u, 'reps');
  assert.equal(squat.kg, '75', '75 % de 100 kg');
  assert.equal(squat.pv, 75);
  assert.equal(squat.aprox, true, 'sale del 1RM: es aproximado');
  assert.equal(squat.peso, true);
  const rdl = pasos.find((p) => p.n === 'Peso muerto rumano');
  assert.equal(rdl.kg, '50');
  assert.equal(rdl.aprox, undefined);
  const bulgara = pasos.find((p) => p.n === 'Zancada búlgara');
  assert.equal(bulgara.lado, true);
  const plancha = pasos.find((p) => p.n === 'Plancha');
  assert.equal(plancha.u, 'seg');
  assert.equal(plancha.seg, 30, 'un paso por tiempo dice sus segundos');
  assert.equal(plancha.kg, undefined);
});
prueba('el nombre de cada paso viaja tal cual lo corta el iPhone (con sus espacios): la marca que vuelve del reloj cuenta', () => {
  const raro = { cat: 'gym', exercises: [ex('Press  de banca con agarre cerrado y pausa larga abajo', { sets: '2', reps: '5' })] };
  const [p] = pasosParaElReloj(raro);
  const delIphone = pasosDeLaSesion(raro).pasos[0];
  assert.equal(p.n, delIphone.nombre.slice(0, 40), 'el mismo texto que `nombreCorto`');
  const entreno = { v: 1, inicio: 1, hechos: { [p.c]: { t: 2, n: p.n } }, saltados: {} };
  assert.equal(vistaDelEntreno(pasosDeLaSesion(raro), entreno, 3).hechos, 1, 'el iPhone la cuenta como hecha');
});
prueba('los descansos llevan sus segundos (entre series y entre Sets)', () => {
  assert.equal(pasos[1].seg, 90);
  const entreSets = pasos.find((p) => p.c === 'd.0.4.0');
  assert.equal(entreSets.seg, 120, '«2 min» entre Sets');
});
prueba('en libras: el peso se ve en libras (redondeado a 5) y se guarda en kilos', () => {
  const lb = pasosParaElReloj(fuerza, { oneRMs: ONE_RMS, unidad: 'lb' });
  const rdl = lb.find((p) => p.n === 'Peso muerto rumano');
  assert.equal(rdl.pv, 110, '50 kg = 110.2 lb → 110');
  assert.equal(rdl.kg, '50', 'lo planeado se guarda en kilos');
  const squat = lb[0];
  assert.equal(squat.pv, 165, '75 kg ≈ 165 lb (de su 1RM, redondeado como en el iPhone)');
});
prueba('un paciente (salud) no tiene 1RM: el % no se vuelve kilos', () => {
  const paso = delPlan.pasos[0];
  assert.equal(kilosDelPaso(paso, fuerza.exercises[0], { oneRMs: ONE_RMS, salud: true }), null);
  assert.deepEqual(kilosDelPaso(paso, fuerza.exercises[0], { oneRMs: ONE_RMS }), { valor: 75, numero: 75, aprox: true, kg: '75' });
});

const sesion = (o = {}) => sesionParaElReloj({
  almacen: 'wr:sessions', llave: 'f1-w2-d5', nombre: fuerza.name, de: 'Carlos', rol: 'coach', color: '#1E40E0', minutos: '50 min', deporte: 'fuerza', dia: fuerza, hecha: false, ...o,
}, { oneRMs: ONE_RMS });
prueba('una sesión: su nombre (sin «· ~50 min»), de quién, su color, sus minutos y si ya se hizo', () => {
  const s = sesion();
  assert.equal(s.id, 'wr:sessions|f1-w2-d5');
  assert.equal(s.nombre, 'Fuerza · tren inferior');
  assert.equal(s.de, 'Carlos');
  assert.equal(s.rol, 'coach');
  assert.equal(s.color, '#1E40E0');
  assert.equal(s.min, 50);
  assert.equal(s.hecha, false);
  assert.equal(s.ejercicios, 4);
  assert.equal(sesion({ hecha: true }).hecha, true);
  assert.equal(sesion({ minutos: null }).min, undefined, 'sin minutos escritos no se inventan');
});
prueba('un día sin nada que entrenar o con demasiados pasos viaja sin pasos (el reloj lo corre como cronómetro)', () => {
  assert.deepEqual(pasosParaElReloj({ cat: 'off', exercises: [] }), []);
  const enorme = { cat: 'gym', exercises: Array.from({ length: 40 }, (_, i) => ex(`E${i}`, { sets: '5', reps: '5', descanso: '60 seg' })) };
  assert.deepEqual(pasosParaElReloj(enorme), []);
});

const hoy = new Date(2026, 10, 1, 9);
const fechas = fechasDelReloj(hoy);
prueba('hoy y los 2 días siguientes, en la fecha de este teléfono', () => {
  assert.deepEqual(fechas.map((f) => f.clave), ['2026-11-01', '2026-11-02', '2026-11-03']);
});
const propias = [{ id: 'p-escalada', nombre: 'Escalada', icono: 'montana', color: '#A480FF', gps: false }];
const planBase = () => planParaElReloj({
  usuario: USUARIO, ahora: 1000, unidad: 'kg', recorrido: true,
  dias: [{ fecha: fechas[0].clave, sesiones: [sesion(), sesion({ llave: 'f1-w2-d6', nombre: 'Movilidad de cadera', de: 'Laura', rol: 'fisio', color: '#EC7FB0', hecha: true })] }, { fecha: fechas[1].clave, sesiones: [] }, { fecha: fechas[2].clave, sesiones: [] }],
  actividades: [...CATALOGO.slice(0, 7)],
  catalogo: catalogoParaElReloj(propias),
});
prueba('el plan: de quién es, su unidad, los 3 días, «Tus actividades» (máximo 6) y el catálogo con las suyas primero', () => {
  const plan = planBase();
  assert.equal(plan.v, 1);
  assert.equal(plan.usuario, USUARIO);
  assert.equal(plan.unidad, 'kg');
  assert.equal(plan.recorrido, true);
  assert.equal(plan.dias.length, 3);
  assert.equal(plan.dias[0].sesiones.length, 2);
  assert.equal(plan.dias[0].sesiones[1].hecha, true, 'cuáles ya se hicieron hoy');
  assert.equal(plan.actividades.length, 6);
  assert.equal(plan.actividades[0].id, 'correr');
  assert.equal(plan.actividades[0].gps, true, 'las que llevan mapa');
  assert.equal(plan.catalogo[0].grupo, 'Tuyas');
  assert.equal(plan.catalogo[0].actividades[0].propia, true, 'las creadas por la persona dicen «tuya»');
  assert.ok(plan.catalogo.some((g) => g.grupo === 'Raqueta'));
});
prueba('el plan cabe en el contexto de WatchConnectivity: si no, los días de después pierden sus pasos', () => {
  const muchas = Array.from({ length: 6 }, (_, i) => sesion({ llave: `f1-w2-d${i}`, nombre: `Sesión ${i}` }));
  const grande = planParaElReloj({ usuario: USUARIO, dias: fechas.map((f) => ({ fecha: f.clave, sesiones: muchas })), actividades: CATALOGO, catalogo: catalogoParaElReloj([]) });
  assert.ok(new TextEncoder().encode(JSON.stringify(grande)).length <= MAX_BYTES_DEL_PLAN);
  assert.ok(grande.dias[0].sesiones[0].pasos.length > 0, 'hoy conserva sus pasos');
});
prueba('el plan solo se vuelve a mandar si algo cambió (la hora en que se mandó no cuenta)', () => {
  const a = planBase();
  const b = { ...planBase(), enviadoEn: 99999 };
  assert.equal(firmaDelPlan(a), firmaDelPlan(b));
  const c = planBase();
  c.dias[0].sesiones[0].hecha = true;
  assert.notEqual(firmaDelPlan(a), firmaDelPlan(c), 'una sesión que se hizo en el iPhone sí cambia el plan (sale con ✓ en el reloj)');
});

console.log('2. Del reloj al iPhone: lo que llega');
const inicio = Date.UTC(2026, 10, 1, 13, 0, 0);
// Lo que manda el reloj al terminar una sesión del plan (ver `ResultadoDelReloj` en `EntrenoDelReloj.swift`): cambió el peso de la segunda serie, usó
// «Deshacer» (la serie deshecha no aparece) y terminó antes (faltan series).
const delReloj = (o = {}) => ({
  v: 1, id: UUID_1, hk: UUID_1, usuario: USUARIO, modo: 'sesion', deporte: 'fuerza', inicio, fin: inicio + 30 * 60000, duracion: 1740, kcal: 210.4, fcMedia: 126, fcMax: 151,
  pulso: [[0, 95], [60, 120], [120, 131], [180, 140], [240, 128], [300, 126], [360, 133], [420, 129], [480, 136], [540, 124], [600, 131]],
  ruta: [], bateria: { inicio: 0.82, fin: 0.79, ubicacion: 'no' },
  sesion: {
    almacen: 'wr:sessions', llave: 'f1-w2-d5', nombre: 'Fuerza · tren inferior', de: 'Carlos', otraVez: false,
    entreno: {
      v: 1, nombre: 'Fuerza · tren inferior', inicio, fin: inicio + 30 * 60000,
      hechos: {
        '0.1.0': { t: inicio + 60000, n: 'Back Squat' },
        'd.0.1.0': { t: inicio + 150000, p: 90 },
        '0.2.0': { t: inicio + 240000, n: 'Back Squat', kg: '77.5' },
        'd.0.2.0': { t: inicio + 330000, p: 90 },
        '0.3.0': { t: inicio + 420000, n: 'Back Squat', reps: '6' },
      },
      saltados: {},
      extra: { 'd.0.1.0': 15 },
    },
    pasos,
  },
  ...o,
});
prueba('lo que llega se revisa: lo que no se entiende no entra (y no se tira: se queda en el iPhone)', () => {
  assert.equal(leeResultado('no es json'), null);
  assert.equal(leeResultado({ v: 2, id: UUID_1 }), null, 'otra versión');
  assert.equal(leeResultado({ ...delReloj(), id: 'sin-uuid' }), null);
  assert.equal(leeResultado({ ...delReloj(), sesion: { ...delReloj().sesion, almacen: 'otra:cosa' } }), null, 'solo se escribe en un almacén de sesiones');
  const r = leeResultado(JSON.stringify(delReloj()));
  assert.ok(r);
  assert.equal(r.id, UUID_1);
  assert.equal(r.kcal, 210);
  assert.equal(r.pulso.length, 11);
  assert.equal(r.sesion.entreno.hechos['0.2.0'].kg, '77.5');
});
prueba('una sesión del plan entra a la cola con el id de su HKWorkout, para su cuenta, con su nombre para Mi perfil', () => {
  const r = leeResultado(delReloj());
  const cosa = cosaDelReloj(r, 'otra-cuenta-que-entro');
  assert.equal(cosa.id, UUID_1);
  assert.equal(cosa.tipo, TIPO_SESION_DEL_RELOJ);
  assert.equal(cosa.usuario, USUARIO, 'es de quien tenía el plan en el reloj, no de quien entró después');
  assert.equal(cosa.datos.titulo, 'Fuerza · tren inferior');
  const sinDueño = leeResultado({ ...delReloj(), usuario: null });
  assert.equal(cosaDelReloj(sinDueño, null), null, 'sin plan en el reloj y nadie en el iPhone: espera en el plugin');
  assert.equal(cosaDelReloj(sinDueño, 'la-de-aqui').usuario, 'la-de-aqui');
});

prueba('las series marcadas en el reloj quedan en SU sesión del plan, como si se hubieran hecho en el iPhone', () => {
  const r = leeResultado(delReloj());
  const store = { 'wr:sessions': { 'f1-w1-d1': { completed: true } } };
  const nuevo = aplicaSesionDelReloj(store, r);
  const reg = nuevo['wr:sessions']['f1-w2-d5'];
  assert.equal(reg.completed, true);
  assert.equal(reg.completedAt, new Date(inicio + 30 * 60000).toISOString());
  assert.deepEqual(reg.delReloj, { id: UUID_1, en: inicio + 30 * 60000, hk: UUID_1 });
  assert.equal(reg.entreno.inicio, inicio);
  assert.equal(reg.entreno.hechos['0.2.0'].kg, '77.5');
  assert.equal(reg.entreno.extra['d.0.1.0'], 15, 'el «+15 s» del descanso');
  assert.ok(nuevo['wr:sessions']['f1-w1-d1'], 'las demás sesiones no se tocan');
  // Lo de siempre (`exercises[idx]`): lo planeado y lo que cambió, vuelta por vuelta.
  const squat = reg.exercises[0];
  assert.equal(squat.vueltas[0].repsHechas, '8');
  assert.equal(squat.vueltas[0].weight, '75');
  assert.equal(squat.vueltas[1].weight, '77.5', 'el peso que cambió');
  assert.equal(squat.vueltas[2].repsHechas, '6', 'las reps que cambió');
  // El iPhone lo lee igual que uno suyo: 3 hechas de 19, terminado antes.
  const vista = vistaDelEntreno(delPlan, reg.entreno, inicio + 31 * 60000);
  assert.equal(vista.estado, 'fin');
  assert.equal(vista.hechos, 3);
  assert.equal(vista.total, delPlan.total);
});
prueba('repetirla (la cola reintenta) no cambia nada: llega una sola vez', () => {
  const r = leeResultado(delReloj());
  const una = aplicaSesionDelReloj({}, r);
  const dos = aplicaSesionDelReloj(una, r);
  assert.equal(dos, una, 'el mismo objeto: nada que guardar');
});
prueba('«Seguirlo aquí» (4 dic 2026): la sesión llega a medias, con su avance, y NO queda hecha', () => {
  const r = leeResultado({ ...delReloj(), pasa: true });
  assert.equal(r.pasa, true);
  const reg = aplicaSesionDelReloj({}, r)['wr:sessions']['f1-w2-d5'];
  assert.equal(reg.completed, undefined);
  assert.equal(reg.completedAt, undefined);
  assert.ok(Object.keys(reg.entreno.hechos).length > 0, 'lo hecho en el reloj se queda');
});
prueba('«Seguirlo aquí»: el entreno llega SIN hora de fin; el tiempo sigue corriendo y al terminar cuenta toda la sesión (auditoría 4 dic, falla 2)', () => {
  const r = leeResultado({ ...delReloj(), pasa: true });
  const reg = aplicaSesionDelReloj({}, r)['wr:sessions']['f1-w2-d5'];
  assert.equal(reg.entreno.fin, undefined, 'en curso: sin fin');
  const plan = pasosDeLaSesion(fuerza);
  const a = vistaDelEntreno(plan, reg.entreno, inicio + 10 * 60000).transcurrido;
  const b = vistaDelEntreno(plan, reg.entreno, inicio + 55 * 60000).transcurrido;
  assert.ok(b > a, 'el tiempo de la sesión crece');
  const terminado = terminaEntreno(reg.entreno, inicio + 55 * 60000);
  assert.equal(terminado.fin - terminado.inicio, 55 * 60000, '10 min en el reloj + 45 en el teléfono = 55');
});
prueba('si ya estaba hecha (en el iPhone), lo de antes pasa a «anteriores» y lo del reloj es la vez nueva', () => {
  const hecha = { completed: true, completedAt: '2026-11-01T08:00:00.000Z', entreno: { v: 1, inicio: 1, fin: 2, hechos: { '0.1.0': { t: 1, n: 'Back Squat' } }, saltados: {} }, exercises: { 0: { weight: '70' } }, notes: 'Bien' };
  const r = leeResultado(delReloj());
  const reg = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': hecha } }, r)['wr:sessions']['f1-w2-d5'];
  assert.equal(reg.anteriores.length, 1);
  assert.equal(reg.anteriores[0].completedAt, '2026-11-01T08:00:00.000Z');
  assert.equal(reg.anteriores[0].exercises[0].weight, '70');
  assert.equal(reg.notes, 'Bien', 'la nota se queda');
  assert.equal(reg.entreno.inicio, inicio);
  assert.equal(reg.exercises[0].vueltas[1].weight, '77.5');
  // Y repetir esa misma vez tampoco la duplica (ya está, aunque lo de antes esté en `anteriores`).
  const otra = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': reg } }, r);
  assert.equal(otra['wr:sessions']['f1-w2-d5'], reg);
});
prueba('una sesión a medias en el iPhone se junta con lo del reloj: cada paso con su marca', () => {
  const aMedias = { entreno: { v: 1, inicio: inicio - 600000, hechos: { '3.1.0': { t: inicio - 300000, n: 'Plancha' } }, saltados: {} } };
  const r = leeResultado(delReloj());
  const reg = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': aMedias } }, r)['wr:sessions']['f1-w2-d5'];
  assert.ok(reg.entreno.hechos['3.1.0'], 'lo del iPhone se queda');
  assert.ok(reg.entreno.hechos['0.1.0'], 'lo del reloj llega');
  assert.equal(reg.entreno.inicio, inicio - 600000, 'empezó cuando empezó el primero');
});
prueba('lo pegado de un fisio o un programa de equipo se escribe en SU almacén', () => {
  const r = leeResultado({ ...delReloj(), sesion: { ...delReloj().sesion, almacen: 'wr:sessions@fisio-1', llave: 'p:abc:2026-W44:Sáb' } });
  const nuevo = aplicaSesionDelReloj({ 'wr:sessions': {} }, r);
  assert.ok(nuevo['wr:sessions@fisio-1']['p:abc:2026-W44:Sáb'].completed);
  assert.deepEqual(nuevo['wr:sessions'], {});
});
const UUID_PLAN = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
prueba('un plan de la vitrina y lo pegado al programa del coach también llegan (28 dic 2026)', () => {
  [`wr:sessions@${UUID_PLAN}`, `wr:sessions@${UUID_PLAN}:sobre`, `wr:sessions@compra:${UUID_PLAN}`].forEach((almacen) => {
    const mandada = sesionParaElReloj({ almacen, llave: 'f1-w2-d5', nombre: fuerza.name, dia: fuerza });
    const r = leeResultado(JSON.stringify({ ...delReloj(), sesion: { ...delReloj().sesion, almacen: mandada.almacen, llave: mandada.llave } }));
    const nuevo = aplicaSesionDelReloj({ 'wr:sessions': {} }, r);
    assert.equal(nuevo[almacen]['f1-w2-d5'].completed, true, almacen);
    assert.deepEqual(nuevo['wr:sessions'], {});
  });
  ['wr:sessions@', 'wr:sessions@compra:', 'wr:sessions@otra:cosa', 'wr:sessions@a:sobre:b', 'wr:cursor@compra:x', 'wr:sessions@compra:x/y', 'wr:sessions\n'].forEach((almacen) => {
    assert.equal(leeResultado({ ...delReloj(), sesion: { ...delReloj().sesion, almacen } }), null, almacen);
  });
});
prueba('uno que esperó en el iPhone y llega tarde es una vez anterior: no tapa la de ahora ni le pone palomita al plan que volvió a empezar', () => {
  const r = leeResultado(delReloj());
  const luego = r.fin + 86400000;
  const deAhora = { completed: true, completedAt: new Date(luego + 3600000).toISOString(), entreno: { v: 1, inicio: luego, fin: luego + 3600000, hechos: { '0.1.0': { t: luego + 1, n: 'Back Squat' } }, saltados: {} }, exercises: { 0: { weight: '90' } } };
  const reg = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': deAhora } }, r)['wr:sessions']['f1-w2-d5'];
  assert.deepEqual({ ...reg, anteriores: undefined }, { ...deAhora, anteriores: undefined });
  assert.equal(reg.anteriores.length, 1);
  assert.equal(reg.anteriores[0].delReloj.id, r.id);
  assert.ok(reg.anteriores[0].exercises[0]);
  assert.equal(aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': reg } }, r)['wr:sessions']['f1-w2-d5'], reg, 'repetirla no la duplica');
  const enBlanco = { completed: false, completedAt: null, anteriores: [{ completedAt: new Date(luego).toISOString(), exercises: {} }] };
  const otro = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': enBlanco } }, r)['wr:sessions']['f1-w2-d5'];
  assert.equal(otro.completed, false);
  assert.deepEqual(otro.anteriores.map((a) => a.delReloj?.id ?? null), [r.id, null], 'en su fecha');
  // Una palomita puesta a mano después (porque no llegaba): lo del reloj es la vez buena.
  const aMano = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': { completed: true, completedAt: new Date(luego).toISOString() } } }, r)['wr:sessions']['f1-w2-d5'];
  assert.equal(aMano.delReloj.id, r.id);
});

prueba('su pulso va a `actividades` como el entreno que Salud habría traído: con el id del reloj y «Lo midió tu Apple Watch»', () => {
  const r = leeResultado(delReloj());
  const crudo = crudoDelReloj(r, { deporte: 'fuerza', llego: true });
  assert.equal(crudo.idDeLaBase, UUID_1);
  assert.equal(crudo.formato, 'healthkit');
  const { fila, series } = construyeActividad(preparaEntreno(crudo), { umbrales: estimaUmbrales({}), origen: 'healthkit' });
  assert.equal(fila.fc_media, 126);
  assert.equal(fila.fc_max, 151);
  assert.equal(fila.kcal_activas, 210);
  assert.equal(fila.deporte, 'fuerza');
  assert.equal(fila.metricas.pulso_de, 'apple_watch');
  assert.equal(fila.metricas.llego_del_reloj, true);
  assert.deepEqual(fila.metricas.bateria_reloj, { inicio: 0.82, fin: 0.79, minutos: 29, ubicacion: 'no' }, 'cuánta batería gastó (para medir la ubicación en silencio)');
  assert.ok(series?.fc?.length > 0, 'las series del pulso, para «Por serie» del coach');
});
prueba('si ya está en la base (se reintentó), guardarla otra vez no hace otra: es «repetido»', () => {
  const r = leeResultado(delReloj());
  const prep = preparaEntreno(crudoDelReloj(r));
  const yaEsta = { id: UUID_1, inicio: new Date(inicio).toISOString(), duracion_s: 1740, fc_media: 126, origen: 'healthkit' };
  const { nuevos, repetidos } = separaRepetidos([prep], [yaEsta]);
  assert.equal(nuevos.length, 0);
  assert.equal(repetidos.length, 1);
});

const carrera = (o = {}) => ({
  v: 1, id: UUID_2, hk: UUID_2, usuario: USUARIO, modo: 'libre', inicio, fin: inicio + 27 * 60000, duracion: 1601, kcal: 330, distancia: 5020,
  pulso: Array.from({ length: 30 }, (_, i) => [i * 50, 140 + (i % 10)]),
  ruta: Array.from({ length: 60 }, (_, i) => [i * 26, 19.43 + i * 0.0007, -99.13 + i * 0.0003, 2240, 6]),
  actividad: { id: 'correr', nombre: 'Correr', deporte: 'correr', gps: true },
  ...o,
});
prueba('una carrera libre del reloj es un entreno libre más: la ruta, la distancia del GPS del reloj, su pulso y «Llegó de tu Apple Watch»', () => {
  const cosa = cosaDelReloj(leeResultado(carrera()), null);
  assert.equal(cosa.tipo, 'entreno-libre');
  assert.equal(cosa.id, UUID_2, 'con el id del reloj: subir dos veces no hace otro');
  assert.equal(cosa.datos.conRuta, true);
  const { fila, series } = construyeActividad(cosa.datos.prep, { umbrales: estimaUmbrales({}), desfaseMin: cosa.datos.desfaseMin, conSeries: true, origen: 'manual' });
  assert.equal(fila.titulo, 'Correr');
  assert.equal(fila.distancia_m, 5020, 'la distancia que midió el reloj manda');
  assert.equal(fila.duracion_s, 1601, 'el tiempo sin pausas');
  assert.ok(fila.fc_media >= 140);
  assert.equal(fila.metricas.pulso_de, 'apple_watch');
  assert.equal(fila.metricas.llego_del_reloj, true);
  assert.equal(fila.dispositivo, 'Apple Watch');
  assert.ok(series?.ruta?.lat?.length >= 2, 'la ruta para el mapa y los stickers');
  assert.ok(series?.fc?.length > 0, 'y su pulso');
});
prueba('un pádel (sin mapa): tiempo y pulso; la ruta en silencio solo deja la línea, nunca distancia ni ritmo', () => {
  const padel = carrera({ actividad: { id: 'padel', nombre: 'Pádel', deporte: 'raqueta', gps: false }, distancia: 900, rutaSilenciosa: true });
  const { prep } = preparaLibreDelReloj(leeResultado(padel));
  const { fila } = construyeActividad(prep, { umbrales: estimaUmbrales({}), conSeries: true, origen: 'manual' });
  assert.equal(fila.titulo, 'Pádel');
  assert.equal(fila.deporte, 'raqueta');
  assert.equal(fila.distancia_m, null, 'sin distancia');
  assert.equal(fila.metricas.ritmo_medio_s_km, undefined, 'sin ritmo');
  assert.ok(fila.fc_media > 0);
});
// Nadar en el reloj (6 nov 2026): lo que manda `ResultadoDelReloj` al terminar. En alberca, sin ruta; `gps: false` porque ahí no hubo GPS.
const nado = (natacion, o = {}) => carrera({
  actividad: { id: 'natacion', nombre: 'Nadar', deporte: 'natacion', gps: natacion?.lugar === 'aguas-abiertas' }, ruta: [], natacion, bateria: { inicio: 0.9, fin: 0.8, ubicacion: 'no' }, ...o,
});
const filaDe = (r) => construyeActividad(preparaLibreDelReloj(leeResultado(r)).prep, { umbrales: estimaUmbrales({}), conSeries: true, origen: 'manual' });
prueba('nadar en alberca de 25 y de 50: la distancia es largos × largo, sin mapa ni ritmo por km', () => {
  const de25 = filaDe(nado({ lugar: 'alberca', largo: 25, largos: 40 }, { distancia: 1000 }));
  assert.equal(de25.fila.distancia_m, 1000);
  const de50 = filaDe(nado({ lugar: 'alberca', largo: 50, largos: 40 }, { distancia: 2000 }));
  assert.equal(de50.fila.distancia_m, 2000, 'los mismos largos en 50 m son el doble: antes salía a la mitad');
  assert.equal(filaDe(nado({ lugar: 'alberca', largo: 33, largos: 10 })).fila.distancia_m, 330, 'con «Otro», y aunque el reloj no mande la distancia');
  assert.equal(filaDe(nado({ lugar: 'alberca', largo: 25, largos: 40 }, { distancia: 987 })).fila.distancia_m, 1000, 'manda la cuenta de largos');
  assert.deepEqual(de50.fila.metricas.natacion, { lugar: 'alberca', largo: 50, largos: 40 }, 'dónde nadó se guarda con el entreno');
  assert.equal(de50.fila.deporte, 'natacion');
  assert.equal(de50.fila.metricas.pulso_de, 'apple_watch');
  assert.equal(de50.fila.metricas.ritmo_medio_s_km, undefined);
  assert.equal(filaDe(nado({ lugar: 'alberca', largo: 25, largos: 0 })).fila.distancia_m, null, 'sin largos contados, sin distancia (no se inventa)');
});
prueba('un entreno de alberca no pide mapa: sin ruta en la fila ni en los stickers, aunque el reloj mande puntos, y aunque Nadar lleve mapa en el iPhone', () => {
  const r = leeResultado(nado({ lugar: 'alberca', largo: 50, largos: 20 }, { distancia: 1000, ruta: carrera().ruta, rutaSilenciosa: true }));
  assert.deepEqual(r.ruta, []);
  assert.equal(r.rutaSilenciosa, false);
  assert.equal(r.actividad.gps, false);
  const { fila, series } = construyeActividad(preparaLibreDelReloj(r).prep, { umbrales: estimaUmbrales({}), conSeries: true, origen: 'manual' });
  assert.equal(series?.ruta, undefined, 'sin ruta guardada: la página enseña la franja, no un mapa vacío');
  const f = ficha(entrenoDeActividad({ fila: { ...fila, id: 'a1' }, series }));
  assert.equal(f.ruta, null);
  assert.deepEqual([f.datos.dist.v, f.datos.largos.v], ['1,000', '20']);
  const ids = catalogo(f).map((s) => s.id);
  assert.ok(ids.includes('largos') && !ids.includes('d-linea') && !ids.includes('t-ruta'), 'los stickers de ruta no salen; el de largos, sí');
});
prueba('nadar en aguas abiertas: con la ruta y su distancia, como una carrera, y con mapa en los stickers', () => {
  const r = leeResultado(carrera({ actividad: { id: 'natacion', nombre: 'Nadar', deporte: 'natacion', gps: true }, natacion: { lugar: 'aguas-abiertas' }, distancia: 1800 }));
  assert.deepEqual(r.natacion, { lugar: 'aguas-abiertas' });
  const { fila, series } = construyeActividad(preparaLibreDelReloj(r).prep, { umbrales: estimaUmbrales({}), conSeries: true, origen: 'manual' });
  assert.equal(fila.distancia_m, 1800);
  assert.ok(series?.ruta?.lat?.length >= 2);
  const f = ficha(entrenoDeActividad({ fila: { ...fila, id: 'a2' }, series }));
  assert.ok(f.ruta, 'con mapa');
  assert.equal(f.datos.largos, undefined, 'sin largos');
  assert.ok(catalogo(f).map((s) => s.id).includes('d-linea'));
});
prueba('una sesión del plan de nadar lleva dónde se nadó a su fila', () => {
  const r = leeResultado(delReloj({ deporte: 'natacion', natacion: { lugar: 'alberca', largo: 50, largos: 30 }, distancia: 1500 }));
  const crudo = crudoDelReloj(r);
  assert.equal(crudo.distancia_m, 1500);
  assert.deepEqual(crudo.metricas.natacion, { lugar: 'alberca', largo: 50, largos: 30 });
});
prueba('el formato de antes se sigue leyendo: sin `natacion`, igual que siempre; y lo raro no rompe nada', () => {
  // Un reloj sin actualizar, o un resultado que quedó en el disco o en la cola: nadar sin mapa, tiempo y pulso.
  const viejo = leeResultado(carrera({ actividad: { id: 'natacion', nombre: 'Nadar', deporte: 'natacion', gps: false }, ruta: [], distancia: 500 }));
  assert.equal('natacion' in viejo, false);
  assert.equal(viejo.distancia, 500);
  assert.equal(filaDe(carrera({ actividad: { id: 'natacion', nombre: 'Nadar', deporte: 'natacion', gps: false }, ruta: [], distancia: 500 })).fila.distancia_m, null);
  assert.equal(filaDe(carrera()).fila.metricas.natacion, undefined, 'correr no lleva nada de esto');
  assert.deepEqual(['x', null, {}, { lugar: 'alberca' }, { lugar: 'alberca', largo: 5, largos: 3 }, { lugar: 'alberca', largo: 250, largos: 3 }, { lugar: 'alberca', largo: 25, largos: -1 }, { lugar: 'luna' }].map(natacionDe), Array(8).fill(null));
});
prueba('un entreno libre de menos de 30 s no se guarda (como en el iPhone)', () => {
  assert.deepEqual(cosaDelReloj(leeResultado(carrera({ duracion: 12, fin: inicio + 12000 })), USUARIO), { descarta: true });
});
prueba('el pulso de un entreno que guio el iPhone (el reloj acompañó) va aparte: le llega al entreno del iPhone', () => {
  const acompana = leeResultado({ ...carrera(), modo: 'acompana', actividad: undefined, ruta: [] });
  const cosa = cosaDelReloj(acompana, null);
  assert.equal(cosa.tipo, TIPO_PULSO_DEL_RELOJ);
  // El del iPhone ya estaba (sin pulso): `guardaImportacion` no hace otro, le pone el pulso.
  const delIphone = { id: 'x', inicio: new Date(inicio + 3000).toISOString(), duracion_s: 1595, fc_media: null, origen: 'manual' };
  const { nuevos, repetidos } = separaRepetidos([preparaEntreno(crudoDelReloj(acompana))], [delIphone]);
  assert.equal(nuevos.length, 0);
  assert.equal(repetidos.length, 1);
  assert.equal(repetidos[0].formato, 'healthkit', 'y como es de Salud con pulso, `guardaImportacion` se lo pone al del iPhone');
});

console.log('3. Que nada llegue dos veces');
const deSalud = (o) => ({ startDate: new Date(inicio).toISOString(), endDate: new Date(inicio + 1800000).toISOString(), duration: 1800, ...o });
prueba('al traer de Salud se salta lo que ya llegó del reloj (por su UUID) y lo que la app del reloj guardó con su marca', () => {
  const lista = [
    deSalud({ platformId: UUID_1.toLowerCase(), sourceId: 'com.apple.health' }),
    deSalud({ platformId: 'B0000000-0000-4000-8000-000000000003', sourceId: BUNDLE_DEL_RELOJ, metadata: { [MARCA_DEL_RELOJ]: 'reloj' } }),
    deSalud({ platformId: 'B0000000-0000-4000-8000-000000000004', sourceId: 'com.strava.stravaride' }),
    deSalud({ platformId: 'B0000000-0000-4000-8000-000000000005', sourceId: BUNDLE_DEL_RELOJ }),
  ];
  const quedan = saltaLosDelReloj(lista, new Set([UUID_1]));
  assert.deepEqual(quedan.map((w) => w.platformId), ['B0000000-0000-4000-8000-000000000004', 'B0000000-0000-4000-8000-000000000005'],
    'Strava entra; uno del reloj de antes de esta versión (sin marca) también: ese no llegó por el camino del reloj');
  assert.equal(esDelRelojDeTrainingLab(lista[1]), true);
  assert.equal(esDelRelojDeTrainingLab({ ...lista[1], sourceId: 'com.otra.app' }), false, 'la marca sola no basta: también la fuente');
});
prueba('los UUID que ya llegaron se guardan sin repetir y con tope', () => {
  let l = conLlegado([], UUID_1);
  l = conLlegado(l, UUID_1.toLowerCase());
  assert.deepEqual(l, [UUID_1]);
  assert.deepEqual(conLlegado(l, 'no-es-uuid'), l);
  const muchos = Array.from({ length: 305 }, (_, i) => `A1B2C3D4-0000-4000-8000-${String(i).padStart(12, '0')}`).reduce((x, u) => conLlegado(x, u), []);
  assert.equal(muchos.length, 300);
});
prueba('«Llegó de tu Apple Watch» sale en lo que se entrenó en el reloj (libre o del plan) y en nada más', () => {
  assert.equal(llegoDelReloj({ actividad: { metricas: { llego_del_reloj: true } } }), true);
  assert.equal(llegoDelReloj({ plan: { s: { registro: { delReloj: { id: UUID_1 } } } } }), true);
  assert.equal(llegoDelReloj({ actividad: { metricas: { pulso_de: 'apple_watch' } } }), false, 'el pulso de un entreno del iPhone no es «llegó del reloj»');
});
prueba('«Entreno en curso en tu reloj»: lo que publica el reloj, y nada si es de hace más de 8 horas', () => {
  const ahora = inicio + 600000;
  assert.deepEqual(enCursoDelReloj({ enCurso: { id: UUID_1, titulo: 'Fuerza', modo: 'sesion', sesion: 'wr:sessions|f1-w2-d5', desde: inicio } }, ahora),
    { id: UUID_1, titulo: 'Fuerza', modo: 'sesion', sesion: 'wr:sessions|f1-w2-d5', desde: inicio });
  assert.equal(enCursoDelReloj({ enCurso: null }, ahora), null);
  assert.equal(enCursoDelReloj({ enCurso: { titulo: 'Fuerza', desde: inicio - 9 * 3600000 } }, ahora), null);
});

console.log('4. La cola: lo del reloj no se pierde ni se duplica');
{
  // Un almacén que sobrevive a «cerrar la app» y un servidor que guarda por id (el upsert de la base).
  const datos = new Map();
  const almacen = { lee: async (k) => (datos.has(k) ? JSON.parse(datos.get(k)) : null), guarda: async (k, v) => { datos.set(k, JSON.stringify(v)); return true; } };
  const servidor = new Map();
  let senal = false;
  const arma = () => {
    const cola = creaCola({ almacen, sesion: async () => ({ usuario: USUARIO }), temporizador: { pon: () => 0, quita: () => {} } });
    const sube = async (cosa) => {
      await vuelta();
      if (!senal) throw Object.assign(new TypeError('Load failed'), { status: 0 });
      servidor.set(cosa.id, (servidor.get(cosa.id) ?? 0) + 1);
      return { id: cosa.id };
    };
    cola.registraTipo('entreno-libre', { sube });
    cola.registraTipo(TIPO_SESION_DEL_RELOJ, { sube });
    return cola;
  };
  // Lo que el plugin tenía guardado (llegó con la app cerrada), dos veces la misma (el reloj lo reenvió).
  const plugin = [{ id: UUID_2, resultado: JSON.stringify(carrera()) }, { id: UUID_1, resultado: JSON.stringify(delReloj()) }, { id: UUID_2, resultado: JSON.stringify(carrera()) }];
  const confirmados = [];
  const recibe = async (cola) => {
    for (const { id, resultado } of plugin) {
      const r = leeResultado(resultado);
      const cosa = cosaDelReloj(r, null);
      if (await cola.agrega(cosa)) confirmados.push(id);
    }
  };
  const una = arma();
  await una.usa(USUARIO);
  await recibe(una);
  prueba('sin señal: las dos quedan guardadas en el teléfono, una sola vez cada una, en el orden en que llegaron', () => {
    const guardadas = JSON.parse(datos.get(claveDeLaCola(USUARIO))).cosas.map((c) => c.id);
    assert.deepEqual(guardadas, [UUID_2, UUID_1]);
    assert.deepEqual(confirmados, [UUID_2, UUID_1, UUID_2], 'el plugin borra solo lo que ya quedó en la cola');
    assert.equal(servidor.size, 0);
  });
  // Se cierra la app (otra cola, el mismo almacén) y vuelve la señal.
  senal = true;
  const dos = arma();
  await dos.usa(USUARIO);
  await dos.vacia();
  await vuelta();
  prueba('al volver la señal se suben, una vez cada una, aunque se cerró la app en medio', () => {
    assert.deepEqual([...servidor.entries()], [[UUID_2, 1], [UUID_1, 1]]);
    assert.deepEqual(JSON.parse(datos.get(claveDeLaCola(USUARIO))).cosas, []);
  });
}

console.log('5. Lo nuevo del entreno, sin el iPhone (23 nov 2026): la semana de Ana');
const SEMANA = JSON.parse(readFileSync(new URL('./sesiones-de-prueba.json', import.meta.url), 'utf8')).dias.flatMap((d) => d.sesiones ?? [d]);
const deAna = (nombre) => pasosParaElReloj(SEMANA.find((s) => s.name === nombre));
prueba('un AMRAP y un «Por tiempo» viajan con su reloj: tramos, lo que se anota y lo que se hace, en renglones', () => {
  const pasosH = deAna('Hyrox · simulacro');
  const amrap = pasosH.find((p) => p.t === 'r' && p.f?.id === 'amrap');
  assert.deepEqual(amrap.f, { id: 'amrap', an: 'rondas', p: [{ s: 600, k: 't' }], vs: 1, tu: 1, l: ['20 Wall balls · 9 kg', 'Remo ergómetro · 250 m'] });
  assert.equal(amrap.seg, 600);
  const pt = pasosH.find((p) => p.t === 'r' && p.f?.id === 'portiempo');
  assert.deepEqual(pt.f.p, [{ s: null, k: 't' }], 'cuenta hacia arriba');
  assert.equal(pt.f.an, 'tiempo');
});
prueba('un EMOM que se turna: el reloj sabe cuántos turnos hay y qué toca en cada minuto', () => {
  const dia = { cat: 'gym', exercises: [
    { name: 'Kettlebell swings', sets: '1', reps: '12', set: 1, formato: { id: 'emom', pasos: [{ tipo: 'trabajo', seg: 60 }], vueltas: 5, turnan: true, anota: 'nada' } },
    { name: 'Burpees', sets: '1', reps: '8', set: 1, formato: { id: 'emom', pasos: [{ tipo: 'trabajo', seg: 60 }], vueltas: 5, turnan: true, anota: 'nada' } },
  ] };
  const r = pasosParaElReloj(dia).find((p) => p.t === 'r');
  assert.equal(r.f.id, 'emom');
  assert.equal(r.f.tu * r.f.vs * r.f.p.length, 10, '5 vueltas × 2 ejercicios');
  assert.deepEqual(r.f.l, ['12 Kettlebell swings', '8 Burpees']);
});
prueba('unos intervalos «hasta Listo» no viajan con reloj (cada tramo se cierra con «Listo», como antes)', () => {
  const dia = { cat: 'gym', exercises: [
    { name: 'Correr', sets: '1', reps: '400', unidad: 'm', formato: { id: 'intervalos', pasos: [{ tipo: 'trabajo', seg: null }, { tipo: 'descanso', seg: 60 }], vueltas: 8, anota: 'nada' } },
  ] };
  const r = pasosParaElReloj(dia).find((p) => p.t === 'r');
  assert.ok(r, 'el Set sigue llegando');
  assert.equal(r.f, undefined);
});
prueba('la zona viaja en enteros; en qué vas, siempre con números', () => {
  const cal = deAna('Series en pista')[0];
  assert.ok(cal.zn.every(Number.isInteger));
  deAna('Hyrox · simulacro').filter((p) => p.en).forEach((p) => assert.ok(Number.isInteger(p.en.n) && Number.isInteger(p.en.de)));
});
prueba('Deporte: «10 m», «en 4 seg» y «Por lado» aparte; y «Serie 1 de 3» como el teléfono', () => {
  const jab = deAna('Releases del receptor')[0];
  assert.equal(jab.tx, '10 m');
  assert.equal(jab.sub, 'en 4 seg');
  assert.equal(jab.lado, true);
  assert.deepEqual(jab.en, { r: 'Serie', n: 1, de: 3 });
});
prueba('Híbrido: «Sprint 1 de 4», los kilos de la meta para cambiarlos, y los 30 m sin GPS', () => {
  const sprint = deAna('Hyrox · simulacro').find((p) => p.n === 'Sprint con trineo');
  assert.deepEqual(sprint.en, { r: 'Sprint', n: 1, de: 4, x: 'serie 1 de 3' }, 'con la serie, como el teléfono');
  assert.equal(sprint.kg, '20');
  assert.equal(sprint.peso, true);
  assert.equal(sprint.mt, 'Al máximo', 'el peso ya no se repite en el texto');
  assert.equal(sprint.m, undefined, 'no se mide con el GPS');
  assert.equal(sprint.sg, true);
});
prueba('lo que va por tiempo cuenta sus segundos de verdad (la clase decía «0 min»)', () => {
  const clase = deAna('Yoga para corredores')[0];
  assert.equal(clase.seg, 6);
  assert.equal(clase.cl, true);
  const plancha = deAna('Fuerza pierna').find((p) => p.n === 'Plancha');
  assert.equal(plancha.seg, 45);
});
prueba('límite, ritmo y zona viajan para que el reloj los mida; lo que no mide, en texto', () => {
  const sprint = deAna('Velocidad en pista').find((p) => p.lim);
  assert.equal(sprint.lim, 50);
  const tramo = deAna('Series en pista').find((p) => p.rit);
  assert.deepEqual(tramo.rit, [260, 270]);
  assert.deepEqual(tramo.en, { r: 'Tramo', n: 1, de: 8 });
  assert.ok(tramo.m === 1000, 'un kilómetro sí se mide con el GPS');
  const cal = deAna('Series en pista')[0];
  assert.deepEqual(cal.zn, [2, 2]);
  const bici = deAna('Rodillo · intervalos').find((p) => p.mt);
  assert.equal(bici.mt, '240–260 W');
});
prueba('el plan lleva los pulsos de las zonas si se sabe el pulso máximo (y nada si no)', () => {
  assert.deepEqual(planParaElReloj({ fcMax: 190 }).zonas, [114, 133, 152, 171]);
  assert.equal(planParaElReloj({}).zonas, undefined);
  assert.equal(planParaElReloj({ fcMax: 9 }).zonas, undefined);
});
prueba('las rondas de un AMRAP hechas en el reloj llegan a la sesión como si se anotaran en el iPhone', () => {
  const r = leeResultado({ ...delReloj(), sesion: { ...delReloj().sesion, formatos: { 5: { anota: 'rondas', valor: 5, extra: 3, seg: 600 }, x: { anota: 'nada' }, '../': { anota: 'rondas', valor: 1 } } } });
  assert.deepEqual(Object.keys(r.sesion.formatos), ['5'], 'lo vacío y lo raro no entra');
  const reg = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': { formatos: { 2: { anota: 'tiempo', valor: 300 } } } } }, r)['wr:sessions']['f1-w2-d5'];
  assert.equal(reg.formatos['5'].valor, 5);
  assert.equal(reg.formatos['5'].extra, 3);
  assert.equal(reg.formatos['2'].valor, 300, 'lo que ya estaba se queda');
});
prueba('un límite hecho en el reloj guarda cuánto tardó (el iPhone dice si lo logró)', () => {
  const r = leeResultado({ ...delReloj(), sesion: { ...delReloj().sesion, entreno: { ...delReloj().sesion.entreno, hechos: { 't4.0': { t: inicio + 1000, n: 'Sprint', seg: 47 } } } } });
  assert.equal(r.sesion.entreno.hechos['t4.0'].seg, 47);
});


console.log('3. El iPhone se apaga a media sesión y el reloj sigue solo (11 dic 2026)');
prueba('el id que la página le manda al reloj es el MISMO con el que el reloj conoce la sesión (almacén|llave)', () => {
  const s = sesionParaElReloj({ almacen: 'wr:sessions@carlos', llave: 'f1-w2-d5', nombre: 'Fuerza', dia: fuerza });
  assert.equal(idDeSesionDelReloj('wr:sessions@carlos', 'f1-w2-d5'), s.id);
  assert.equal(s.id, 'wr:sessions@carlos|f1-w2-d5');
});
{
  // El iPhone hizo la serie 1 (a 1 min) y se apagó. El reloj siguió: el descanso acabó solo (2:30), serie 2 con 77.5 kg (4:00), descanso 2 (5:30), serie 3 con 6 reps (7:00).
  const t = (seg) => inicio + seg * 1000;
  const delIphone = { entreno: marcaListo(delPlan, null, t(60)) };
  const toques = [
    { accion: 'listo', clave: 'd.0.1.0', t: t(150), id: 'e1:d.0.1.0' },
    { accion: 'listo', clave: '0.2.0', t: t(240), id: 'e1:0.2.0' },
    { accion: 'listo', clave: 'd.0.2.0', t: t(330), id: 'e1:d.0.2.0' },
    { accion: 'listo', clave: '0.3.0', t: t(420), id: 'e1:0.3.0' },
  ];
  // Lo que el reloj manda al terminar: SOLO sus marcas (las del iPhone llevan `iphone` y no viajan).
  const delRelojSolo = () => {
    const r = delReloj();
    delete r.sesion.entreno.hechos['0.1.0'];
    return r;
  };
  prueba('al volver el iPhone, los toques sueltos lo ponen al día en el mismo paso, a su hora, y repetidos no hacen nada', () => {
    const { registro: r, aplicadas } = aplicaLoDelReloj(delPlan, delIphone, toques, t(500));
    // Los descansos que acabaron por tiempo los cierra la página sola, a su hora: solo las series cuentan como «aplicadas».
    assert.equal(aplicadas, 2);
    const hechos = leeAvance(r.entreno).hechos;
    assert.equal(hechos['0.1.0'].t, t(60), 'lo que hizo el iPhone se queda como estaba');
    assert.equal(hechos['0.2.0'].t, t(240));
    assert.equal(hechos['0.3.0'].t, t(420));
    const otraVez = aplicaLoDelReloj(delPlan, r, [...toques, ...toques], t(500));
    assert.equal(otraVez.aplicadas, 0, 'los toques que llegan dos veces (mensaje y fila) no se aplican dos veces');
    assert.deepEqual(leeAvance(otraVez.registro.entreno).hechos, hechos);
    // Un toque adelantado (la serie 4 sin haber hecho el descanso 3) no se salta nada.
    const adelantado = aplicaLoDelReloj(delPlan, r, [{ accion: 'listo', clave: '0.4.0', t: t(425), id: 'x' }], t(430));
    assert.equal(adelantado.aplicadas, 0);
  });
  prueba('un descanso que se saltó en el reloj antes de su hora también llega: la serie que sigue no se pierde', () => {
    const saltado = [
      { accion: 'listo', clave: 'd.0.1.0', t: t(100), id: 'e1:d.0.1.0' },
      { accion: 'listo', clave: '0.2.0', t: t(130), id: 'e1:0.2.0' },
    ];
    const { registro: r, aplicadas } = aplicaLoDelReloj(delPlan, delIphone, saltado, t(135));
    assert.equal(aplicadas, 2);
    const hechos = leeAvance(r.entreno).hechos;
    assert.equal(hechos['d.0.1.0'].t, t(100), 'el descanso acabó cuando el reloj lo saltó, no a sus 90 s');
    assert.equal(hechos['0.2.0'].t, t(130));
    assert.equal(vistaDelEntreno(delPlan, r.entreno, t(135)).descanso?.paso?.clave, 'd.0.2.0', 'la página va en el descanso 2, como el reloj');
  });
  prueba('el resultado completo gana en la diferencia, sin repetir nada ni borrar lo que el iPhone ya tenía', () => {
    const { registro: alDia } = aplicaLoDelReloj(delPlan, delIphone, toques, t(500));
    const store = { 'wr:sessions': { 'f1-w2-d5': alDia } };
    const r = leeResultado(delRelojSolo());
    const nuevo = aplicaSesionDelReloj(store, r);
    const reg = nuevo['wr:sessions']['f1-w2-d5'];
    // Lo del iPhone sigue intacto (su serie 1, con su hora) y lo del reloj trae lo que cambió (77.5 kg, 6 reps): la marca del reloj gana en el mismo paso.
    assert.equal(reg.entreno.hechos['0.1.0'].t, t(60));
    assert.equal(reg.entreno.hechos['0.2.0'].kg, '77.5');
    assert.equal(reg.entreno.hechos['0.3.0'].reps, '6');
    assert.equal(reg.anteriores, undefined, 'no es «otra vez»: la sesión no estaba hecha, no se archiva nada');
    assert.equal(reg.completed, true);
    assert.equal(reg.exercises[0].vueltas[1].weight, '77.5');
    assert.equal(reg.exercises[0].vueltas[2].repsHechas, '6');
    // Llegar dos veces (la cola reintenta) no cambia nada.
    assert.equal(aplicaSesionDelReloj(nuevo, r), nuevo);
  });
  prueba('la sesión se termina en el IPHONE: los 77.5 kg y las 6 reps que se pusieron en el reloj no se pierden', () => {
    // Como los guarda el plugin. La serie 2 con lo que se cambió en el reloj; la 3, tal cual el plan.
    const delPlugin = [
      { id: 'e1:d.0.1.0', accion: 'listo', clave: 'd.0.1.0', t: t(150) },
      { id: 'e1:0.2.0', accion: 'listo', clave: '0.2.0', t: t(240), reps: '6', kg: '77.5' },
      { id: 'e1:d.0.2.0', accion: 'listo', clave: 'd.0.2.0', t: t(330) },
      { id: 'e1:0.3.0', accion: 'listo', clave: '0.3.0', t: t(420) },
    ];
    const leidos = delPlugin.map(leeToqueDelReloj);
    assert.deepEqual(leidos[1], { id: 'e1:0.2.0', accion: 'listo', clave: '0.2.0', t: t(240), real: { reps: '6', kg: '77.5' } });
    const opciones = { kilosDe: (p) => kilosDelPaso(p, fuerza.exercises[p.idx], { oneRMs: ONE_RMS, unidad: 'kg' }), conPesoDe: () => true };
    const plan75 = opciones.kilosDe(delPlan.pasos.find((p) => p.clave === '0.2.0'));
    assert.equal(String(plan75.kg), '75', 'el plan pedía 75 kg');
    const { registro: alDia } = aplicaLoDelReloj(delPlan, delIphone, leidos, t(450), opciones);
    const fin = { ...alDia, entreno: terminaEntreno(alDia.entreno, t(460)), completed: true, completedAt: new Date(t(460)).toISOString() };
    const serie2 = fin.entreno.hechos['0.2.0'];
    assert.deepEqual([serie2.kg, serie2.reps, serie2.t], ['77.5', '6', t(240)]);
    assert.deepEqual([fin.exercises[0].vueltas[1].weight, fin.exercises[0].vueltas[1].repsHechas], ['77.5', '6'], 'y así queda anotada (progreso, récords, el coach)');
    assert.deepEqual([fin.exercises[0].vueltas[2].weight, fin.exercises[0].vueltas[2].repsHechas], ['75', '8'], 'la que no se cambió, con lo del plan');
    assert.equal(Object.keys(fin.entreno.hechos).filter((c) => c.startsWith('0.')).length, 3, 'tres series, ninguna dos veces');
    // Los mismos toques otra vez (mensaje y fila), ya terminada: nada cambia.
    const otra = aplicaLoDelReloj(delPlan, fin, [...leidos, ...leidos], t(500), opciones);
    assert.equal(otra.aplicadas, 0);
    assert.deepEqual(otra.registro.exercises, fin.exercises);
  });
  prueba('marcar, «Deshacer» y volver a marcar con otro peso en el reloj: en el iPhone queda el último', () => {
    const opciones = { kilosDe: (p) => kilosDelPaso(p, fuerza.exercises[p.idx], { oneRMs: ONE_RMS, unidad: 'kg' }), conPesoDe: () => true };
    const toque = (accion, clave, seg, o = {}) => leeToqueDelReloj({ id: `e1:${clave}:${accion}:${seg}`, accion, clave, t: t(seg), ...o });
    const marca = toque('listo', '0.2.0', 240, { kg: '77.5', reps: '6' });
    const deshace = toque('deshacer', '0.2.0', 250);
    const queda = (r) => [leeAvance(r.entreno).hechos['0.2.0']?.t, r.exercises?.[0]?.vueltas?.[1]?.weight, r.exercises?.[0]?.vueltas?.[1]?.repsHechas];
    const antes = aplicaLoDelReloj(delPlan, delIphone, [toque('listo', 'd.0.1.0', 150)], t(200), opciones).registro;
    // Con otro peso, todo junto (el iPhone estaba apagado) o de uno en uno (estaba cerca).
    const otra = toque('listo', '0.2.0', 260, { kg: '70' });
    const junto = aplicaLoDelReloj(delPlan, antes, [marca, deshace, otra], t(270), opciones).registro;
    assert.deepEqual(queda(junto), [t(260), '70', '8'], 'el peso nuevo, y las reps del plan (las 6 eran de la marca deshecha)');
    let uno = antes;
    [marca, deshace, otra].forEach((x) => { uno = aplicaLoDelReloj(delPlan, uno, [x], x.t, opciones).registro; });
    assert.deepEqual(queda(uno), queda(junto));
    // Sin cambiar nada al volver a marcarla: lo del plan, no lo de la marca deshecha.
    const igual = aplicaLoDelReloj(delPlan, antes, [marca, deshace, toque('listo', '0.2.0', 260)], t(270), opciones).registro;
    assert.deepEqual(queda(igual), [t(260), '75', '8']);
    // Solo «Deshacer»: la serie vuelve a estar pendiente, con su descanso; la serie 1 sigue.
    const sin = aplicaLoDelReloj(delPlan, antes, [marca, deshace], t(255), opciones).registro;
    assert.equal(vistaDelEntreno(delPlan, sin.entreno, t(255)).actual.clave, '0.2.0');
    assert.ok(leeAvance(sin.entreno).hechos['0.1.0']);
    // Los mismos toques otra vez: nada cambia (un «Deshacer» viejo no quita la marca nueva).
    const repetido = aplicaLoDelReloj(delPlan, junto, [marca, deshace, otra], t(280), opciones);
    assert.equal(repetido.aplicadas, 0);
    assert.deepEqual(queda(repetido.registro), queda(junto));
    // En el iPhone ya iba en la serie 3: un «Deshacer» de la 2 que llega tarde no le quita nada.
    const adelante = aplicaLoDelReloj(delPlan, antes, [marca, toque('listo', 'd.0.2.0', 245), toque('listo', '0.3.0', 248)], t(249), opciones).registro;
    const tarde = aplicaLoDelReloj(delPlan, adelante, [deshace], t(250), opciones);
    assert.equal(tarde.aplicadas, 0);
    assert.ok(leeAvance(tarde.registro.entreno).hechos['0.3.0'] && leeAvance(tarde.registro.entreno).hechos['0.2.0']);
  });
  prueba('un toque raro del reloj no inventa datos', () => {
    assert.equal(leeToqueDelReloj({ id: 'x', accion: 'otra', clave: '0.2.0', t: 5 }), null);
    assert.equal(leeToqueDelReloj({ id: 'x', accion: 'listo', clave: '0.2.0' }), null);
    assert.deepEqual(leeToqueDelReloj({ id: 'x', accion: 'listo', clave: '0.2.0', t: 5, reps: '', kg: 'nada', seg: 0 }), { id: 'x', accion: 'listo', clave: '0.2.0', t: 5 });
  });
  prueba('si el resultado llega ANTES que los toques sueltos, los toques ya no cambian nada (no se regresa ni se duplica)', () => {
    const r = leeResultado(delRelojSolo());
    const nuevo = aplicaSesionDelReloj({ 'wr:sessions': { 'f1-w2-d5': delIphone } }, r);
    const reg = nuevo['wr:sessions']['f1-w2-d5'];
    const tarde = aplicaLoDelReloj(delPlan, reg, toques, t(600));
    assert.equal(tarde.aplicadas, 0, 'la sesión ya está terminada: los toques sueltos llegan tarde y no hacen nada');
    assert.deepEqual(leeAvance(tarde.registro.entreno).hechos, leeAvance(reg.entreno).hechos);
  });
}

console.log(`\nprueba-reloj-sin-iphone: ${n} pruebas, todo bien.`);
