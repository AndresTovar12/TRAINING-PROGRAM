/* REDISEÑO DE «ENTRENAR» (16 dic 2026): la ficha anota cada serie con ✓ en el mismo avance que la guía, la cápsula del entreno en curso y lo que ve el coach de
   una sesión anotada sin finalizar. `node scripts/prueba-ficha-de-series.mjs`. La pausa del entreno se prueba en `prueba-entreno.mjs`. */
import assert from 'node:assert/strict';
import {
  pasosDeLaSesion, marcaListo, leeAvance, avanceSinTerminar, ultimaActividad, latidoDelEntreno, cierreSolo, finalizaAMano, pausaEntreno,
} from '../src/lib/entreno.js';
import { exDataTrasListo } from '../src/lib/entrenoDatos.js';
import {
  filasDeLaFicha, marcaDesdeLaFicha, quitaDesdeLaFicha, siguienteDeLaFicha, avanceDelEjercicio, pasosDelEjercicio, kilosDelPaso,
} from '../src/lib/fichaDeSeries.js';
import { elEntrenoEnCurso } from '../src/lib/entrenoEnCurso.js';
import { semanaDelAtleta, sessionIdFor, isoWeekKey } from '../src/lib/training-utils.js';
import { calendarioDelPlan } from '../src/lib/semanasDelPlan.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const dia = {
  day: 'Lun', cat: 'gym', name: 'Día 3 · circuito',
  exercises: [
    { name: 'Bicep Curl', sets: '3', reps: '8', intensity: '40 kg', set: 1 },
    { name: 'Dumbbell French Press', sets: '3', reps: '8', set: 1 },
    { name: 'Back Squat', sets: '3', reps: '5', intensity: '80 kg' },
    { name: 'Plancha', sets: '2', reps: '45', unidad: 'seg' },
  ],
};
const plan = pasosDeLaSesion(dia);
const ex = (idx) => dia.exercises[idx];
const kilosDe = (p) => kilosDelPaso(p, ex(p.idx), { unidad: 'kg' });

