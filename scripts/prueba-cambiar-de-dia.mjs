/* «Cambiar de día» (14 dic 2026): `node scripts/prueba-cambiar-de-dia.mjs`. Un entreno pasa a otro día sin mover el plan, y TODO lo que decide «qué toca el día X» lo ve ahí:
   Home, Entrenar, Tu calendario, el reloj y la ficha del coach. Hoy es el sábado 12 de diciembre de 2026 (semana 50). */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { register } from 'node:module';

assert.ok(existsSync(new URL('../src/lib/cambiosDeDia.js', import.meta.url)));
register('data:text/javascript,' + encodeURIComponent(`
  import { existsSync } from 'node:fs';
  import { fileURLToPath } from 'node:url';
  const SRC = ${JSON.stringify(new URL('../src/', import.meta.url).href)};
  export async function resolve(esp, ctx, next) {
    if (esp.startsWith('@/')) {
      const base = new URL(esp.slice(2), SRC);
      for (const ext of ['', '.js', '.jsx']) {
        const u = new URL(base.href + ext);
        if (existsSync(fileURLToPath(u))) return next(u.href, ctx);
      }
    }
    return next(esp, ctx);
  }
`));
const P = await import('../src/lib/programas.js');
const C = await import('../src/lib/cambiosDeDia.js');
const T = await import('../src/lib/training-utils.js');
const { calendarioDelPlan } = await import('../src/lib/semanasDelPlan.js');
const { adaptadorDeRegistros, fasesConPegadas } = await import('../src/lib/pegadas.js');

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log('  ✓', nombre); };
const s = (day, name, cat = 'gym') => ({ day, name, cat, exercises: [{ name: 'Puente', sets: '3', reps: '10' }] });
const fases = (...f) => f.map(([id, k, dias]) => ({ id, name: id, weekData: Array.from({ length: k }, (_, i) => ({ num: i + 1, days: dias(i + 1) })) }));
const programa = (id, o) => ({ id, clave: id, esPrincipal: false, kind: 'periodized', hasPlan: true, conSesiones: true, altaEn: null, ...o });
const enSemana = (phaseId, weekNum, o) => ({ phaseId, weekNum, dayIdx: 0, fijadoEn: '2026-W50', ...o });
const el = (d, m = 12, a = 2026) => new Date(a, m - 1, d, 12);
const hoy = el(12);

const coach = programa('p1', { clave: null, esPrincipal: true, profesionalId: 'andres', phases: fases(
  ['base', 2, (k) => [s('Lun', `Full A${k}`), s('Mié', `Full B${k}`)]],
  ['fuerza', 4, (k) => [s('Lun', `Pesado ${k}`), s('Mar', `Velocidad ${k}`), s('Sáb', `Técnica ${k}`), s('Dom', 'Descanso', 'off')]],
) });
const fisio = programa('fis', { profesionalId: 'ana', phases: fases(['rodilla', 9, (k) => [s('Mié', `Cadera ${k}`), s('Sáb', `Control ${k}`)]]) });
const base = { 'wr:cursor': enSemana('fuerza', 2), 'wr:cursor@fis': enSemana('rodilla', 1) };
const mueve = (store, p, id, dia, cuando = hoy) => {
  const m = P.movimientoDeSesion(p, store, id, { hoy: cuando });
  const c = C.cambioPara(m, dia);
  return c === undefined ? null : P.conCambioDeDia(store, p, id, c);
};
const deHoy = (programas, store, d) => P.entradasDeHoy(programas, store, d).map((e) => e.day.name);
const semana = (programas, store, d, o) => P.semanaUnificada(programas, store, { hoy: d, ...o }).flatMap((x) => x.fuentes.filter((f) => !f.descanso).map((f) => `${Number(x.fecha.slice(8))} ${f.day.name}`));
const TEC = 'fuerza-w2-d2';

