/* Prueba de `mi-cuenta` (eliminar la cuenta) con una base y un Stripe falsos: `deno run --allow-all --import-map=scripts/prueba-mi-cuenta.importmap.json scripts/prueba-mi-cuenta.ts`.
   Lo que importa (Andrés, 26 oct 2026): a nadie se le niega borrar su cuenta, y un coach que se va NO afecta a sus compradores: sus planes y compras se quedan y el cobro de cada
   uno se cierra al final de SU plan. Si Stripe falla, no se borra nada. */
// deno-lint-ignore-file no-explicit-any
import { strict as assert } from 'node:assert'

Deno.env.set('SUPABASE_URL', 'http://fake.supabase')
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service')
Deno.env.set('SUPABASE_ANON_KEY', 'anon')
Deno.env.set('STRIPE_SECRET_KEY', 'sk_test_falsa')

let manejador: (req: Request) => Promise<Response> = async () => new Response('x')
;(Deno as any).serve = (fn: any) => { manejador = fn; return {} }

const llamadas: Array<{ url: string; metodo: string; cuerpo: string }> = []
let stripeFalla = false
globalThis.fetch = (async (url: any, init: any = {}) => {
  const u = String(url)
  llamadas.push({ url: u, metodo: init.method ?? 'GET', cuerpo: String(init.body ?? '') })
  if (u.includes('/auth/v1/token')) return new Response(JSON.stringify({ access_token: 't' }), { status: 200 })
  if (u.includes('/auth/v1/logout')) return new Response('', { status: 204 })
  if (u.startsWith('https://api.stripe.com')) {
    if (stripeFalla) return new Response(JSON.stringify({ error: { message: 'boom' } }), { status: 500 })
    return new Response(JSON.stringify({ id: 'sub_x', status: 'canceled' }), { status: 200 })
  }
  return new Response('{}', { status: 200 })
}) as any

await import('../supabase/functions/mi-cuenta/index.ts')

const hoy = new Date().toISOString().slice(0, 10)
// Compró hace una semana; su plan de 10 semanas acaba el lunes de esa semana + 70 días. (Con fecha fija la prueba caducó el 21 dic 2026.)
const mas = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
const COMPRO = mas(hoy, -7)
const FIN = mas(COMPRO, 70 - ((new Date(COMPRO).getUTCDay() + 6) % 7))
const semana = (n: number) => ({ num: n, days: [{ day: 'Lun', exercises: [{ name: `E${n}` }] }] })
const plan10 = { kind: 'periodized', phases: [{ id: 'f1', weekData: [1, 2, 3, 4].map(semana) }, { id: 'f2', weekData: [1, 2, 3, 4, 5, 6].map(semana) }] }
const planSemanal = { kind: 'weekly', phases: [{ id: 'w', weekData: [semana(1)] }] }

function nuevoMundo(extra: Record<string, any[]> = {}) {
  ;(globalThis as any).__bd = {
    registro: [] as any[],
    falloAlBorrar: false,
    usuarios: {
      'tok-coach': { id: 'coach1', email: 'coach@x.com', app_metadata: { providers: ['email'] } },
      'tok-atleta': { id: 'atleta1', email: 'atleta@x.com', app_metadata: { providers: ['email'] } },
      'tok-dueno': { id: 'dueno1', email: 'dueno@x.com', app_metadata: { providers: ['email'] } },
    },
    tablas: {
      profiles: [
        { id: 'coach1', role: 'admin', full_name: 'Coach Uno', username: 'coach1', avatar_url: 'http://foto/c.jpg', is_owner: false },
        { id: 'atleta1', role: 'user', full_name: 'Atleta Uno', username: 'atleta1', is_owner: false },
        { id: 'dueno1', role: 'admin', full_name: 'Dueño', username: 'dueno', is_owner: true },
      ],
      vitrina_planes: [
        { id: 'vp1', coach_id: 'coach1', contenido: 'programa' },
        { id: 'vp2', coach_id: 'coach1', contenido: 'programa' }, // sin compras
        { id: 'vp3', coach_id: 'coach1', contenido: 'biblioteca' },
      ],
      vitrina_versiones: [
        { vitrina_plan_id: 'vp1', n: 1, data: plan10 },
        { vitrina_plan_id: 'vp3', n: 1, data: planSemanal },
      ],
      compras: [
        { id: 'c1', vitrina_plan_id: 'vp1', coach_id: 'coach1', atleta_id: 'atleta1', tipo: 'membresia', estado: 'activa', inicio: COMPRO, fase_de_entrada: null, semana_de_entrada: null, version_n: 1, stripe_subscription_id: 'sub_c1' },
        { id: 'c2', vitrina_plan_id: 'vp3', coach_id: 'coach1', atleta_id: 'otro', tipo: 'membresia', estado: 'activa', inicio: COMPRO, version_n: 1, stripe_subscription_id: 'sub_c2' },
        { id: 'c3', vitrina_plan_id: 'vp1', coach_id: 'coach1', atleta_id: 'otro2', tipo: 'pago_unico', estado: 'activa', inicio: COMPRO, version_n: 1, stripe_subscription_id: null },
        { id: 'c4', vitrina_plan_id: 'vp1', coach_id: 'coach1', atleta_id: null, tipo: 'membresia', estado: 'pendiente', stripe_subscription_id: null },
      ],
      plans: [{ id: 'pl1', user_id: 'coach1' }],
      exercises: [{ id: 'e1', created_by: 'coach1' }],
      exercise_media: [],
      routine_templates: [],
      ...extra,
    },
  }
  llamadas.length = 0
}
const bd = () => (globalThis as any).__bd
const pide = async (token: string, cuerpo: any = { accion: 'eliminar', confirmacion: 'ELIMINAR', contrasena: 'x' }) => {
  const r = await manejador(new Request('http://x/mi-cuenta', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }))
  return { estado: r.status, cuerpo: await r.json() }
}
const stripe = () => llamadas.filter((l) => l.url.startsWith('https://api.stripe.com'))
const borro = () => bd().registro.some((x: any) => x[0] === 'deleteUser')
const fila = (tabla: string, id: string) => bd().tablas[tabla].find((f: any) => f.id === id)
const diaDeCancelAt = (cuerpo: string) => new Date(Number(new URLSearchParams(cuerpo).get('cancel_at')) * 1000).toISOString().slice(0, 10)

