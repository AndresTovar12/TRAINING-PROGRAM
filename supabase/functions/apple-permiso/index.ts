import { createClient } from 'jsr:@supabase/supabase-js@2'
import { CLAVES, CLIENTE_WEB, consiguePermiso, quienEsParaApple } from './permiso.js'

/**
 * Guarda el permiso de «Continuar con Apple» de quien acaba de entrar, para poder revocarlo cuando su cuenta se elimine (ver `permiso.js`).
 *
 *   { cliente: 'com.traininglabapp.app' | 'com.traininglabapp.pruebas', codigo }  → la app del iPhone: el código de un solo uso que dio Apple.
 *   { cliente: 'com.traininglabapp.web', permiso }                                → la web: el que entregó Supabase al volver de Apple.
 *
 * Solo para la propia cuenta, solo si entró con Apple y nunca con el permiso de una IA. No devuelve nada de Apple: la app no lo necesita.
 * La app llama en segundo plano: si esto falla, la persona entra igual y se vuelve a intentar la próxima vez que entre con Apple.
 */
const DEFAULT_ORIGINS = ['http://localhost:5173', 'capacitor://localhost' /* app de iPhone (Capacitor) */, 'http://localhost:4173', 'http://127.0.0.1:5173', 'https://app.traininglabapp.com']

// Lista cerrada de sitios propios (lote 1 de seguridad, oct 2026): YA NO vale cualquier *.vercel.app.
// Se suman, si existen, los secretos SITIO_URL, ALLOWED_ORIGINS y ORIGENES_EXTRA (separados por coma).
const ORIGENES_PROPIOS = new Set<string>([
  'http://localhost:5173', 'capacitor://localhost' /* app de iPhone (Capacitor) */, 'http://localhost:4173', 'http://127.0.0.1:5173',
  'https://app.traininglabapp.com',
  'https://training-program-kappa.vercel.app', // despliegue anterior en Vercel (mismo dueño); quitar cuando se apague
  ...[Deno.env.get('SITIO_URL'), ...(Deno.env.get('ALLOWED_ORIGINS') ?? '').split(','), ...(Deno.env.get('ORIGENES_EXTRA') ?? '').split(',')]
    .map((o) => (o ?? '').trim().replace(/\/+$/, ''))
    .filter(Boolean),
])

function corsHeaders(origin: string | null): Record<string, string> {
  let allow = DEFAULT_ORIGINS[0]
  if (origin) {
    try {
      if (ORIGENES_PROPIOS.has(origin)) allow = origin
    } catch { /* origen malformado */ }
  }
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders(origin) } })
}

/** El permiso que se le da a una IA (conector) trae `client_id`; la sesión de la app, no. El token ya lo comprobó Supabase Auth. */
function esPermisoDeIA(token: string): boolean {
  try { return !!JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).client_id } catch { return false }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, origin)

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return json({ error: 'Falta tu sesión. Vuelve a entrar.' }, 401, origin)
  const bd = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data: sesion, error: errSesion } = await bd.auth.getUser(token)
  const usuario = sesion?.user
  if (errSesion || !usuario) return json({ error: 'Tu sesión expiró. Vuelve a entrar.' }, 401, origin)
  if (esPermisoDeIA(token)) return json({ error: 'Esto solo se puede hacer desde la app de Training Lab.' }, 403, origin)
  const sub = quienEsParaApple(usuario)
  if (!sub) return json({ error: 'Esta cuenta no entró con Apple.' }, 400, origin)

  let p: { cliente?: string; codigo?: string; permiso?: string }
  try { p = await req.json() } catch { return json({ error: 'JSON inválido' }, 400, origin) }
  const cliente = String(p.cliente ?? '')
  const codigo = String(p.codigo ?? '').trim()
  const permiso = String(p.permiso ?? '').trim()
  const deLaWeb = cliente === CLIENTE_WEB
  if (!Object.hasOwn(CLAVES, cliente) || (deLaWeb ? !permiso : !codigo) || codigo.length > 2000 || permiso.length > 2000) return json({ error: 'Faltan datos.' }, 400, origin)

  // 20 por hora y por cuenta: se usa una vez cada que se entra con Apple. Si el libro falla no se bloquea a nadie.
  const { data: freno, error: errFreno } = await bd.rpc('aparta_usos', { p_usos: [{ ambito: 'apple_permiso', clave: usuario.id, limite: 20, segundos: 3600 }] })
  if (errFreno) console.error('frenos_de_uso:', errFreno.message)
  else if (freno?.ok === false) return json({ error: 'Demasiados intentos. Espera un momento.' }, 429, origin)

  try {
    const bueno = await consiguePermiso({ cliente, codigo: deLaWeb ? '' : codigo, permiso: deLaWeb ? permiso : '', sub, env: (k: string) => Deno.env.get(k) })
    const { error } = await bd.from('apple_permisos').upsert({ user_id: usuario.id, cliente, permiso: bueno, actualizado_en: new Date().toISOString() }, { onConflict: 'user_id,cliente' })
    if (error) throw new Error(`guardar: ${error.message}`)
    return json({ ok: true }, 200, origin)
  } catch (e) {
    console.error(`apple: no se pudo guardar el permiso (${cliente}):`, e instanceof Error ? e.message : e)
    return json({ error: 'No se pudo guardar el permiso de Apple.' }, 502, origin)
  }
})
