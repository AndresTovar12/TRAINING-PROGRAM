/* El permiso de «Continuar con Apple» (encargo App Store, punto 2): se consigue, se comprueba de quién es, y al eliminar la cuenta se revoca con el MISMO identificador.
   Apple y la base son de mentiras. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLAVES, avisaSiFalta, consiguePermiso, leePermisos, quienEsParaApple, revocaPermisos } from '../supabase/functions/apple-permiso/permiso.js';

const jwt = (c) => `x.${Buffer.from(JSON.stringify(c)).toString('base64url')}.y`;
const env = (k) => ({ APPLE_SECRETO_APP: 'clave-app', APPLE_SECRETO_COMPLETA: 'clave-completa', APPLE_SECRETO_WEB: 'clave-web' })[k];
const pedidos = [];
let contesta = () => new Response('{}', { status: 200 });
const llama = async (url, op) => { const datos = Object.fromEntries(new URLSearchParams(op.body)); pedidos.push({ url, datos }); return contesta(url, datos); };
const APP = 'com.traininglabapp.app'; const COMPLETA = 'com.traininglabapp.pruebas'; const WEB = 'com.traininglabapp.web';

// iPhone: el código se cambia por el permiso, con la clave de ESE identificador.
contesta = () => new Response(JSON.stringify({ refresh_token: 'permiso-1', id_token: jwt({ sub: 'yo', aud: COMPLETA }) }));
assert.equal(await consiguePermiso({ cliente: COMPLETA, codigo: 'c1', sub: 'yo', env, llama }), 'permiso-1');
assert.deepEqual(pedidos.at(-1), { url: 'https://appleid.apple.com/auth/token', datos: { client_id: COMPLETA, client_secret: 'clave-completa', grant_type: 'authorization_code', code: 'c1' } });
// Web: el permiso que entregó Supabase se comprueba y es el que se guarda.
contesta = () => new Response(JSON.stringify({ id_token: jwt({ sub: 'yo', aud: WEB }) }));
assert.equal(await consiguePermiso({ cliente: WEB, permiso: 'permiso-web', sub: 'yo', env, llama }), 'permiso-web');
assert.equal(pedidos.at(-1).datos.grant_type, 'refresh_token');
// De otra persona, o de otro identificador: no se guarda.
await assert.rejects(consiguePermiso({ cliente: WEB, permiso: 'x', sub: 'otra persona', env, llama }), /no es de esta cuenta/);
await assert.rejects(consiguePermiso({ cliente: APP, codigo: 'x', sub: 'yo', env, llama }), /no es de esta cuenta/);
await assert.rejects(consiguePermiso({ cliente: APP, codigo: 'x', sub: 'yo', env: () => '', llama }), /falta la clave/);

// Revocar: uno por identificador, cada uno con su clave.
contesta = () => new Response('', { status: 200 });
pedidos.length = 0;
assert.equal(await revocaPermisos([{ cliente: APP, permiso: 'p-app' }, { cliente: WEB, permiso: 'p-web' }], { env, llama }), 2);
assert.deepEqual(pedidos.map((x) => [x.url, x.datos.client_id, x.datos.client_secret, x.datos.token, x.datos.token_type_hint]), [
  ['https://appleid.apple.com/auth/revoke', APP, 'clave-app', 'p-app', 'refresh_token'], ['https://appleid.apple.com/auth/revoke', WEB, 'clave-web', 'p-web', 'refresh_token']]);
// Si uno falla no lanza, sigue con el otro, y lo que escribe no lleva ni el permiso ni la clave.
const avisos = []; const avisa = (...t) => avisos.push(t.join(' '));
contesta = (_u, d) => (d.client_id === APP ? new Response('{"error":"invalid_client"}', { status: 400 }) : new Response('', { status: 200 }));
assert.equal(await revocaPermisos([{ cliente: APP, permiso: 'p-app' }, { cliente: WEB, permiso: 'p-web' }], { env, llama, avisa }), 1);
assert.equal(avisos.length, 1); assert.match(avisos[0], /invalid_client/); assert.doesNotMatch(avisos[0], /p-app|clave-app/);
assert.equal(await revocaPermisos([{ cliente: APP, permiso: 'p' }], { env, avisa, llama: async () => { throw new Error('sin red'); } }), 0);
// Leer los permisos nunca detiene la eliminación.
assert.deepEqual(await leePermisos({ from: () => { throw new Error('x'); } }, 'yo', avisa), []);

assert.equal(quienEsParaApple({ identities: [{ provider: 'google', id: 'g' }, { provider: 'apple', identity_data: { sub: 'a1' } }] }), 'a1');
assert.equal(quienEsParaApple({ identities: [{ provider: 'email' }] }), null);
avisos.length = 0;
avisaSiFalta({ identities: [{ provider: 'apple', id: 'a1' }] }, [], avisa); assert.equal(avisos.length, 1);
avisaSiFalta({ identities: [{ provider: 'google', id: 'g' }] }, [], avisa); assert.equal(avisos.length, 1);

// Los nombres de las claves son los mismos donde se fabrican; y las dos formas de eliminar una cuenta leen el permiso ANTES y lo revocan DESPUÉS.
const lee = (r) => readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');
const py = lee('scripts/apple-claves-de-revocar.py');
for (const [c, n] of Object.entries(CLAVES)) assert.ok(py.includes(`'${c}': '${n}'`), `${n} se fabrica`);
for (const f of ['mi-cuenta', 'admin-delete-user']) {
  const t = lee(`supabase/functions/${f}/index.ts`);
  const [a, b, c] = ['leePermisos(', 'auth.admin.deleteUser(', 'revocaPermisos('].map((x) => t.indexOf(x));
  assert.ok(a > 0 && a < b && b < c, `${f}: leer, eliminar, revocar`);
  assert.equal(t.split('auth.admin.deleteUser(').length, 2, `${f}: un solo lugar que elimina`);
}
console.log('✓ permiso de Apple: todo bien');
