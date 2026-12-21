/* «Tus programas» y lo de adentro de uno (14 dic 2026): `node scripts/prueba-tu-programa.mjs`. Hoy es el sábado 12 de diciembre de 2026 (semana 50). */
import assert from 'node:assert/strict';
import { register } from 'node:module';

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
const X = await import('../src/lib/tuPrograma.js');
let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log('  ✓', nombre); };
const s = (day, name, cat = 'gym') => ({ day, name, cat, exercises: [{ name: 'Puente', sets: '3', reps: '10' }] });
const fases = (...f) => f.map(([id, k, dias, abiertas = k]) => ({ id, name: id, color: '#123456', weekData: Array.from({ length: k }, (_, i) => (i < abiertas ? { num: i + 1, days: dias(i + 1) } : { num: i + 1, bloqueada: true, days: [{ day: 'Lun', bloqueada: true }] })) }));
const programa = (id, o) => ({ id, clave: id, esPrincipal: false, kind: 'periodized', estructura: 'fases', hasPlan: true, conSesiones: true, altaEn: null, ...o });
const en = (phaseId, weekNum, o) => ({ phaseId, weekNum, dayIdx: 0, fijadoEn: '2026-W50', ...o });
const hoy = new Date(2026, 11, 12, 12);
const tres = (k) => [s('Lun', `A${k}`), s('Mié', `B${k}`), s('Sáb', `C${k}`), s('Dom', 'Descanso', 'off')];
const coach = programa('p1', { clave: null, esPrincipal: true, profesional: { full_name: 'Andrés Tovar', profesion: 'Entrenador' }, phases: fases(['Base', 4, tres], ['Fuerza máxima', 4, tres], ['Velocidad', 3, tres]) });
const pegada = programa('s', { clave: 'ana:sobre', sobre: true, sigueA: coach, profesional: { full_name: 'Ana Ruiz', profesion: 'Fisioterapeuta' }, phases: coach.phases.map((f) => ({ ...f, weekData: f.weekData.map((w) => ({ num: w.num, days: [s('Mié', 'Movilidad')] })) })) });
const fisio = programa('p2', { profesional: { full_name: 'Ana Ruiz', profesion: 'Fisioterapeuta' }, phases: fases(['Control', 2, (k) => [s('Vie', `Rodilla ${k}`)]]) });
const compra = { id: 'c', tipo: 'membresia', estado: 'activa', inicio: '2026-11-30', ventanaSemanas: 4, precio: 349, periodoHasta: '2027-01-12T18:00:00Z' };
const pagado = programa('compra:c', { comprado: true, compra, profesional: { full_name: 'Laura Paz' }, phases: fases(['Base aeróbica', 4, (k) => [s('Mar', `Rodaje ${k}`)]], ['Ritmo', 4, (k) => [s('Mar', `Series ${k}`)], 2]) });
const vencido = programa('compra:v', { comprado: true, hasPlan: false, conSesiones: false, phases: [], compra: { tipo: 'membresia', estado: 'vencida' } });
const todos = [coach, fisio, pegada, pagado, vencido];
const store = {
  'wr:cursor': en('Fuerza máxima', 2), 'wr:cursor@p2': en('Control', 2), 'wr:cursor@compra:c': en('Base aeróbica', 2),
  'wr:sessions': { 'Fuerza máxima-w2-d0': { completed: true } }, 'wr:sessions@p2': { 'Control-w2-d0': { completed: true } }, 'wr:sessions@ana:sobre': { 'Fuerza máxima-w2-d0': { completed: true } },
};

console.log('La lista');
prueba('todos, en su orden y sin lo pegado', () => assert.deepEqual(X.programasEnLista(todos, 'p1').map((p) => p.id), ['p1', 'p2', 'compra:c', 'compra:v']));
prueba('el abierto sale aunque no tenga sesiones', () => assert.deepEqual(X.programasEnLista([{ ...coach, conSesiones: false }, { ...fisio, conSesiones: false }], 'p1').map((p) => p.id), ['p1']));
prueba('cada uno cuenta su semana, con lo que le pegaron y sin descansos', () => {
  assert.deepEqual(X.cuentaDeEstaSemana(coach, todos, store, hoy), { hechas: 2, total: 4 });
  assert.deepEqual(X.cuentaDeEstaSemana(fisio, todos, store, hoy), { hechas: 1, total: 1 });
  assert.deepEqual(X.cuentaDeEstaSemana(pagado, todos, store, hoy), { hechas: 0, total: 1 });
});
prueba('uno vencido o de quien ya dio de alta no suma', () => assert.deepEqual([coach, vencido, { ...fisio, altaEn: 'x' }].map(X.mandaSesiones), [true, false, false]));
prueba('un entreno que se pasó a la otra semana deja de contar en esta', () => assert.equal(X.cuentaDeEstaSemana(coach, [coach], { ...store, 'wr:dias': { 'Fuerza máxima-w2-d2': { de: '2026-12-12', a: '2026-12-15' } } }, hoy).total, 2));
prueba('de quién es', () => {
  assert.equal(X.quienEnLaLista(coach, null), 'Andrés Tovar · coach');
  assert.equal(X.quienEnLaLista({ ...coach, profesional: null }, { full_name: 'Andrés Tovar' }), 'Andrés Tovar · coach');
  assert.equal(X.etiquetaDeLaTarjeta(fisio, null), 'Tu fisio · Ana Ruiz');
  // De uno de la vitrina se dice de quién es; lo que paga, solo a quien le tocan los cobros y solo si lo pagó (versión 1, todo gratis).
  const suyo = { ...pagado, profesional: { full_name: 'Laura Paz' } };
  assert.equal(X.quienEnLaLista(suyo), 'De Laura Paz');
  assert.equal(X.etiquetaDeLaTarjeta(suyo, null), 'De Laura Paz');
  assert.equal(X.quienEnLaLista(suyo, null, true), 'Membresía · $349 al mes');
  assert.equal(X.quienEnLaLista({ ...suyo, compra: { ...suyo.compra, precio: 0 } }, null, true), 'De Laura Paz');
  assert.equal(X.textoDeCompra({ ...compra, canceladaEn: 'x' }), 'Cancelada · la tienes hasta el 12 ene');
  assert.equal(X.textoDeCompra({ tipo: 'pago_unico' }), 'Tuyo para siempre');
});

