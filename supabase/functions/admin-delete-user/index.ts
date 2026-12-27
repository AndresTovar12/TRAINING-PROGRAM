/**
 * Borra una cuenta DEFINITIVAMENTE. Sin vuelta atras.
 *
 * POR QUE ES UNA FUNCION DE SERVIDOR Y NO UNA LLAMADA NORMAL:
 * borrar el perfil no basta. Hay que borrar tambien el usuario de acceso
 * (`auth.users`), y eso solo se puede con la llave de servicio, que jamas puede
 * viajar al navegador. Por eso vive aqui.
 *
 * QUE SE LLEVA POR DELANTE, verificado contra las llaves foraneas reales:
 *   auth.users  --CASCADE-->  profiles
 *   profiles    --CASCADE-->  plans, user_app_state, user_routines
 *   profiles    --SET NULL->  exercises.created_by, plans.created_by,
 *                             routine_templates.created_by, profiles.coach_id
 *
 * O sea: una sola llamada limpia a la persona, su plan, sus sesiones marcadas,
 * sus pesos y su bienestar; y NO destruye los ejercicios que haya creado ni
 * deja huerfanos a sus atletas si resulta ser un coach.
 *
 * SEGURIDAD, tres candados:
 *   1. Solo el master (is_owner) puede llamar.
 *   2. El master no puede borrarse a si mismo (se quedaria sin administrador).
 *   3. No se puede borrar a otro master.
 *
 * BORRAR UN COACH, ademas, decide a donde va lo suyo antes de borrarlo: sus
 * atletas pasan al coach que se diga (o se quedan sin coach) y sus ejercicios
 * pasan al master o se borran con el. Ver el bloque de mas abajo.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { avisaSiFalta, leePermisos, revocaPermisos } from '../apple-permiso/permiso.js'

const DEFAULT_ORIGINS = [
  'http://localhost:5173', 'capacitor://localhost' /* app de iPhone (Capacitor) */,
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'https://app.traininglabapp.com',  // dominio propio (15 oct 2026)
]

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
      if (ORIGENES_PROPIOS.has(origin)) {
        allow = origin
      }
    } catch { /* origin malformado */ }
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
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
  })
}

/** El permiso que se le da a una IA (conector) trae `client_id`; la sesión de la app, no. El token ya lo comprobó Supabase Auth. */
function esPermisoDeIA(token: string): boolean {
  try { return !!JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).client_id } catch { return false }
}

