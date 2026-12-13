/* Las semanas de la tira de «Entrenar»: `node scripts/prueba-tira-de-entrenar.mjs`. */
import assert from 'node:assert/strict';
import { register } from 'node:module';

// `programas.js` importa con `@/lib/...` (el alias de Vite): aquí se resuelve a `src/` para poder cargarlo en node.
register('data:text/javascript,' + encodeURIComponent(`
  import { existsSync } from 'node:fs';
  import { fileURLToPath, pathToFileURL } from 'node:url';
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

const { fechaDePagina, paginaDeFecha, primerDiaConSesion, semanasDeEntrenar, textoDelDia } = await import('../src/lib/tiraDeEntrenar.js');
const { cursorAlDia, diasDeEstaSemana, isoWeekKey, semanasPorDelante } = await import('../src/lib/training-utils.js');
const { semanaUnificada } = await import('../src/lib/programas.js');

const dia = (day, name, cat = 'gym') => ({ day, name, cat, exercises: [{ name: 'Sentadilla', sets: '3', reps: '5' }] });
const fase = (id, n, days) => ({ id, name: id, weekData: Array.from({ length: n }, (_, i) => ({ num: i + 1, days })) });
const plan = [fase('f1', 2, [dia('Lun', 'A'), dia('Mié', 'B')]), fase('f2', 3, [dia('Dom', 'C'), dia('Lun', 'Descanso', 'off'), dia('Mar', 'D')])];
const hoy = new Date(2026, 11, 12, 10); // sábado 12 dic 2026
const cursor = { phaseId: 'f1', weekNum: 2, dayIdx: 0, fijadoEn: isoWeekKey(hoy) };
const numeros = (n) => diasDeEstaSemana(fechaDePagina(n, hoy)).map((d) => d.numero).join(' ');

// Las mismas semanas que Home, y cada página con la semana que Home enseña en esa fecha.
const s = semanasDeEntrenar({ plan, kind: 'periodized', cursor });
assert.equal(s.hasta, semanasPorDelante(plan, cursor));
assert.equal(s.hasta, 3);
for (let n = 0; n <= s.hasta; n += 1) {
  const enHome = cursorAlDia(plan, cursor, fechaDePagina(n, hoy));
  const aqui = s.semanaDe(n);
  assert.deepEqual([aqui.phase.id, aqui.week.num, aqui.mas], [enHome.phaseId, enHome.weekNum, 0], `página ${n}`);
  assert.equal(s.paginaDe(aqui), n, 'ida y vuelta');
  assert.equal(paginaDeFecha(fechaDePagina(n, hoy), hoy), n);
}
// Una semana de antes (de «Ver todo el programa»): una página negativa, con sus fechas.
assert.equal(s.paginaDe({ phase: plan[0], week: plan[0].weekData[0] }), -1);
assert.equal(s.semanaDe(-1).week, plan[0].weekData[0]);
// Los números, también al cambiar de año.
assert.equal(numeros(0), '7 8 9 10 11 12 13');
assert.equal(numeros(3), '28 29 30 31 1 2 3');
assert.equal(numeros(-1), '30 1 2 3 4 5 6');
assert.equal(paginaDeFecha(new Date(2026, 11, 14), new Date(2026, 11, 13, 23)), 1, 'del domingo al lunes es otra semana');

// Una rutina que se repite no se desliza; sin puntero, tampoco.
const rutina = [fase('r', 1, [dia('Lun', 'A')])];
assert.equal(semanasDeEntrenar({ plan: rutina, kind: 'weekly', cursor: null }).hasta, 0);
assert.equal(semanasDeEntrenar({ plan, kind: 'periodized', cursor: null }).hasta, 0);
assert.equal(semanasDeEntrenar({ plan, kind: 'periodized', cursor: null }).paginaDe({ phase: plan[1], week: plan[1].weekData[2] }), 0);
assert.equal(semanasDeEntrenar({ plan: [], kind: 'periodized', cursor: null }).semanaDe(0), null);

// Con equipo: hasta donde llega el que más lejos va, aunque el del coach se acabe o sea una rutina.
const largo = semanasDeEntrenar({ plan, kind: 'periodized', cursor, equipo: 6 });
assert.equal(largo.hasta, 6);
assert.deepEqual([largo.semanaDe(5).week.num, largo.semanaDe(5).mas], [3, 2]);
assert.deepEqual([0, 3, 4, 5, 6].map((n) => largo.paginaDe(largo.semanaDe(n))), [0, 3, 4, 5, 6]);
const conRutina = semanasDeEntrenar({ plan: rutina, kind: 'weekly', cursor: null, equipo: 4 });
assert.deepEqual([0, 1, 4].map((n) => conRutina.paginaDe(conRutina.semanaDe(n))), [0, 1, 4]);

// El primer día con sesión: en orden de lunes a domingo y sin contar el descanso.
assert.equal(primerDiaConSesion(plan[1].weekData[0]), 2);
assert.equal(primerDiaConSesion({ num: 1 }), null);

// Con equipo, cada programa en SU semana de esas fechas; y si el plan del coach está en pausa, lo del fisio sigue saliendo.
const coach = { id: 'c', esPrincipal: true, hasPlan: true, kind: 'periodized', phases: plan, clave: null };
const fisio = { id: 'x', clave: 'fis', hasPlan: true, kind: 'periodized', phases: [1, 2, 3].map((k) => fase(`x${k}`, 1, [dia('Jue', `Fisio ${k}`)])) };
const puntero = (extra) => ({ 'wr:cursor': { ...cursor, ...extra }, 'wr:cursor@fis': { phaseId: 'x1', weekNum: 1, dayIdx: 0, fijadoEn: isoWeekKey(hoy) } });
const nombres = (store, n, conAparte = n >= 0) => {
  const w = s.semanaDe(n);
  return semanaUnificada([coach, fisio], store, { vista: { faseId: w.phase.id, semana: w.week.num }, hoy: fechaDePagina(n, hoy), conAparte }).flatMap((d) => d.fuentes.map((f) => `${d.clave} ${d.numero} ${f.day.name}`));
};
assert.deepEqual(nombres(puntero(), 1), ['Lun 14 Descanso', 'Mar 15 D', 'Jue 17 Fisio 2', 'Dom 20 C']);
assert.deepEqual(nombres(puntero({ pausa: '2026-12-10' }), 2), ['Lun 21 Descanso', 'Mar 22 D', 'Jue 24 Fisio 3', 'Dom 27 C']);
assert.deepEqual(nombres(puntero(), -1), ['Lun 30 A', 'Mié 2 B'], 'una semana de antes no enseña la de hoy del fisio');
// Un programa aparte que nunca se ha abierto (sin puntero guardado) también avanza hacia adelante.
const ahora = new Date();
const suelto = semanaUnificada([{ ...fisio, esPrincipal: false }], {}, { hoy: fechaDePagina(2, ahora) }).flatMap((d) => d.fuentes.map((f) => f.day.name));
assert.deepEqual(suelto, ['Fisio 3']);
// La fecha de arriba del título.
assert.equal(textoDelDia({ fecha: hoy, esHoy: true }), 'Hoy · sábado 12 de diciembre');
assert.equal(textoDelDia({ fecha: new Date(2026, 11, 10) }), 'Jueves 10 de diciembre');
assert.equal(textoDelDia({ fecha: new Date(2026, 11, 14), semana: 4 }), 'Lunes 14 de diciembre · Semana 4');
assert.equal(textoDelDia({ fecha: null, semana: 4 }), 'Semana 4');

console.log('prueba-tira-de-entrenar: todo bien');
