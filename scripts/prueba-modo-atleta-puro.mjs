/* MODO ATLETA, sin pantalla (27 dic 2026, docs/modo-atleta.md): de quién es el plan que un profesional se asigna, quién cuenta como atleta y en qué modo abre un aviso.
   `node scripts/prueba-modo-atleta-puro.mjs`. La base: `prueba-modo-atleta-base.mjs`; en pantalla: `prueba-modo-atleta.mjs`. */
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
`));// El cliente de la base se abre al importar `api.js`: aquí no se llama a nada.
register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(esp, ctx, next) {
    if (esp.endsWith('lib/supabase') || esp.endsWith('lib/supabase.js')) return { url: 'data:text/javascript,export const supabase = {};', shortCircuit: true };
    return next(esp, ctx);
  }
`));
globalThis.__SIN_COBROS__ = false;
const { clavePrograma, planUtil, rutinaConWorkout } = await import('../src/lib/asignar.js');
const { esAtletaDe } = await import('../src/lib/api.js');
const { guardaModo, leeModo, modoDelAviso } = await import('../src/lib/modo.js');

// El plan propio es el principal (sin `profesional_id`): si se guardara como de equipo, su app lo escondería.
const clave = (o) => clavePrograma({ yo: 'yo', esMaster: false, salud: false, programas: [], ...o });
assert.equal(clave({ atleta: { id: 'yo', coach_id: null } }), null, 'él mismo');
assert.equal(clave({ atleta: { id: 'yo', coach_id: 'el-dueno' } }), null, 'él mismo, aunque otra persona lo haya dado de alta');
assert.equal(clave({ atleta: { id: 'yo', coach_id: null }, salud: true, programas: [{ profesional_id: null, created_by: 'otro' }] }), null, 'un fisio, igual');
assert.equal(clave({ atleta: { id: 'ana', coach_id: 'yo' } }), null, 'su atleta: el del coach, como siempre');
assert.equal(clave({ atleta: { id: 'ana', coach_id: 'otro' } }), 'yo', 'de equipo: el suyo, como siempre');
assert.equal(clave({ atleta: { id: 'ana', coach_id: 'yo' }, salud: true, programas: [{ profesional_id: null, created_by: 'otro' }] }), 'yo', 'fisio frente al plan de otro, como siempre');
assert.equal(planUtil(null), false);
assert.equal(typeof rutinaConWorkout, 'function');

// Quién cuenta como atleta de un coach.
assert.equal(esAtletaDe({ id: 'ana', role: 'user' }, 'yo'), true);
assert.equal(esAtletaDe({ id: 'yo', role: 'admin', esYo: true, sigueA: [] }, 'yo'), false, 'él mismo nunca cuenta');
assert.equal(esAtletaDe({ id: 'beto', role: 'admin' }, 'yo'), false, 'otro coach, no');
assert.equal(esAtletaDe({ id: 'beto', role: 'admin', sigueA: ['yo'] }, 'yo'), true, 'otro coach que sigue un plan suyo, sí');
assert.equal(esAtletaDe({ id: 'beto', role: 'admin', sigueA: ['otro'] }, 'yo'), false);

// En qué modo abre un aviso, y el modo que recuerda cada aparato, por cuenta.
assert.equal(modoDelAviso({ tipo: 'plan-nuevo' }), 'atleta');
assert.equal(modoDelAviso({ tipo: 'almacenamiento' }), 'coach');
assert.equal(modoDelAviso(null), null);
const guardado = new Map();
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => { guardado.set(k, v); } };
assert.equal(leeModo('yo'), 'coach', 'de fábrica, coach');
guardaModo('yo', 'atleta');
assert.equal(leeModo('yo'), 'atleta');
assert.equal(leeModo('otra-cuenta'), 'coach', 'cada cuenta el suyo');

console.log('prueba-modo-atleta-puro: todo bien');
process.exit(0);