console.log('La ficha y la guía');
prueba('el ✓ de la ficha y el «Listo» de la guía escriben la misma clave y lo mismo en exercises', () => {
  const paso = pasosDelEjercicio(plan, 2)[0];
  const t = 1000;
  const desdeFicha = marcaDesdeLaFicha({ plan, registro: {}, paso, ahora: t, kilos: kilosDe(paso), conPeso: true });
  const desdeGuia = { entreno: marcaListo(plan, undefined, t, undefined, paso.clave) };
  desdeGuia.exercises = { [paso.idx]: exDataTrasListo({ paso, exData: undefined, kgPlaneados: kilosDe(paso)?.kg ?? null, conPeso: true }) };
  assert.equal(paso.clave, '2.1.0');
  assert.deepEqual(desdeFicha.entreno.hechos, desdeGuia.entreno.hechos);
  assert.deepEqual(desdeFicha.exercises, desdeGuia.exercises);
  assert.deepEqual([desdeFicha.exercises[2].repsHechas, desdeFicha.exercises[2].weight, desdeFicha.exercises[2].vueltas[0]], ['5', '80', { repsHechas: '5', weight: '80' }]);
});
prueba('abrir la ficha (armar sus filas) no empieza el entreno; el primer ✓ sí pone inicio', () => {
  const filas = filasDeLaFicha({ plan, idx: 2, entreno: undefined, kilosDe });
  assert.equal(filas.length, 3);
  assert.deepEqual(filas.map((f) => [f.rotulo, f.n, f.hecha]), [['SERIE', 1, false], ['SERIE', 2, false], ['SERIE', 3, false]]);
  assert.equal(filas[0].texto, '5 reps · 80 kg');
  const r = marcaDesdeLaFicha({ plan, registro: {}, paso: filas[0].paso, ahora: 5000, kilos: kilosDe(filas[0].paso), conPeso: true });
  assert.equal(leeAvance(r.entreno).inicio, 5000);
  const r2 = marcaDesdeLaFicha({ plan, registro: r, paso: filas[1].paso, ahora: 9000, kilos: kilosDe(filas[1].paso), conPeso: true });
  assert.equal(leeAvance(r2.entreno).inicio, 5000, 'el segundo ✓ no mueve el inicio');
});
prueba('lo que se cambia viaja en la marca y la fila dice «Cambiada»; lo planeado no viaja', () => {
  const paso = pasosDelEjercicio(plan, 2)[1];
  const igual = marcaDesdeLaFicha({ plan, registro: {}, paso, ahora: 1, real: { reps: '5', kg: '80' }, kilos: kilosDe(paso), conPeso: true });
  assert.deepEqual(Object.keys(igual.entreno.hechos[paso.clave]).sort(), ['n', 's', 't'], 'sin cambios: la hora, el nombre y su Set');
  const otro = marcaDesdeLaFicha({ plan, registro: {}, paso, ahora: 1, real: { reps: '4', kg: '85' }, kilos: kilosDe(paso), conPeso: true });
  assert.equal(otro.entreno.hechos[paso.clave].reps, '4');
  assert.equal(otro.entreno.hechos[paso.clave].kg, '85');
  const f = filasDeLaFicha({ plan, idx: 2, entreno: otro.entreno, kilosDe })[1];
  assert.deepEqual([f.hecha, f.cambiada, f.texto], [true, true, '4 reps · 85 kg']);
});
prueba('en una bi-serie las filas son vueltas; tocar ✓ otra vez quita la marca', () => {
  const filas = filasDeLaFicha({ plan, idx: 0, entreno: undefined, kilosDe });
  assert.deepEqual(filas.map((f) => `${f.rotulo} ${f.n}`), ['VUELTA 1', 'VUELTA 2', 'VUELTA 3']);
  const r = marcaDesdeLaFicha({ plan, registro: {}, paso: filas[0].paso, ahora: 1, kilos: kilosDe(filas[0].paso), conPeso: true });
  assert.equal(filasDeLaFicha({ plan, idx: 0, entreno: r.entreno, kilosDe })[0].hecha, true);
  const sin = quitaDesdeLaFicha(r, filas[0].paso);
  assert.equal(filasDeLaFicha({ plan, idx: 0, entreno: sin.entreno, kilosDe })[0].hecha, false);
  assert.equal(quitaDesdeLaFicha(sin, filas[0].paso), sin, 'quitar lo que no está no cambia nada');
});
prueba('«Sigue:» alterna A y B en una bi-serie, va azul en el mismo Set, gris si no, y «Volver al día» al final', () => {
  const sinNada = siguienteDeLaFicha(plan, undefined, 0);
  assert.equal(sinNada.texto, 'Sigue: Dumbbell French Press · vuelta 1');
  assert.equal(sinNada.azul, false, 'sin marcar nada aquí, gris');
  const r = marcaDesdeLaFicha({ plan, registro: {}, paso: pasosDelEjercicio(plan, 0)[0], ahora: 1, kilos: null, conPeso: true });
  const s = siguienteDeLaFicha(plan, r.entreno, 0);
  assert.equal(s.texto, 'Sigue: Dumbbell French Press · vuelta 1');
  assert.equal(s.azul, true, 'el siguiente es del mismo Set y aquí ya hay algo: azul');
  // Todo hecho menos la plancha: desde el squat completo, sigue la plancha (azul: el squat está completo).
  let e;
  plan.pasos.filter((p) => p.tipo !== 'descanso' && p.idx !== 3).forEach((p, k) => { e = marcaListo(plan, e, k + 1, undefined, p.clave); });
  const desdeSquat = siguienteDeLaFicha(plan, e, 2);
  assert.equal(desdeSquat.texto, 'Sigue: Plancha · serie 1');
  assert.equal(desdeSquat.azul, true);
  plan.pasos.filter((p) => p.idx === 3).forEach((p, k) => { e = marcaListo(plan, e, 100 + k, undefined, p.clave); });
  assert.equal(siguienteDeLaFicha(plan, e, 3), null, 'nada pendiente: «Volver al día»');
});
prueba('la pastilla de la lista: «1 de 3 vueltas» y «3 de 3 series»', () => {
  let e = marcaListo(plan, undefined, 1, undefined, '0.1.0');
  assert.deepEqual(avanceDelEjercicio(plan, e, 0), { hechas: 1, total: 3, palabra: 'vueltas' });
  ['2.1.0', '2.2.0', '2.3.0'].forEach((k, i) => { e = marcaListo(plan, e, 2 + i, undefined, k); });
  assert.deepEqual(avanceDelEjercicio(plan, e, 2), { hechas: 3, total: 3, palabra: 'series' });
});