console.log('Mover');
const movida = mueve(base, coach, TEC, '2026-12-15');
prueba('se guarda por programa, con su llave de siempre', () => assert.deepEqual(movida['wr:dias'], { [TEC]: { de: '2026-12-12', a: '2026-12-15' } }));
prueba('el puntero y lo del fisio no cambian', () => { assert.equal(movida['wr:cursor'], base['wr:cursor']); assert.equal(movida['wr:dias@fis'], undefined); });
prueba('Home: hoy ya no sale, y sale el martes 15 junto a lo de ese día', () => {
  assert.deepEqual(deHoy([coach, fisio], base, hoy), ['Técnica 2', 'Control 1']);
  assert.deepEqual(deHoy([coach, fisio], movida, hoy), ['Control 1']);
  assert.deepEqual(deHoy([coach, fisio], movida, el(15)), ['Velocidad 3', 'Técnica 2']);
});
prueba('Home: la tira cuenta una menos hoy; a dónde se fue solo lo sabe el calendario', () => {
  const r = P.resumenDeLaSemana(P.semanaUnificada([coach], movida, { hoy }));
  assert.deepEqual(r.days.map((d) => d.sesiones), [1, 1, 0, 0, 0, 0, 0]);
  assert.deepEqual(P.semanaUnificada([coach], movida, { hoy })[5].seFueron.map((x) => [x.day.name, x.a]), [['Técnica 2', '2026-12-15']]);
  assert.equal(C.diaConMes('2026-12-15'), 'martes 15 dic');
  assert.deepEqual(P.resumenDeLaSemana(P.semanaUnificada([coach], movida, { hoy: el(19) })).days.map((d) => d.sesiones), [1, 2, 0, 0, 0, 1, 0]);
});
prueba('Entrenar: en la semana que viene sale con su semana de verdad y su día de antes', () => {
  const d = P.semanaUnificada([coach, fisio], movida, { vista: { faseId: 'fuerza', semana: 3 }, hoy: el(19), conAparte: true })[1];
  assert.deepEqual(d.fuentes.map((f) => [f.day.name, f.week.num, f.id, f.era]), [['Velocidad 3', 3, 'fuerza-w3-d1', undefined], ['Técnica 2', 2, TEC, '2026-12-12']]);
});
prueba('Tu calendario: igual', () => {
  assert.deepEqual(semana([coach, fisio], movida, hoy, { calendario: true }), ['7 Pesado 2', '8 Velocidad 2', '9 Cadera 1', '12 Control 1']);
  assert.deepEqual(semana([coach, fisio], movida, el(19), { calendario: true }), ['14 Pesado 3', '15 Velocidad 3', '15 Técnica 2', '16 Cadera 2', '19 Técnica 3', '19 Control 2']);
});
prueba('el reloj: las sesiones de cada día salen de la misma función que Home', () => assert.deepEqual([12, 13, 14, 15].map((d) => deHoy([coach], movida, el(d)).length), [0, 0, 1, 2]));
prueba('lo anotado sigue en su llave: hecha el martes, cuenta como hecha', () => {
  const hecha = { ...movida, 'wr:sessions': { [TEC]: { completed: true, completedAt: '2026-12-15T19:00:00Z' } } };
  assert.equal(P.entradasDeHoy([coach], hecha, el(15))[1].hecha, true);
});

console.log('Límites');
const puede = (p, store, id, cuando = hoy) => P.movimientoDeSesion(p, store, id, { hoy: cuando });
prueba('nunca a un día que ya pasó', () => { assert.equal(puede(coach, base, TEC).desde, '2026-12-12'); assert.equal(mueve(base, coach, TEC, '2026-12-11'), null); });
prueba('una de un día que ya pasó sí se puede pasar a hoy o después', () => { const x = mueve(base, coach, 'fuerza-w2-d1', '2026-12-13'); assert.deepEqual(deHoy([coach], x, el(13)), ['Velocidad 2']); });
prueba('con coach, hasta el final del plan (domingo 27)', () => {
  assert.equal(puede(coach, base, TEC).hasta, '2026-12-27');
  assert.ok(mueve(base, coach, TEC, '2026-12-27'));
  assert.equal(mueve(base, coach, TEC, '2026-12-28'), null);
});
const comprado = programa('compra:b', { comprado: true, profesionalId: 'laura', compra: { inicio: '2026-11-30', ventanaSemanas: 2, tipo: 'membresia' }, phases: fases(
  ['aerobica', 4, (k) => [s('Sáb', `Rodaje ${k}`)]], ['ritmo', 4, (k) => [s('Lun', `Series ${k}`)]],
).map((f) => ({ ...f, weekData: f.weekData.map((w) => (f.id === 'ritmo' ? { num: w.num, bloqueada: true, days: [{ day: 'Lun', bloqueada: true }] } : w)) })) });
const conCompra = { ...base, 'wr:cursor@compra:b': enSemana('aerobica', 2) };
prueba('comprado: hasta la última semana abierta, nunca a una bloqueada', () => {
  assert.equal(puede(comprado, conCompra, 'aerobica-w2-d0').hasta, '2026-12-27');
  assert.equal(mueve(conCompra, comprado, 'aerobica-w2-d0', '2026-12-28'), null);
  assert.equal(puede(comprado, conCompra, 'ritmo-w1-d0'), null);
});
prueba('empezada, hecha, en pausa, de alta o un descanso: no se mueve', () => {
  const con = (r) => ({ ...base, 'wr:sessions': { [TEC]: r } });
  assert.equal(puede(coach, con({ entreno: { hechos: { '0.1.0': { t: 1 } } } }), TEC), null);
  assert.equal(puede(coach, con({ completed: true }), TEC), null);
  assert.ok(puede(coach, con({ entreno: { inicio: 1, hechos: {} } }), TEC), 'abrir y cerrar sin hacer nada no cuenta');
  assert.equal(puede(coach, { ...base, 'wr:cursor': enSemana('fuerza', 2, { pausa: '2026-12-12' }) }, TEC), null);
  assert.equal(puede({ ...coach, altaEn: '2026-12-01' }, base, TEC), null);
  assert.equal(puede(coach, base, 'fuerza-w2-d3'), null);
});
const rutina = programa('r', { kind: 'weekly', phases: fases(['x', 1, () => [s('Jue', 'Rutina jueves'), s('Sáb', 'Rutina sábado')]]) });
prueba('una rutina que se repite: solo dentro de su semana', () => {
  const id = 'wk-2026-W50-d1';
  assert.equal(puede(rutina, {}, id).hasta, '2026-12-13');
  const x = mueve({}, rutina, id, '2026-12-13');
  assert.deepEqual([12, 13, 19].map((d) => deHoy([rutina], x, el(d))), [[], ['Rutina sábado'], ['Rutina sábado']]);
  assert.equal(puede(rutina, {}, 'wk-2026-W50-d1', el(13)).ahora, '2026-12-12');
});