/** Desde dónde llega: el permiso de una IA trae `client_id`; la app del iPhone, su propio origen. */
function desdeDonde(token: string, origin: string | null): 'conector' | 'app' | 'web' {
  if (esPermisoDeIA(token)) return 'conector'
  return origin?.startsWith('capacitor://') ? 'app' : 'web'
}
/** Lo deja en el registro de actividad. Si no se puede, la acción sigue y el fallo queda en los registros del servidor. */
// deno-lint-ignore no-explicit-any
async function anotaActividad(bd: any, datos: Record<string, unknown>) {
  try {
    const { error } = await bd.rpc('anota_actividad', datos)
    if (error) console.error('registro_de_actividad:', error.message)
  } catch (e) { console.error('registro_de_actividad:', e instanceof Error ? e.message : e) }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, origin)

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return json({ error: 'Falta tu sesión. Vuelve a entrar.' }, 401, origin)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )

  const { data: usuario, error: errAuth } = await admin.auth.getUser(token)
  if (errAuth || !usuario?.user) {
    // Texto DISTINTO al del navegador a propósito. Los dos decían lo mismo, y
    // cuando falló (18 sep 2026) no se podía saber de qué lado venía sin
    // reproducirlo a mano.
    return json({ error: 'El servidor no reconoció tu sesión. Vuelve a entrar e inténtalo otra vez.' }, 401, origin)
  }
  const quienPide = usuario.user.id

  // Candado 1: solo el master.
  const { data: yo } = await admin
    .from('profiles').select('is_owner').eq('id', quienPide).maybeSingle()
  if (!yo?.is_owner) {
    return json({ error: 'Solo el administrador puede eliminar cuentas.' }, 403, origin)
  }

  let p: { id?: string; atletasA?: string | null; ejerciciosA?: 'master' | 'borrar' }
  try { p = await req.json() } catch { return json({ error: 'JSON inválido' }, 400, origin) }
  const objetivo = (p.id ?? '').trim()
  if (!objetivo) return json({ error: 'Falta decir a quién eliminar.' }, 400, origin)

  // Candado 2: no borrarse a uno mismo.
  if (objetivo === quienPide) {
    return json({ error: 'No puedes eliminar tu propia cuenta desde aquí.' }, 400, origin)
  }

  // Candado 3: no borrar a otro master.
  const { data: victima } = await admin
    .from('profiles').select('is_owner, full_name, username').eq('id', objetivo).maybeSingle()
  if (!victima) return json({ error: 'Esa cuenta ya no existe.' }, 404, origin)
  if (victima.is_owner) {
    return json({ error: 'No se puede eliminar una cuenta de administrador.' }, 403, origin)
  }

  /* UN COACH QUE YA VENDIÓ NO SE BORRA DESDE AQUÍ (26 oct 2026). Desde que las compras sobreviven a su coach (migración 04), borrarlo dejaría suscripciones cobrando sin cerrarlas y sin
     guardar su nombre. Quien cierra los cobros y guarda ese nombre es `mi-cuenta` (la persona borra su propia cuenta); el dueño puede desactivarla (`activar_o_desactivar_cuenta`). */
  const { count: ventas } = await admin.from('compras').select('id', { count: 'exact', head: true }).eq('coach_id', objetivo)
  if (ventas) {
    return json({ error: `Esa cuenta ya vendió (${ventas} compra${ventas === 1 ? '' : 's'}). Desde aquí no se borra: desactívala, o que ella misma elimine su cuenta desde Mi perfil (ahí se cierran los cobros de sus compradores).` }, 409, origin)
  }
  // Lo mismo si es COMPRADOR con una suscripción viva: borrarla desde aquí la dejaría cobrando. `mi-cuenta` la cancela cuando la persona elimina su propia cuenta.
  const { count: suscritas } = await admin.from('compras').select('id', { count: 'exact', head: true })
    .eq('atleta_id', objetivo).in('estado', ['activa', 'gracia', 'vencida', 'por_armar']).not('stripe_subscription_id', 'is', null)
  if (suscritas) {
    return json({ error: 'Esa cuenta tiene una membresía con cobro automático. Desde aquí no se borra: que ella misma elimine su cuenta desde Mi perfil (ahí se cancela el cobro).' }, 409, origin)
  }

  /* ANTES DE BORRAR: COLOCAR LO QUE DEJA ATRÁS.
   *
   * Esto vale sobre todo al borrar un COACH, y es la razón por la que borrar
   * coaches no existía hasta ahora. Las llaves foráneas dicen:
   *
   *   sus atletas (profiles.coach_id)      SET NULL  → se quedan sin coach
   *   sus ejercicios (exercises.created_by) SET NULL  → se quedan SIN DUEÑO
   *   sus medios (exercise_media)           SET NULL  → igual
   *   sus categorías, tipos y versiones     CASCADE   → se borran con él
   *
   * El problema está en "sin dueño": la app lee un ejercicio sin `created_by`
   * como uno DE LA APP, o sea base para todos. Borrar un coach publicaría en
   * silencio su repertorio privado a todos los demás coaches. Por eso el que
   * borra tiene que decir a dónde va cada cosa, y por eso se hace aquí y no en
   * el navegador: son varias escrituras y a medias dejan un desastre.
   */
  const { count: cuantosAtletas } = await admin
    .from('profiles').select('id', { count: 'exact', head: true }).eq('coach_id', objetivo)

  if (cuantosAtletas) {
    const destino = (p.atletasA ?? '').trim() || null
    if (destino) {
      // El destino tiene que ser alguien que pueda entrenar: si no, los
      // atletas acabarían colgando de otro atleta.
      const { data: d } = await admin
        .from('profiles').select('id, role, is_owner').eq('id', destino).maybeSingle()
      if (!d || (d.role !== 'admin' && !d.is_owner)) {
        return json({ error: 'A quien quieres pasarle los atletas no es un coach.' }, 400, origin)
      }
    }
    const { error: eAtletas } = await admin
      .from('profiles').update({ coach_id: destino }).eq('coach_id', objetivo)
    if (eAtletas) {
      return json({ error: `No se pudieron mover sus atletas: ${eAtletas.message}` }, 500, origin)
    }
  }

  /* Por defecto los ejercicios pasan a quien borra (el master), NO se quedan
     sin dueño: entre las dos, quedarse sin dueño es la que nadie eligió. */
  if (p.ejerciciosA === 'borrar') {
    // Los medios de esos ejercicios caen solos (exercise_id es CASCADE); los
    // que subió a ejercicios de otros hay que quitarlos aparte.
    await admin.from('exercises').delete().eq('created_by', objetivo)
    await admin.from('exercise_media').delete().eq('created_by', objetivo)
  } else {
    await admin.from('exercises').update({ created_by: quienPide }).eq('created_by', objetivo)
    await admin.from('exercise_media').update({ created_by: quienPide }).eq('created_by', objetivo)
  }

  /* Sus planes en venta se borran con él (8 dic 2026). Aquí no tiene compras (el candado de
     arriba lo garantiza), así que nadie pierde nada. Sin esto la llave los dejaba SIN DUEÑO y
     publicados: seguirían a la venta sin coach. */
  const { error: eVitrina } = await admin.from('vitrina_planes').delete().eq('coach_id', objetivo)
  if (eVitrina) {
    return json({ error: `No se pudieron borrar sus planes en venta: ${eVitrina.message}` }, 500, origin)
  }

  // Un solo borrado: auth.users arrastra el resto por CASCADE.
  // Si entró con Apple, su permiso se lee antes (se va con la cuenta) y se revoca después de eliminarla (26 dic 2026; ver `../apple-permiso/permiso.js`).
  const [permisosDeApple, { data: suCuenta }] = await Promise.all([leePermisos(admin, objetivo), admin.auth.admin.getUserById(objetivo)])
  const { error } = await admin.auth.admin.deleteUser(objetivo)
  if (error) {
    console.error('admin-delete-user falló:', error.message)
    return json({ error: `No se pudo eliminar: ${error.message}` }, 500, origin)
  }
  avisaSiFalta(suCuenta?.user, permisosDeApple)
  await revocaPermisos(permisosDeApple, { env: (k: string) => Deno.env.get(k) })

  await anotaActividad(admin, {
    p_quien: quienPide, p_accion: 'eliminar_cuenta', p_a_quien: objetivo, p_a_quien_nombre: victima.full_name || victima.username, p_desde: desdeDonde(token, origin),
  })

  return json({
    ok: true,
    eliminado: victima.full_name || victima.username || objetivo,
    atletasMovidos: cuantosAtletas ?? 0,
  }, 200, origin)
})