console.log('La cápsula');
prueba('con dos sesiones en curso, la del inicio más reciente; sin fin y sin completed', () => {
  const programa = { id: 'p', clave: null };
  const equipo = { id: 'f', clave: 'fis' };
  const store = {
    'wr:sessions': { a: { entreno: { inicio: 100 } }, b: { entreno: { inicio: 900, fin: 950 } }, c: { entreno: { inicio: 990 }, completed: true } },
    'wr:sessions@fis': { d: { entreno: { inicio: 500 } } },
  };
  const r = elEntrenoEnCurso([programa, equipo], store, 1000);
  assert.deepEqual([r.programa.id, r.id], ['f', 'd']);
  assert.equal(elEntrenoEnCurso([programa], { 'wr:sessions': { b: store['wr:sessions'].b } }, 1000), null);
});

console.log('Lo que ve el coach');
prueba('con avance y sin completed: «Sin terminar · 7 de 18» si ya pasó, «En curso» hoy; nunca «Saltada»', () => {
  assert.equal(avanceSinTerminar(dia, {}), null);
  assert.equal(avanceSinTerminar(dia, { entreno: { inicio: 1, hechos: {} } }), null, 'abierta sin avance: nada');
  const conAvance = marcaDesdeLaFicha({ plan, registro: {}, paso: pasosDelEjercicio(plan, 2)[0], ahora: 1, kilos: null, conPeso: true });
  assert.deepEqual(avanceSinTerminar(dia, conAvance), { hechas: 1, total: plan.total });
  assert.equal(avanceSinTerminar(dia, { ...conAvance, completed: true }), null, 'ya terminada: es «Hecha»');

  const fases = [{ id: 'f1', name: 'Base', weekData: [{ num: 1, days: [{ ...dia, day: 'Mié' }, { ...dia, day: 'Jue', name: 'Otra' }] }] }];
  const hoy = new Date(2026, 11, 17, 10); // jueves 17 dic 2026
  const puntero = { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: isoWeekKey(hoy) };
  const id = (dayIdx) => sessionIdFor('periodized', 'f1', 1, dayIdx);
  const r = semanaDelAtleta(fases, 'periodized', puntero, { [id(0)]: conAvance, [id(1)]: conAvance }, hoy);
  const [mie, jue] = [r.dias[2], r.dias[3]];
  assert.equal(mie.estado, 'sinTerminar');
  assert.deepEqual(mie.series, { hechas: 1, total: plan.total });
  assert.equal(jue.estado, 'enCurso');
  assert.equal(r.saltadas, 0, 'no cuenta como saltada');
  assert.equal(r.hechas, 0, 'ni como hecha');
  const sinNada = semanaDelAtleta(fases, 'periodized', puntero, {}, hoy);
  assert.equal(sinNada.dias[2].estado, 'saltada', 'sin nada anotado, ayer sigue siendo «Saltada»');

  const cal = calendarioDelPlan({ fases, cursor: puntero, sesiones: { [id(0)]: conAvance }, hoy: '2026-12-17' });
  const ayer = cal.semana('2026-12-14').dias[2];
  assert.equal(ayer.estado, 'sinTerminar');
  assert.deepEqual(ayer.sesiones[0].series, { hechas: 1, total: plan.total });
});