/* 1) Un coach con compradores PUEDE borrar su cuenta y nadie pierde su plan. */
nuevoMundo()
let r = await pide('tok-coach')
assert.equal(r.estado, 200, `el coach borra su cuenta (${JSON.stringify(r.cuerpo)})`)
assert.ok(borro(), 'la cuenta se borró')
const s1 = stripe().find((l) => l.url.endsWith('/sub_c1'))!
assert.equal(s1.metodo, 'POST', 'se programa el fin del cobro, no se cancela ya')
assert.equal(new URLSearchParams(s1.cuerpo).get('proration_behavior'), 'none', 'sin prorrateos')
assert.equal(diaDeCancelAt(s1.cuerpo), FIN, 'el cobro se cierra al final de la semana 10 de SU plan')
const s2 = stripe().find((l) => l.url.endsWith('/sub_c2'))!
assert.equal(new URLSearchParams(s2.cuerpo).get('cancel_at_period_end'), 'true', 'plan semanal (se repite): se cierra al terminar el periodo pagado')
assert.equal(stripe().filter((l) => l.metodo === 'DELETE').length, 0, 'a los compradores NO se les cancela ya')
assert.ok(fila('vitrina_planes', 'vp1'), 'el plan vendido se queda')
assert.equal(fila('vitrina_planes', 'vp1').estado, 'retirado', 'ya no se vende')
assert.equal(fila('vitrina_planes', 'vp1').coach_nombre, 'Coach Uno', 'se guarda el nombre del coach')
assert.equal(fila('vitrina_planes', 'vp1').coach_foto, 'http://foto/c.jpg')
assert.equal(fila('vitrina_planes', 'vp2'), undefined, 'el plan sin compras se borra')
assert.ok(fila('vitrina_planes', 'vp3'), 'la biblioteca vendida se queda')
assert.deepEqual(fila('vitrina_planes', 'vp3').biblioteca_congelada, [], 'sin clases que guardar queda vacía (lista)')
assert.equal(bd().tablas.compras.length, 4, 'ninguna compra se borra desde la función')
assert.equal(fila('compras', 'c4').estado, 'cancelada', 'el pago a medias ya no tiene a quién pagarle')
assert.equal(fila('compras', 'c1').estado, 'activa', 'el comprador sigue activo')
assert.equal(bd().tablas.plans.length, 0, 'sus planes propios se borran antes que la cuenta')

/* 2) Si Stripe falla, no se borra NADA. */
nuevoMundo(); stripeFalla = true
r = await pide('tok-coach')
stripeFalla = false
assert.equal(r.estado, 502); assert.equal(r.cuerpo.codigo, 'COBROS_NO_CERRADOS')
assert.ok(!borro(), 'la cuenta sigue')
assert.equal(bd().tablas.vitrina_planes.length, 3, 'los planes siguen')
assert.equal(bd().tablas.plans.length, 1, 'sus planes propios siguen')
assert.equal(bd().registro.filter((x: any) => x[0] !== 'update' || x[1] !== 'compras').length, 0, 'no se tocó nada de la base')

/* 3) Un comprador con membresía borra su cuenta: se cancela ya y sin reembolso (nada de «cancélala antes»). */
nuevoMundo()
r = await pide('tok-atleta')
assert.equal(r.estado, 200, `el comprador borra su cuenta (${JSON.stringify(r.cuerpo)})`)
assert.ok(borro())
const d = stripe().filter((l) => l.metodo === 'DELETE')
assert.equal(d.length, 1); assert.ok(d[0].url.endsWith('/sub_c1'))
assert.ok(!stripe().some((l) => l.url.includes('/refunds')), 'sin reembolsos')

