/* Las semanas de los programas aparte (el del fisio, uno comprado) empiezan a contarse solas: `node scripts/prueba-arranque-de-programas.mjs`.
   12 dic 2026: solo contaban si el atleta ABRÍA el programa aparte; haciéndolo desde «Entrenar», le salía siempre la semana 1. */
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

const { cursorDePrograma, programasPorArrancar } = await import('../src/lib/programas.js');
const { isoWeekKey } = await import('../src/lib/training-utils.js');
let pasos = 0;
const paso = (t) => { pasos += 1; console.log(`  ✓ ${t}`); };

const dias = [{ day: 'Mar', name: 'Rodilla', cat: 'gym', exercises: [{ name: 'Puente', sets: '3', reps: '10' }] }];
const fase = (id, n) => ({ id, name: id, weekData: Array.from({ length: n }, (_, i) => ({ num: i + 1, days: dias })) });
const fisio = { id: 'p2', clave: 'fis', esPrincipal: false, kind: 'periodized', phases: [fase('r', 3), fase('s', 2)], hasPlan: true, conSesiones: true, altaEn: null };
const coach = { ...fisio, id: 'p1', clave: null, esPrincipal: true };
const CLAVE = 'wr:cursor@fis';

/* El reloj de la prueba: `cursorDePrograma` usa el día de hoy de verdad. */
const FechaReal = Date; let ahora = 0;
globalThis.Date = class extends FechaReal { constructor(...a) { if (a.length) super(...a); else super(ahora); } static now() { return ahora; } };
const en = (d) => { ahora = new FechaReal(2026, 11, 15 + d, 12).getTime(); return new Date(); };
/** Abrir la app ese día: guarda lo que falte y dice qué semana del fisio se ve. */
const abre = (store, d, programa = fisio) => {
  const hoy = en(d);
  const antes = cursorDePrograma(programa, store, hoy);
  programasPorArrancar([coach, programa], store, hoy).forEach((f) => { store[f.clave] = f.cursor; });
  const c = cursorDePrograma(programa, store, hoy);
  assert.deepEqual([antes.phaseId, antes.weekNum], [c.phaseId, c.weekNum], 'lo que se ve no brinca al guardarse');
  return `${c.phaseId}${c.weekNum}`;
};
const hecha = (d) => ({ completed: true, completedAt: new FechaReal(2026, 11, 15 + d, 9).toISOString() });

let store = {};
assert.deepEqual([0, 1, 7, 14, 21, 28, 35].map((d) => abre(store, d)), ['r1', 'r1', 'r2', 'r3', 's1', 's2', 's2']);
assert.equal(store[CLAVE].fijadoEn, isoWeekKey(new FechaReal(2026, 11, 15)));
assert.equal(store[CLAVE].motivo, 'nuevo', 'la base no deja que un «nuevo» pise un marcador con fase');
assert.equal(store['wr:cursor'], undefined, 'el del coach no se toca');
paso('sin abrirlo aparte, cada semana sale la suya (y pasa de fase)');

en(0); store = { [CLAVE]: { phaseId: 'r', weekNum: 2, dayIdx: 0, fijadoEn: isoWeekKey(new Date()) } };
assert.deepEqual(programasPorArrancar([fisio], store), []);
store = { [CLAVE]: { phaseId: 'r', weekNum: 2, dayIdx: 0, fijadoEn: '2026-W40', pausa: '2026-10-01' } };
assert.deepEqual(programasPorArrancar([fisio], store), []);
paso('un marcador que ya cuenta, o en pausa, no se toca');

// Los que ya se quedaron atorados en la semana 1.
store = { 'wr:sessions@fis': { 'r-w1-d0': hecha(-21) } };
assert.deepEqual([0, 7].map((d) => abre(store, d)), ['r2', 'r3']);
store = { 'wr:sessions@fis': { 'r-w1-d0': hecha(-1) } };
assert.deepEqual([0, 7].map((d) => abre(store, d)), ['r1', 'r2']);
store = { 'wr:sessions@fis': { 'r-w1-d0': { exercises: {} } } };
assert.equal(abre(store, 0), 'r1');
store = { 'wr:sessions@fis': { 's-w2-d0': hecha(-21) } };
assert.equal(abre(store, 0), 's2');
paso('atorado con la semana 1 hecha: sigue en la 2, sin saltarse ninguna; si la hizo esta semana, la 2 le toca el lunes');

store = { [CLAVE]: { phaseId: 'vieja', weekNum: 4, dayIdx: 0, fijadoEn: '2026-W45', planFases: ['vieja'], pos: 3 } };
assert.deepEqual([0, 7].map((d) => abre(store, d)), ['r1', 'r2']);
paso('el fisio le cambia el programa por otro: empieza en la 1 y avanza');

en(0);
for (const [que, p] of [['rutina', { kind: 'weekly' }], ['de alta', { altaEn: '2026-12-01' }], ['sin sesiones', { conSesiones: false }], ['pegado', { sobre: true, sigueA: coach }], ['demo', { esDemo: true }],
  ['comprado', { cursorBase: { phaseId: 'r', weekNum: 1, dayIdx: 0, fijadoEn: '2026-W49' } }]]) assert.deepEqual(programasPorArrancar([{ ...fisio, ...p }], {}), [], que);
paso('no arranca una rutina, uno de alta, uno sin sesiones, lo pegado ni una demo; el comprado cuenta desde su compra');

globalThis.Date = FechaReal;
console.log(`\n✓ ${pasos} pruebas del arranque de los programas aparte`);