console.log('Dentro de un programa');
prueba('en qué va', () => {
  assert.equal(X.dondeVaElPrograma(coach, store, hoy).texto, 'Fuerza máxima · semana 2 de 4');
  assert.equal(X.dondeVaElPrograma({ ...coach, estructura: 'semanas' }, store, hoy).texto, 'Semana 6 de 11');
  assert.equal(X.dondeVaElPrograma(coach, { 'wr:cursor': en('Fuerza máxima', 2, { pausa: '2026-12-11' }) }, hoy).texto, 'En pausa · Fuerza máxima');
  assert.equal(X.dondeVaElPrograma(coach, { 'wr:cursor': en('Base', 1, { fijadoEn: '2026-W51' }) }, hoy).texto, 'Empieza el 14 dic');
});
prueba('cada fase, una palabra', () => {
  assert.deepEqual(X.fasesDelPrograma(coach, store, hoy).map((f) => f.texto), ['Completada', 'Vas aquí', '28 dic']);
  assert.deepEqual(X.fasesDelPrograma(coach, { 'wr:cursor': en('Fuerza máxima', 2, { pausa: '2026-12-11' }) }, hoy).map((f) => f.texto), ['Completada', 'En pausa', '']);
});
prueba('comprado: la fase cerrada y sus semanas dicen cuándo se abren', () => {
  const cerrada = { ...pagado, phases: fases(['Base aeróbica', 4, (k) => [s('Mar', `Rodaje ${k}`)]], ['Ritmo', 4, () => [], 0]), compra: { ...compra, ventanaSemanas: 2 } };
  assert.deepEqual(X.fasesDelPrograma(cerrada, store, hoy).map((f) => f.texto), ['Vas aquí', 'Se abre el 14 dic']);
  assert.deepEqual(X.semanasDelPrograma(pagado, store, 'Ritmo', hoy).map((x) => [x.cerrada, x.fechas]), [[false, '28 dic – 3 ene'], [false, '4 – 10 ene'], [true, 'Se abre el 14 dic'], [true, 'Se abre el 21 dic']]);
});
prueba('las semanas con sus fechas; la actual es una', () => assert.deepEqual(X.semanasDelPrograma(coach, store, 'Fuerza máxima', hoy).map((x) => [x.nombre, x.fechas, x.esAqui]), [
  ['Semana 1', '30 nov – 6 dic', false], ['Semana 2', '7 – 13 dic', true], ['Semana 3', '14 – 20 dic', false], ['Semana 4', '21 – 27 dic', false]]));
prueba('sus días, con lo pegado adentro y sin el descanso', () => {
  const semana = X.semanasDelPrograma(coach, store, 'Fuerza máxima', hoy)[1];
  assert.deepEqual(X.diasDeLaSemanaDelPrograma(coach, todos, store, semana).map((d) => `${d.clave} ${d.numero}: ${d.fuentes.map((f) => f.day.name).join(', ')}`), ['Lun 7: A2', 'Mié 9: B2, Movilidad', 'Sáb 12: C2']);
});
prueba('en pausa, lo que sigue no tiene fecha pero se puede mirar', () => {
  const pausado = { 'wr:cursor': en('Fuerza máxima', 2, { pausa: '2026-12-11' }) };
  const semana = X.semanasDelPrograma(coach, pausado, 'Fuerza máxima', hoy)[2];
  assert.deepEqual([semana.lunes, semana.fechas], [null, 'Sin fecha']);
  assert.deepEqual(X.diasDeLaSemanaDelPrograma(coach, todos, pausado, semana).map((d) => d.clave), ['Lun', 'Mié', 'Sáb']);
});
console.log(`tu programa: ${n} pruebas bien`);