/* 3b) Un comprador que YA PAGÓ: el registro de sus pagos se conserva, la compra queda cerrada y anónima (p101); las compras sin pagos no se tocan. */
nuevoMundo({ pagos: [{ id: 'g1', compra_id: 'c1' }] })
bd().tablas.compras.push({ id: 'c5', vitrina_plan_id: 'vp1', coach_id: 'coach1', atleta_id: 'atleta1', tipo: 'pago_unico', estado: 'activa', stripe_subscription_id: null })
r = await pide('tok-atleta')
assert.equal(r.estado, 200); assert.ok(borro())
assert.equal(fila('compras', 'c1').atleta_id, null, 'la compra con pagos queda sin atleta'); assert.equal(fila('compras', 'c1').estado, 'cancelada')
assert.equal(fila('compras', 'c1').correo_comprador, null, 'y sin correo')
assert.equal(fila('compras', 'c5').atleta_id, 'atleta1', 'la compra sin pagos no se toca (se va con la cuenta)')
assert.equal(bd().tablas.pagos.length, 1, 'el registro del pago se conserva')

/* 4) El dueño no borra su cuenta desde aquí; sin contraseña no se borra. */
nuevoMundo()
assert.equal((await pide('tok-dueno')).estado, 403); assert.ok(!borro())
r = await pide('tok-atleta', { accion: 'eliminar', confirmacion: 'ELIMINAR' })
assert.equal(r.estado, 400); assert.ok(!borro())

/* 5) El resumen sigue diciendo cuántos compradores/membresías hay (para el aviso de la pantalla). */
nuevoMundo()
r = await pide('tok-coach', { accion: 'resumen' })
assert.equal(r.cuerpo.compradores_activos, 3); assert.equal(r.estado, 200)

/* 6) Quien entró con Apple (26 dic 2026): al eliminar la cuenta se revoca su permiso en Apple, con su identificador; si Apple falla, la cuenta se elimina igual. */
Deno.env.set('APPLE_SECRETO_COMPLETA', 'clave-completa')
const apple = () => llamadas.filter((l) => l.url.startsWith('https://appleid.apple.com'))
const conApple = (extra: Record<string, any[]> = {}) => {
  nuevoMundo({ apple_permisos: [{ user_id: 'atleta1', cliente: 'com.traininglabapp.pruebas', permiso: 'p1' }, { user_id: 'otro', cliente: 'com.traininglabapp.app', permiso: 'p2' }], compras: [], ...extra })
  bd().usuarios['tok-atleta'] = { id: 'atleta1', email: 'x@y.com', app_metadata: { providers: ['apple'] }, identities: [{ provider: 'apple', id: 'a1' }] }
}
conApple()
r = await pide('tok-atleta', { accion: 'eliminar', confirmacion: 'ELIMINAR' })
assert.equal(r.estado, 200); assert.ok(borro())
assert.equal(apple().length, 1, 'solo se revoca lo suyo'); assert.ok(apple()[0].url.endsWith('/auth/revoke'))
assert.equal(new URLSearchParams(apple()[0].cuerpo).get('client_id'), 'com.traininglabapp.pruebas')
conApple(); Deno.env.delete('APPLE_SECRETO_COMPLETA')
r = await pide('tok-atleta', { accion: 'eliminar', confirmacion: 'ELIMINAR' })
assert.equal(r.estado, 200, 'sin la clave de Apple la cuenta se elimina igual'); assert.ok(borro())
Deno.env.set('APPLE_SECRETO_COMPLETA', 'clave-completa')

/* 7) Un registro sin terminar se cancela (menor de 13 con Apple o Google); una cuenta ya hecha, con planes, con compras o con coach, NUNCA. */
const perfilDe = (c: any) => [{ id: 'atleta1', role: 'user', full_name: 'A', username: 'a', is_owner: false, ...c }]
conApple({ profiles: perfilDe({ perfil_completo: false }) })
r = await pide('tok-atleta', { accion: 'cancelar_registro' })
assert.equal(r.estado, 200); assert.ok(borro()); assert.equal(apple().length, 1, 'también se le avisa a Apple')
for (const [caso, extra] of Object.entries({
  'cuenta hecha': { profiles: perfilDe({ perfil_completo: true }) },
  'cuenta vieja': { profiles: perfilDe({}) },
  'con coach': { profiles: perfilDe({ perfil_completo: false, coach_id: 'coach1' }) },
  'es coach': { profiles: perfilDe({ perfil_completo: false, role: 'admin' }) },
  'con planes': { profiles: perfilDe({ perfil_completo: false }), plans: [{ id: 'x', user_id: 'atleta1' }] },
  'con compras': { profiles: perfilDe({ perfil_completo: false }), compras: [{ id: 'x', atleta_id: 'atleta1' }] },
})) {
  conApple(extra as any)
  r = await pide('tok-atleta', { accion: 'cancelar_registro' })
  assert.equal(r.estado, 409, caso); assert.ok(!borro(), `${caso}: no se elimina`)
}

console.log('✓ mi-cuenta: todo bien')