console.log('La marca');
prueba('«Reprogramado – sáb 19», igual en toda la app', () => {
  assert.equal(C.textoReprogramado('2026-12-19'), 'Reprogramado – sáb 19');
  assert.equal(C.textoReprogramado('2026-12-14'), 'Reprogramado – lun 14');
  assert.equal(C.textoReprogramado('2026-12-09'), 'Reprogramado – mié 9');
});

console.log('Regresarla, Deshacer y descartar');
prueba('«Regresar al…»: solo si su día no ha pasado', () => {
  const m = P.movimientoDeSesion(coach, movida, TEC, { hoy });
  assert.ok(m.de >= m.desde && m.de <= m.hasta, 'el sábado 12 es hoy: se puede regresar');
  assert.equal(C.cambioPara(m, m.de), null, 'regresar quita el cambio');
  const otra = mueve(base, coach, 'fuerza-w2-d1', '2026-12-15');
  const n = P.movimientoDeSesion(coach, otra, 'fuerza-w2-d1', { hoy });
  assert.ok(n.de < n.desde, 'el martes 8 ya pasó: no se ofrece');
  assert.equal(C.cambioPara(n, n.de), undefined, 'y aunque se pidiera, no se puede');
});
prueba('lo que se fue no sale en Home ni en Entrenar: solo el calendario lo trae', () => {
  const r = P.resumenDeLaSemana(P.semanaUnificada([coach], movida, { hoy }));
  assert.equal(r.days[5].seFueron, undefined, 'la tira y la tarjeta de Home no lo traen');
  assert.deepEqual(P.entradasDeHoy([coach], movida, hoy), [], 'hoy no queda nada que decir');
  assert.equal(P.semanaUnificada([coach], movida, { hoy, calendario: true })[5].seFueron.length, 1, 'el calendario sí');
});
prueba('a su día original: se borra el cambio', () => assert.deepEqual(mueve(movida, coach, TEC, '2026-12-12')['wr:dias'], {}));
prueba('moverla otra vez conserva su día original', () => assert.deepEqual(mueve(movida, coach, TEC, '2026-12-17')['wr:dias'], { [TEC]: { de: '2026-12-12', a: '2026-12-17' } }));
prueba('Deshacer: vuelve a lo de antes, haya o no otro cambio', () => {
  assert.deepEqual(P.conCambioDeDia(movida, coach, TEC, null)['wr:dias'], {});
  const otra = mueve(movida, coach, TEC, '2026-12-17');
  assert.deepEqual(P.conCambioDeDia(otra, coach, TEC, movida['wr:dias'][TEC]), movida);
});
prueba('si el plan se mueve (él o su coach), el cambio se descarta', () => {
  const x = { ...movida, 'wr:cursor': enSemana('fuerza', 1) };
  assert.deepEqual(deHoy([coach], x, el(15)), ['Velocidad 2']);
  assert.deepEqual(P.diasPorQuitar([coach], x), [{ clave: 'wr:dias', llaves: [TEC] }]);
});
prueba('si se pausa, también; y avanzar con el calendario NO lo descarta', () => {
  assert.equal(P.diasPorQuitar([coach], { ...movida, 'wr:cursor': T.pausarPlan(base['wr:cursor'], hoy) }).length, 1);
  const despues = { ...movida, 'wr:cursor': T.cursorAlDia(coach.phases, base['wr:cursor'], el(15)) };
  assert.equal(despues['wr:cursor'].weekNum, 3);
  assert.deepEqual(P.diasPorQuitar([coach], despues), []);
  assert.deepEqual(deHoy([coach], despues, el(15)), ['Velocidad 3', 'Técnica 2']);
});
prueba('mover el del coach no toca lo del fisio', () => {
  const x = mueve(movida, fisio, 'rodilla-w1-d1', '2026-12-14');
  const y = { ...x, 'wr:cursor': enSemana('fuerza', 1) };
  assert.deepEqual(P.diasPorQuitar([coach, fisio], y).map((z) => z.clave), ['wr:dias']);
});

