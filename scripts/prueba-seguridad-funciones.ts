/* LAS FUNCIONES DEL SERVIDOR CON 50 PETICIONES A LA VEZ (26 dic 2026), sin red ni base:
   `deno run --no-lock --allow-all --import-map=scripts/prueba-mi-cuenta.importmap.json scripts/prueba-seguridad-funciones.ts`
   Lo de la base (que cada paso sea uno solo de verdad) se prueba en `simultaneo-seguridad.mjs`. */
// deno-lint-ignore-file no-explicit-any
import { strict as assert } from 'node:assert'

const pon = (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => Deno.env.set(k, v))
pon({ SUPABASE_URL: 'http://fake.supabase', SUPABASE_SERVICE_ROLE_KEY: 'service', SUPABASE_ANON_KEY: 'anon', STRIPE_SECRET_KEY: 'sk_test_falsa', RESEND_API_KEY: 'falsa',
  R2_ACCESS_KEY_ID: 'a', R2_SECRET_ACCESS_KEY: 'b', R2_ACCOUNT_ID: 'c', R2_BUCKET: 'd' })

let ultimoManejador: any
;(Deno as any).serve = (fn: any) => { ultimoManejador = fn; return {} }
let auth = { status: 400 } // lo que contesta Supabase Auth a una contraseña
let correos: string[] = []
globalThis.fetch = (async (url: any, init: any = {}) => {
  const u = String(url)
  if (u.includes('/auth/v1/token')) { await new Promise((r) => setTimeout(r, 5)); return new Response(JSON.stringify(auth.status === 200 ? { access_token: 't', refresh_token: 'r' } : {}), { status: auth.status }) }
  if (u.startsWith('https://api.resend.com')) correos.push(JSON.parse(init.body).text)
  return new Response('{}', { status: 200 })
}) as any
const carga = async (f: string) => { await import(`../supabase/functions/${f}/index.ts`); return ultimoManejador as (r: Request) => Promise<Response> }

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const token = (sub: string, extra = {}) => `${b64({ alg: 'x' })}.${b64({ sub, ...extra })}.f`
const COACH = token('coach1'); const COACH_IA = token('coach1', { client_id: 'ia' }); const DUENO = token('dueno1'); const DUENO_IA = token('dueno1', { client_id: 'ia' })

