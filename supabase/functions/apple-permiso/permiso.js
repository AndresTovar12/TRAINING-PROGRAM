/* EL PERMISO DE «CONTINUAR CON APPLE» (26 dic 2026, encargo App Store, punto 2).

   Apple pide que, al eliminar una cuenta que entró con Apple, la app le avise y quede fuera de Ajustes → «Iniciar sesión con Apple»
   (https://developer.apple.com/support/offering-account-deletion-in-your-app/). Para avisarle hace falta un permiso suyo (`refresh_token`), que solo se consigue al entrar:
     · En el iPhone, Apple le da a la app un código de un solo uso que vale 5 minutos; el servidor lo cambia por el permiso.
     · En la web, Supabase hace ese cambio y le entrega el permiso a la página, que lo manda aquí; se comprueba con Apple antes de guardarlo.
   Se guarda en `apple_permisos` (solo la lee el servidor) JUNTO con el identificador con que se obtuvo: Apple solo deja revocar con el mismo.

   LAS CLAVES. Cada identificador tiene su clave firmada (un JWT que dura 6 meses). Las fabrica y las renueva sola `.github/workflows/apple-renovar.yml` y las deja como
   secretos de las funciones; la llave privada (.p8) nunca llega al servidor ni al repositorio.

   Puro: recibe `fetch` y `env`. Lo prueba `scripts/prueba-apple-permiso.mjs`. Nada de aquí escribe un permiso, un código ni una clave en los registros. */

/** Identificador → nombre del secreto con su clave. */
export const CLAVES = {
  'com.traininglabapp.app': 'APPLE_SECRETO_APP',
  'com.traininglabapp.pruebas': 'APPLE_SECRETO_COMPLETA',
  'com.traininglabapp.web': 'APPLE_SECRETO_WEB',
};
export const CLIENTE_WEB = 'com.traininglabapp.web';

const TOPE_MS = 10_000;

function sinFirma(jwt) {
  try { return JSON.parse(atob(String(jwt).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; }
}

async function pide(ruta, cliente, datos, { env, llama }) {
  const secreto = String(env(CLAVES[cliente] ?? '') ?? '').trim();
  if (!secreto) throw new Error('falta la clave de Apple');
  const r = await llama(`https://appleid.apple.com/auth/${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cliente, client_secret: secreto, ...datos }).toString(),
    signal: AbortSignal.timeout(TOPE_MS),
  });
  if (r.ok) return ruta === 'token' ? r.json() : null;
  const que = await r.json().then((j) => j?.error).catch(() => null);
  throw new Error(`Apple contestó ${r.status}${/^[a-z_]{1,40}$/.test(que ?? '') ? ` ${que}` : ''}`);
}

/**
 * El permiso de esta persona, ya comprobado con Apple. `codigo`: el de un solo uso (iPhone). `permiso`: el que entregó Supabase (web).
 * `sub`: quién es para Apple la cuenta que lo manda. Si el permiso es de otra persona, no se guarda.
 */
export async function consiguePermiso({ cliente, codigo, permiso, sub, env, llama = fetch }) {
  const r = await pide('token', cliente, codigo ? { grant_type: 'authorization_code', code: codigo } : { grant_type: 'refresh_token', refresh_token: permiso }, { env, llama });
  const quien = sinFirma(r?.id_token); // viene directo de Apple por una conexión segura: no hace falta revisar la firma
  if (!sub || quien?.sub !== sub || quien?.aud !== cliente) throw new Error('el permiso no es de esta cuenta');
  const bueno = codigo ? r.refresh_token : permiso;
  if (!bueno) throw new Error('Apple no entregó el permiso');
  return bueno;
}

/** Los permisos guardados de una cuenta. Se leen ANTES de eliminarla (se van con ella). Si no se pueden leer, la eliminación sigue. */
export async function leePermisos(bd, usuario, avisa = console.error) {
  try {
    const { data, error } = await bd.from('apple_permisos').select('cliente, permiso').eq('user_id', usuario);
    if (error) { avisa('apple: no se pudieron leer los permisos:', error.message); return []; }
    return data ?? [];
  } catch (e) { avisa('apple: no se pudieron leer los permisos:', e?.message ?? e); return []; }
}

/** Le avisa a Apple. Nunca lanza: si falla, la cuenta ya se eliminó y el fallo queda en los registros del servidor. Devuelve cuántos se revocaron. */
export async function revocaPermisos(permisos, { env, llama = fetch, avisa = console.error } = {}) {
  let bien = 0;
  for (const p of permisos) {
    try {
      await pide('revoke', p.cliente, { token: p.permiso, token_type_hint: 'refresh_token' }, { env, llama });
      bien += 1;
    } catch (e) { avisa(`apple: no se pudo revocar el permiso (${p.cliente}):`, e?.message ?? e); }
  }
  return bien;
}

/** ¿Esta cuenta entró con Apple? Con sus identidades de Supabase. Devuelve quién es para Apple, o null. */
export function quienEsParaApple(usuario) {
  const i = (usuario?.identities ?? []).find((x) => x.provider === 'apple');
  return i ? String(i.identity_data?.sub ?? i.id ?? '') || null : null;
}

/** Al eliminar: si entró con Apple y no había permiso guardado (entró antes de este cambio), queda dicho en los registros. */
export function avisaSiFalta(usuario, permisos, avisa = console.warn) {
  if (quienEsParaApple(usuario) && !permisos.length) avisa('apple: la cuenta entró con Apple pero no tenía permiso guardado; no se pudo revocar');
}