console.log('Una sesión que quedó a medias (17 dic 2026)');
{
  const MIN = 60000; const H = 60 * MIN; const DIA = 24 * H;
  const ahora = Date.UTC(2026, 11, 17, 18);
  const programa = { id: 'p', clave: null };
  const con = (registro) => ({ 'wr:sessions': { s1: registro } });
  const paso0 = pasosDelEjercicio(plan, 2)[0];
  const marcada = (inicio, t) => marcaDesdeLaFicha({ plan, registro: { entreno: { inicio } }, paso: paso0, ahora: t, kilos: null, conPeso: true });

  prueba('inicio hace 23 días sin señal: sin cápsula, y al abrir la app se cierra sola con la fecha de su última actividad', () => {
    const vieja = marcada(ahora - 23 * DIA, ahora - 23 * DIA + 10 * MIN);
    assert.equal(ultimaActividad(vieja.entreno), ahora - 23 * DIA + 10 * MIN);
    assert.equal(elEntrenoEnCurso([programa], con(vieja), ahora), null);
    const r = cierreSolo(vieja, ahora, { ruta: { lat: [1], lon: [2] } });
    assert.equal(r.registro.completed, true);
    assert.equal(r.registro.entreno.fin, ahora - 23 * DIA + 10 * MIN);
    assert.equal(r.registro.completedAt, new Date(ahora - 23 * DIA + 10 * MIN).toISOString(), 'cuenta para su fecha real, no para hoy');
    assert.equal(r.registro.entreno.cerradaSola, true);
    assert.deepEqual(r.registro.ruta, { lat: [1], lon: [2] }, 'guarda la línea que quedó en el teléfono');
    assert.equal(r.borraCopia, true);
  });
  prueba('inicio hace 3 días pero una serie hace 10 min: sí hay cápsula', () => {
    const viva = marcada(ahora - 3 * DIA, ahora - 10 * MIN);
    assert.equal(elEntrenoEnCurso([programa], con(viva), ahora).id, 's1');
    assert.equal(cierreSolo(viva, ahora), null);
  });
  prueba('última actividad hace 8 h: sin cápsula y todavía sin cerrar', () => {
    const ocho = marcada(ahora - 9 * H, ahora - 8 * H);
    assert.equal(elEntrenoEnCurso([programa], con(ocho), ahora), null);
    assert.equal(cierreSolo(ocho, ahora), null);
  });
  prueba('un Ironman de 14 h con GPS (señal cada 5 min): nunca se esconde ni se cierra', () => {
    let reg = { entreno: { inicio: ahora - 14 * H } };
    let escrituras = 0;
    for (let t = ahora - 14 * H + MIN; t <= ahora; t += MIN) {
      const nuevo = latidoDelEntreno(reg.entreno, t); // el GPS avanza cada minuto; solo se escribe cada 5
      if (nuevo !== reg.entreno) { escrituras += 1; reg = { ...reg, entreno: nuevo }; }
      assert.equal(cierreSolo(reg, t), null, `se cerró a las ${(t - (ahora - 14 * H)) / H} h`);
      assert.ok(elEntrenoEnCurso([programa], con(reg), t), 'la cápsula lo enseña todo el tiempo');
    }
    assert.ok(escrituras >= 160 && escrituras <= 170, `una escritura cada 5 min (${escrituras})`);
  });
  prueba('sin avance y 12 h: solo se quita inicio', () => {
    const r = cierreSolo({ entreno: { inicio: ahora - 13 * H } }, ahora);
    assert.equal(r.registro.completed, undefined);
    assert.equal(r.registro.entreno.inicio, undefined);
  });
  prueba('pausar cuenta como actividad (senal)', () => {
    const p = pausaEntreno(plan, { inicio: ahora - 7 * H }, ahora - MIN);
    assert.equal(ultimaActividad(p), ahora - MIN);
  });
  prueba('finalizar a mano tras 7 h sin actividad: completedAt = la última actividad', () => {
    const siete = marcada(ahora - 8 * H, ahora - 7 * H);
    const f = finalizaAMano(siete, ahora);
    assert.equal(f.completedAt, new Date(ahora - 7 * H).toISOString());
    assert.equal(f.entreno.fin, ahora - 7 * H);
    const reciente = marcada(ahora - 2 * H, ahora - H);
    assert.equal(finalizaAMano(reciente, ahora).completedAt, new Date(ahora).toISOString(), 'con actividad reciente, la hora de ahora');
  });
  prueba('el coach ve «Hecha · 7 de 18 · se cerró sola»', () => {
    const fases = [{ id: 'f1', name: 'Base', weekData: [{ num: 1, days: [{ ...dia, day: 'Mié' }] }] }];
    const hoy = new Date(2026, 11, 17, 10);
    const puntero = { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: isoWeekKey(hoy) };
    const id = sessionIdFor('periodized', 'f1', 1, 0);
    const sola = cierreSolo(marcada(Date.UTC(2026, 11, 16, 15), Date.UTC(2026, 11, 16, 15, 20)), Date.UTC(2026, 11, 17, 12)).registro;
    const r = semanaDelAtleta(fases, 'periodized', puntero, { [id]: sola }, hoy);
    assert.deepEqual([r.dias[2].estado, r.dias[2].cerradaSola, r.dias[2].series], ['hecha', true, { hechas: 1, total: plan.total }]);
    const cal = calendarioDelPlan({ fases, cursor: puntero, sesiones: { [id]: sola }, hoy: '2026-12-17' });
    const s = cal.semana('2026-12-14').dias[2].sesiones[0];
    assert.deepEqual([s.estado, s.cerradaSola, s.series], ['hecha', true, { hechas: 1, total: plan.total }]);
  });
}

console.log(`✓ ${n} pruebas de la ficha, la cápsula y lo que ve el coach`);