const mundo = () => {
  correos = []
  const persona = (id: string) => ({ id, email: `${id}@prueba.test`, created_at: new Date().toISOString(), app_metadata: { providers: ['email'] } })
  const bd: any = {
    registro: [], usuarios: { [COACH]: persona('coach1'), [COACH_IA]: persona('coach1'), [DUENO]: persona('dueno1'), [DUENO_IA]: persona('dueno1') },
    tablas: { profiles: [{ id: 'coach1', username: 'coach1', full_name: 'Coach', role: 'admin', is_active: true, is_owner: false }, { id: 'dueno1', username: 'dueno', full_name: 'Dueño', role: 'admin', is_active: true, is_owner: true }, { id: 'atleta1', username: 'atleta1', full_name: 'Atleta', role: 'user', is_active: true }] },
  }
  let n = 0; const usos: any[] = []
  bd.rpc = {
    aparta_usos: ({ p_usos }: any) => {
      for (const u of p_usos) if (usos.filter((x) => x.ambito === u.ambito && x.clave === u.clave).length >= u.limite) return { ok: false, lleno: u.ambito }
      return { ok: true, ids: p_usos.map((u: any) => { usos.push({ ...u, id: ++n }); return n }) }
    },
    suelta_usos: ({ p_ids }: any) => { for (const id of p_ids) usos.splice(usos.findIndex((x) => x.id === id), 1) },
    gasta_intento_previo: ({ p_correo }: any) => (bd.tablas.codigos_previos ?? []).filter((f: any) => f.correo === p_correo && f.intentos < 5 && !f.verificado_en && f.expira_en > new Date().toISOString()).map((f: any) => { f.intentos++; return { ...f } }),
    gasta_intento_de_correo: ({ p_cuenta }: any) => (bd.tablas.codigos_de_correo ?? []).filter((f: any) => f.user_id === p_cuenta && f.intentos < 5 && f.expira_en > new Date().toISOString()).map((f: any) => { f.intentos++; return { ...f } }),
    usuario_por_correo: () => [], email_for_login: () => 'x@prueba.test',
  }
  ;(globalThis as any).__bd = bd
  return { bd, usos }
}
let ipN = 0
const llama = async (m: any, cuerpo: unknown, { tok = '', ip = '1.1.1.1', origen = 'https://app.traininglabapp.com' } = {}) => {
  const r = await m(new Request('http://x', { method: 'POST', headers: { Origin: origen, 'cf-connecting-ip': ip, ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify(cuerpo) }))
  return { s: r.status, ...(await r.json()) } as any
}
const cincuenta = (f: (i: number) => Promise<any>) => Promise.all(Array.from({ length: 50 }, (_, i) => f(i)))
const elCodigo = () => /^ {4}(\d{6})$/m.exec(correos.at(-1) ?? '')![1]
const malo = (c: string) => (c === '000000' ? '111111' : '000000')
const bien = (t: string) => console.log(`✓ ${t}`)

{ // 1. correo-previo
  const m = await carga('correo-previo'); mundo()
  assert.equal((await llama(m, { accion: 'pedir', correo: 'n@prueba.test' })).ok, true)
  const c = elCodigo()
  let r = await cincuenta(() => llama(m, { accion: 'confirmar', correo: 'n@prueba.test', codigo: malo(c) }, { ip: `2.2.2.${ipN++}` }))
  assert.equal(r.filter((x) => /^Código incorrecto/.test(x.error)).length, 5)
  assert.equal((await llama(m, { accion: 'confirmar', correo: 'n@prueba.test', codigo: c })).codigo, 'VENCIDO')
  mundo(); await llama(m, { accion: 'pedir', correo: 'n@prueba.test' }); const c2 = elCodigo()
  r = await Promise.all([1, 2].map(() => llama(m, { accion: 'confirmar', correo: 'n@prueba.test', codigo: c2 })))
  assert.equal(r.filter((x) => x.ok && /^[0-9a-f]{64}$/.test(x.ficha)).length, 1)
  assert.equal(r.filter((x) => x.codigo === 'VENCIDO').length, 1)
  mundo(); await llama(m, { accion: 'pedir', correo: 'n@prueba.test' }); const c3 = elCodigo()
  assert.match((await llama(m, { accion: 'confirmar', correo: 'n@prueba.test', codigo: malo(c3) })).error, /Te quedan 4 intentos/)
  assert.equal((await llama(m, { accion: 'confirmar', correo: 'n@prueba.test', codigo: c3 })).ok, true)
  bien('código del correo nuevo: 5 de 50 se comparan; el bueno sirve una vez')
}
{ // 1. correo-de-la-cuenta
  const m = await carga('correo-de-la-cuenta'); auth = { status: 200 }
  const pide = (o = {}, correo = 'nuevo@prueba.test') => llama(m, { accion: 'pedir', correo, contrasena: 'x' }, { tok: COACH, ...o })
  mundo(); assert.equal((await pide()).ok, true); const c = elCodigo()
  let r = await cincuenta(() => llama(m, { accion: 'confirmar', codigo: malo(c) }, { tok: COACH }))
  assert.equal(r.filter((x) => /^Código incorrecto/.test(x.error)).length, 5)
  const { bd } = mundo(); await pide(); const c2 = elCodigo()
  assert.match(bd.tablas.codigos_de_correo[0].codigo_hash, /^v2:[0-9a-f]{64}$/)
  r = await Promise.all([1, 2].map(() => llama(m, { accion: 'confirmar', codigo: c2 }, { tok: COACH })))
  assert.equal(r.filter((x) => x.ok).length, 1)
  assert.equal(bd.registro.filter((x: any) => x[0] === 'updateUserById').length, 1)
  bd.tablas.codigos_de_correo = [{ user_id: 'coach1', correo: 'v@prueba.test', codigo_hash: 'a'.repeat(64), intentos: 0, expira_en: '2999' }]
  assert.match((await llama(m, { accion: 'confirmar', codigo: '123456' }, { tok: COACH })).error, /Pide otro/)
  const w = mundo(); const envios = []
  for (let i = 0; i < 12; i++) { w.bd.tablas.codigos_de_correo = []; envios.push((await pide({ ip: `3.3.3.${i}` })).s) }
  assert.deepEqual(envios, [...Array(10).fill(200), 429, 429])
  assert.equal((await pide({ tok: COACH_IA })).s, 403)
  bien('correo de la cuenta: 5 de 50, un solo uso, 10 códigos al día, código de forma anterior pide otro, IA no')
}
{ // 2. login
  const m = await carga('login'); auth = { status: 400 }; const w = mundo()
  const r = await cincuenta(() => llama(m, { identificador: 'coach1', password: 'mala' }))
  assert.equal(r.filter((x) => x.s === 400).length, 8); assert.equal(r.filter((x) => x.s === 429).length, 42)
  assert.equal((await llama(m, { identificador: 'otra', password: 'mala' })).s, 400)
  mundo(); auth = { status: 200 }
  for (let i = 0; i < 20; i++) assert.equal((await llama(m, { identificador: 'coach1', password: 'buena' })).access_token, 't')
  const w2 = mundo(); auth = { status: 503 }
  for (let i = 0; i < 20; i++) assert.equal((await llama(m, { identificador: 'coach1', password: 'x' })).s, 502)
  assert.equal(w2.usos.length, 0); assert.ok(w.usos.length > 0)
  const w3 = mundo(); w3.bd.rpc.aparta_usos = () => { throw new Error('caída') }; auth = { status: 200 }
  assert.equal((await llama(m, { identificador: 'coach1', password: 'buena' })).access_token, 't')
  bien('entrar: 8 de 50 fallos pasan; entrar bien no gasta; con el freno caído se puede entrar')
}
{ // 3. r2-upload
  const m = await carga('r2-upload'); const { bd } = mundo()
  const sube = (o: any) => llama(m, { bytes: 1000, carpeta: 'media', ...o }, { tok: COACH })
  assert.equal((await sube({ tipo: 'text/html', extension: 'html' })).s, 400)
  assert.equal((await sube({ tipo: '__proto__' })).s, 400)
  for (const [tipo, ext] of Object.entries({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' })) {
    const r = await sube({ tipo, extension: 'html' })
    assert.ok(r.ruta.endsWith(`.${ext}`) && r.url_publica.endsWith(r.ruta), r.ruta)
    assert.equal(new URL(r.subir_a).searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-type;host')
  }
  assert.ok(bd.tablas.medios_peso.every((f: any) => !/html/.test(f.ruta)))
  const r = []; for (let i = 0; i < 300; i++) r.push((await sube({ tipo: 'image/png' })).s)
  assert.equal(r.filter((s) => s === 200).length, 293); assert.equal(r.at(-1), 429)
  bien('subidas: la extensión la pone el servidor, el tipo va firmado, .html no entra, 300 por hora')
}
{ // 4d y 5
  let m = await carga('restablecer-contrasena'); let { bd } = mundo()
  assert.equal((await llama(m, { user_id: 'atleta1' }, { tok: DUENO_IA })).s, 403)
  assert.equal(bd.registro.some((x: any) => x[0] === 'updateUserById'), false)
  const ok = await llama(m, { user_id: 'atleta1' }, { tok: DUENO, origen: 'capacitor://localhost' })
  assert.equal(ok.ok, true)
  const fila = bd.registro.find((x: any) => x[1] === 'anota_actividad')[2]
  assert.deepEqual(fila, { p_quien: 'dueno1', p_accion: 'restablecer_contrasena', p_a_quien: 'atleta1', p_desde: 'app' })
  assert.ok(!JSON.stringify(bd.registro.filter((x: any) => x[1] === 'anota_actividad')).includes(ok.contrasena))
  bd.rpc.anota_actividad = () => { throw new Error('caído') }
  assert.equal((await llama(m, { user_id: 'atleta1' }, { tok: DUENO })).ok, true)
  m = await carga('mi-cuenta'); bd = mundo().bd
  for (const accion of ['exportar', 'eliminar']) assert.equal((await llama(m, { accion, confirmacion: 'ELIMINAR', contrasena: 'x' }, { tok: COACH_IA })).s, 403)
  assert.equal(bd.registro.some((x: any) => x[0] === 'deleteUser'), false)
  assert.equal((await llama(m, { accion: 'resumen' }, { tok: COACH_IA })).s, 200)
  assert.equal((await llama(m, { accion: 'exportar' }, { tok: COACH })).s, 200)
  m = await carga('mi-dinero'); assert.equal((await llama(m, { accion: 'ganancias' }, { tok: COACH_IA })).s, 403)
  m = await carga('comprar'); assert.equal((await llama(m, { usuario: 'x', slug: 'y' }, { tok: COACH_IA })).s, 403)
  bien('el permiso de una IA no llega a contraseñas, datos ni dinero; el registro no lleva la contraseña y si falla no estorba')
}
{ // 5. El correo al dueño
  const m = await carga('avisa-actividad'); const { bd } = mundo(); bd.correos = { dueno1: 'dueno@prueba.test' }
  bd.tablas.registro_de_actividad = [
    { id: 1, creado_en: new Date().toISOString(), quien_nombre: '<b>Andrés</b>', accion: 'restablecer_contrasena', a_quien_nombre: 'Mariane', desde: 'conector', resultado: 'bien', avisado_en: null },
    { id: 2, creado_en: new Date().toISOString(), quien_nombre: 'Andrés', accion: 'desactivar_cuenta', a_quien_nombre: 'Mariane', desde: 'app', resultado: 'bien', avisado_en: null },
  ]
  await Promise.all([1, 2, 3].map(() => m(new Request('http://x', { method: 'POST' }))))
  assert.equal(correos.length, 1); assert.match(correos[0], /restableció la contraseña de Mariane\.\nDesde el conector · \d+ \S+, \d+:\d\d/)
  bien('aviso al dueño: uno solo por acción importante')
}