console.log('Sesiones pegadas');
prueba('lo que el fisio le pegó al coach se guarda con su llave estable', () => {
  const regla = { id: 'abc12345', nombre: 'Movilidad', sesion: { name: 'Movilidad', cat: 'recovery', exercises: [{ name: 'x' }] }, dias: ['Mié'], alcance: { tipo: 'todo' }, omitir: [] };
  const phases = fasesConPegadas([regla], coach.phases, { autorId: 'ana' });
  const { vista, llaveEstable } = adaptadorDeRegistros(phases);
  const pegada = programa('x:sobre', { sobre: true, sigueA: coach, phases, vistaDeRegistros: vista, llaveEstable });
  const i = P.semanaUnificada([coach, pegada], base, { hoy })[2].fuentes[0]?.id;
  assert.ok(i, 'la pegada cae el miércoles');
  const x = mueve(base, pegada, i, '2026-12-13');
  assert.match(Object.keys(x['wr:dias@x:sobre'])[0], /abc12345/);
  assert.deepEqual(deHoy([coach, pegada], x, el(13)), ['Movilidad']);
});

console.log('Su coach');
prueba('la semana en la ficha: la movida no sale como saltada', () => {
  const v = mueve(base, coach, 'fuerza-w2-d1', '2026-12-13');
  const cambios = C.cambiosDeDia({ phases: coach.phases, kind: 'periodized', cursor: base['wr:cursor'] }, v['wr:dias']);
  const antes = T.semanaDelAtleta(coach.phases, 'periodized', base['wr:cursor'], {}, hoy);
  const ahora = T.semanaDelAtleta(coach.phases, 'periodized', base['wr:cursor'], {}, hoy, cambios);
  assert.deepEqual([antes.saltadas, ahora.saltadas], [2, 1]);
  assert.deepEqual([ahora.dias[1].estado, ahora.dias[6].estado, ahora.dias[6].nombre, ahora.dias[6].movidas], ['nada', 'viene', 'Velocidad 2', ['2026-12-08']]);
  assert.equal(ahora.tocan, antes.tocan);
});
prueba('el calendario de Entrenos: tampoco, y sale en su día nuevo con el de antes', () => {
  const v = mueve(base, coach, 'fuerza-w2-d1', '2026-12-15');
  const cambios = C.cambiosDeDia({ phases: coach.phases, kind: 'periodized', cursor: base['wr:cursor'] }, v['wr:dias']);
  const c = calendarioDelPlan({ fases: coach.phases, cursor: base['wr:cursor'], sesiones: {}, hoy: '2026-12-12', cambios });
  assert.deepEqual(c.semana('2026-12-07').dias.map((d) => d.estado), ['saltada', 'libre', 'libre', 'libre', 'libre', 'hoy', 'libre']);
  assert.deepEqual(c.semana('2026-12-14').dias[1].sesiones.map((x) => [x.nombre, x.estado, x.era]), [['Velocidad 3', 'viene', undefined], ['Velocidad 2', 'viene', '2026-12-08']]);
});

console.log('Tu calendario');
prueba('del primer inicio al último final', () => assert.deepEqual(P.limitesDelCalendario([coach, fisio, comprado], conCompra, hoy), { desde: '2026-11-16', hasta: '2027-02-01' }));
prueba('cada programa sale solo en sus semanas (sin repetir la última)', () => {
  assert.deepEqual(semana([coach, fisio], base, el(30), { calendario: true }), ['30 Cadera 4', '2 Control 4']);
  assert.deepEqual(semana([coach, fisio], base, el(18, 11), { calendario: true }), ['16 Full A1', '18 Full B1']);
});
prueba('una semana cerrada de un comprado: su candado y el día en que se abre', () => {
  const x = P.semanaUnificada([coach, comprado], conCompra, { hoy: el(30), calendario: true });
  assert.deepEqual(x.cerrados.map((c) => [c.programa.id, c.abre]), [['compra:b', '2026-12-14']]);
  assert.ok(x.every((d) => d.fuentes.length === 0));
});
prueba('en pausa, lo que sigue no tiene fecha', () => assert.deepEqual(semana([coach], { 'wr:cursor': enSemana('fuerza', 2, { pausa: '2026-12-12' }) }, el(15), { calendario: true }), []));
console.log(`cambiar de día: ${n} pruebas bien`);
