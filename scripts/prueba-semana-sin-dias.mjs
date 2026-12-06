/* UNA SEMANA SIN DÍAS ES VÁLIDA (6 dic 2026, caso de Mariane: fase 1 «Semana inicial», semana 1, `days: []`).
   Al tocar «Entrenar» la app salía con «Esta pantalla no se pudo mostrar»: `WeekDetail` leía `week.days[0].name` sin ver si había días.
   La regla: la app nunca truena por la forma de un plan; una semana vacía enseña un aviso y el botón para ver el programa.

   Aquí se prueba lo puro que usan las pantallas (`diasDeLaSemana`, `diaQueAbre`, `hermanasDelDia`) y la semana de un atleta con equipo
   (`semanaUnificada`, la que pinta `PlanUnificado`). Los casos: semana vacía, semana vacía en medio de una fase, TODAS las semanas de la fase
   vacías, y `days` que ni siquiera existe. */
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

const { diasDeLaSemana, diaQueAbre, cursorAlDia, sessionForToday } = await import('../src/lib/training-utils.js');
const { hermanasDelDia } = await import('../src/lib/sesiones.js');
const { semanaUnificada } = await import('../src/lib/programas.js');

let fallas = 0;
const igual = (t, a, b) => {
  const bien = JSON.stringify(a) === JSON.stringify(b);
  if (!bien) fallas += 1;
  console.log(`${bien ? 'PASA ' : 'FALLA'} ${t}${bien ? '' : `\n   dio ${JSON.stringify(a)}\n   esperaba ${JSON.stringify(b)}`}`);
};
const noTruena = (t, fn) => {
  try { fn(); console.log(`PASA  ${t}`); } catch (e) { fallas += 1; console.log(`FALLA ${t}\n   tronó: ${e.message}`); }
};

const dia = (d, name = 'Fuerza') => ({ day: d, name, cat: 'gym', exercises: [{ name: 'Back Squat', sets: '4', reps: '5' }] });
const vacia = { num: 1, name: 'Semana inicial', days: [] };
const sinDays = { num: 1, name: 'Semana inicial' };
const llena = { num: 2, days: [dia('Lun'), dia('Mié'), dia('Vie')] };

// 1 · La semana vacía: cero días, ningún día que abrir (antes `initialIdx` daba 0 y `week.days[0]` era undefined).
igual('una semana vacía tiene cero días', diasDeLaSemana(vacia), []);
igual('una semana sin `days` tiene cero días', diasDeLaSemana(sinDays), []);
igual('una semana vacía no abre ningún día', diaQueAbre(vacia, null, 'Lun'), null);
igual('…ni aunque la hoja del programa pida el día 0', diaQueAbre(vacia, 0, 'Lun'), null);
igual('una semana sin `days` no abre ningún día', diaQueAbre(sinDays, null, 'Lun'), null);
igual('sin semana tampoco', diaQueAbre(null, null, 'Lun'), null);
igual('las hermanas de un día que no existe: ninguna', hermanasDelDia(vacia, 0), []);

// Lo de siempre no cambia: con días abre el pedido, si no el de hoy, si no el primero.
igual('con días, gana el que pidió la hoja', diaQueAbre(llena, 2, 'Lun'), 2);
igual('con días, abre el de hoy', diaQueAbre(llena, null, 'Mié'), 1);
igual('con días y hoy sin sesión, abre el primero', diaQueAbre(llena, null, 'Dom'), 0);
igual('un día pedido que ya no existe cae al de hoy', diaQueAbre(llena, 7, 'Vie'), 2);

// 2 · Una semana vacía EN MEDIO de una fase: el plan sigue, y esa semana no abre ningún día.
const conHueco = [{ id: 'f1', name: 'Base', weekData: [{ num: 1, days: [dia('Lun')] }, { num: 2, days: [] }, { num: 3, days: [dia('Lun')] }] }];
const semDe = conHueco[0].weekData[1];
igual('la semana 2 (vacía, en medio) no abre ningún día', diaQueAbre(semDe, null, 'Lun'), null);
noTruena('el plan con una semana vacía en medio no truena al buscar el entreno de hoy', () => sessionForToday(conHueco, 'periodized', { phaseId: 'f1', weekNum: 2, dayIdx: 0 }, new Date('2026-12-07')));
igual('…y no hay entreno hoy', sessionForToday(conHueco, 'periodized', { phaseId: 'f1', weekNum: 2, dayIdx: 0 }, new Date('2026-12-07')), null);

// 3 · TODAS las semanas de la fase de hoy vacías.
const faseVacia = [{ id: 'f1', name: 'Semana inicial', weekData: [{ num: 1, days: [] }, { num: 2, days: [] }] }, { id: 'f2', weekData: [{ num: 1, days: [dia('Lun')] }] }];
noTruena('una fase toda vacía no truena al poner el plan al día', () => cursorAlDia(faseVacia, { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: '2026-W49' }, new Date('2026-12-07')));
faseVacia[0].weekData.forEach((w) => igual(`semana ${w.num} de la fase vacía: ningún día que abrir`, diaQueAbre(w, null, 'Lun'), null));

// 4 · Atleta con equipo (`PlanUnificado`): la semana del coach vacía y la del fisio con un día.
const hoy = new Date('2026-12-07T12:00:00'); // lunes
const coach = { id: 'p-coach', esPrincipal: true, hasPlan: true, kind: 'periodized', phases: [{ id: 'f1', name: 'Semana inicial', weekData: [vacia] }], cursor: { phaseId: 'f1', weekNum: 1, dayIdx: 0, fijadoEn: '2026-W50' } };
const fisio = { id: 'p-fisio', hasPlan: true, kind: 'periodized', phases: [{ id: 'g1', weekData: [{ num: 1, days: [dia('Lun', 'Movilidad')] }] }], cursor: { phaseId: 'g1', weekNum: 1, dayIdx: 0, fijadoEn: '2026-W50' } };
let semana = null;
noTruena('la semana unificada con la del coach vacía no truena', () => { semana = semanaUnificada([coach, fisio], {}, { hoy }); });
igual('…salen los 7 días', semana?.length, 7);
igual('…y el lunes trae solo lo del fisio', semana?.find((d) => d.esHoy)?.fuentes.map((f) => f.day.name), ['Movilidad']);
const coachSinDays = { ...coach, phases: [{ id: 'f1', weekData: [sinDays] }] };
noTruena('la semana unificada con `days` que no existe no truena', () => semanaUnificada([coachSinDays, fisio], {}, { hoy }));
noTruena('la semana unificada con TODO vacío no truena', () => semanaUnificada([coach], {}, { hoy }));
igual('…y ningún día trae sesiones', semanaUnificada([coach], {}, { hoy }).every((d) => d.fuentes.length === 0), true);

if (fallas) { console.error(`\n${fallas} prueba(s) fallaron`); process.exit(1); }
console.log('\nprueba-semana-sin-dias: todo bien');
