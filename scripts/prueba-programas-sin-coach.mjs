/* Un atleta sin coach con varios planes comprados (13 dic 2026): `node scripts/prueba-programas-sin-coach.mjs`.
   «Home» y «Entrenar» traen las sesiones de todos, la hoja «Tu programa» lista los demás, y un plan guardado no sale en ninguna parte. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

// `programas.js` importa con `@/lib/...` (el alias de Vite): aquí se resuelve a `src/` para poder cargarlo en node.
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
const { autoresDe, autorDe, entradasDeHoy, programaBase, programasAparte, resumenDeLaSemana, semanaUnificada } = await import('../src/lib/programas.js');

const dia = (day, name) => ({ day, name, cat: 'gym', exercises: [{ name: 'Puente', sets: '3', reps: '10' }] });
const plan = (id, n, dias) => [{ id, name: id, weekData: Array.from({ length: n }, (_, i) => ({ num: i + 1, days: dias(i + 1) })) }];
const programa = (id, o) => ({ id, clave: id, esPrincipal: false, kind: 'periodized', hasPlan: true, conSesiones: true, altaEn: null, ...o });
const comprado = (id, quien, fase, o) => programa(`compra:${id}`, {
  comprado: true, profesionalId: quien, profesional: { full_name: quien }, cursorBase: { phaseId: fase, weekNum: 1, dayIdx: 0, fijadoEn: '2026-W48' }, ...o,
});
const hoy = new Date(2026, 11, 12, 12); // sábado, semana 50: los dos van en la 3
const fuerza = comprado('a', 'Beto', 'fa', { phases: plan('fa', 8, (n) => [dia('Lun', `Fuerza ${n}`), dia('Sáb', `Fuerza ${n} sábado`)]) });
const carrera = comprado('b', 'Laura', 'fb', { phases: plan('fb', 6, (n) => [dia('Mar', `Carrera ${n}`), dia('Sáb', `Fondo ${n}`)]) });
const vencido = comprado('v', 'Beto', 'fv', { phases: [], hasPlan: false, conSesiones: false, compra: { estado: 'vencida' } });
const coach = programa('p1', { clave: null, esPrincipal: true, profesionalId: 'Ana', phases: plan('fc', 4, (n) => [dia('Mié', `Coach ${n}`)]) });
const fisio = programa('p2', { profesionalId: 'Juan', phases: plan('ff', 4, (n) => [dia('Jue', `Fisio ${n}`)]) });
const pegado = programa('s', { sobre: true, sigueA: coach, phases: coach.phases });
const ids = (l) => l.map((p) => p.id);

// Cuál abre la app.
assert.equal(programaBase([fuerza, carrera]), fuerza);
assert.equal(programaBase([vencido, carrera]), carrera, 'el primero venció: abre el que sí tiene algo');
assert.equal(programaBase([{ ...fisio, altaEn: '2026-12-01' }, carrera]), carrera, 'el fisio ya dio de alta');
assert.equal(programaBase([vencido]), vencido);
assert.equal(programaBase([{ ...coach, conSesiones: false }, carrera]).id, 'p1', 'con coach, siempre el del coach');
assert.equal(programaBase([]), null);

// La hoja «Tu programa»: todos los demás, en orden fijo, haya coach o no.
const todos = [coach, fisio, pegado, fuerza, vencido, carrera];
assert.deepEqual(ids(programasAparte([fuerza, carrera], fuerza.id)), ['compra:b']);
assert.deepEqual(ids(programasAparte([fuerza, carrera], carrera.id)), ['compra:a']);
assert.deepEqual(ids(programasAparte(todos, 'p1')), ['p2', 'compra:a', 'compra:v', 'compra:b']);
assert.deepEqual(ids(programasAparte(todos, 'compra:a')), ['p1', 'p2', 'compra:v', 'compra:b'], 'viendo uno comprado, el del coach también sale');
assert.deepEqual(ids(programasAparte([coach, { ...fisio, conSesiones: false }], 'p1')), [], 'uno vacío que no compró no se enseña');

// Home: lo de hoy de los dos, y el filtro por persona.
const hoyDeTodos = entradasDeHoy([fuerza, carrera], {}, hoy);
assert.deepEqual(hoyDeTodos.map((e) => e.day.name), ['Fuerza 3 sábado', 'Fondo 3']);
assert.deepEqual(autoresDe([fuerza, carrera]).map((a) => a.id), ['Beto', 'Laura']);
assert.deepEqual(hoyDeTodos.filter((e) => autorDe(e.programa) === 'Laura').map((e) => e.day.name), ['Fondo 3']);
const semana = semanaUnificada([fuerza, carrera], {}, { hoy });
assert.deepEqual(resumenDeLaSemana(semana).days.map((d) => d.sesiones), [1, 1, 0, 0, 0, 2, 0]);
assert.deepEqual(resumenDeLaSemana(semana, 'Laura').days.map((d) => d.sesiones), [0, 1, 0, 0, 0, 1, 0]);

// Entrenar: la semana que se mira es la del programa base; el otro sale en la suya de esas mismas fechas.
// (Con los marcadores ya guardados en esta semana, como los deja la app al abrir.)
const marcador = (phaseId) => ({ phaseId, weekNum: 3, dayIdx: 0, fijadoEn: '2026-W50' });
const store = { 'wr:cursor@compra:a': marcador('fa'), 'wr:cursor@compra:b': marcador('fb') };
const nombres = (semanaBase, cuando, conAparte) => semanaUnificada([fuerza, carrera], store, { vista: { faseId: 'fa', semana: semanaBase }, hoy: cuando, conAparte })
  .flatMap((d) => d.fuentes.map((f) => f.day.name));
assert.deepEqual(nombres(3, hoy, true), ['Fuerza 3', 'Carrera 3', 'Fuerza 3 sábado', 'Fondo 3']);
assert.deepEqual(nombres(4, new Date(2026, 11, 19, 12), true), ['Fuerza 4', 'Carrera 4', 'Fuerza 4 sábado', 'Fondo 4']);
assert.deepEqual(nombres(2, new Date(2026, 11, 5, 12), false), ['Fuerza 2', 'Fuerza 2 sábado'], 'una semana de antes, la que se eligió');

// Con coach no cambia nada: la línea es la suya.
assert.deepEqual(semanaUnificada([coach, fisio], { 'wr:cursor': { phaseId: 'fc', weekNum: 2, dayIdx: 0, fijadoEn: '2026-W50' }, 'wr:cursor@p2': { phaseId: 'ff', weekNum: 1, dayIdx: 0, fijadoEn: '2026-W50' } }, { vista: { faseId: 'fc', semana: 3 }, hoy })
  .flatMap((d) => d.fuentes.map((f) => f.day.name)), ['Coach 3']);

/* Guardado. Quién lo esconde es `PlanContext` (todas las pantallas leen `programas`): aquí se cuida que nadie vuelva a leer la lista completa
   fuera del historial, porque ahí un plan guardado saldría otra vez en la semana. */
const lee = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
assert.match(lee('contexts/PlanContext.jsx'), /const programas = useMemo\(\(\) => conGuardados\.filter\(\(p\) => !p\.guardado\)/);
['features/training/TrainingApp.jsx', 'features/reloj/RelojSinTelefono.jsx'].forEach((f) => assert.ok(!lee(f).includes('conGuardados'), `${f} no debe ver lo guardado`));

console.log('prueba-programas-sin-coach: todo bien');
