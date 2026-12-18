// deno-lint-ignore-file no-explicit-any
// Avisos al iPhone (1 dic 2026): la firma para Apple y qué se hace con cada respuesta de Apple. Con una llave de PRUEBA (la de verdad no se toca).
// Al final, una llamada REAL a Apple con esa llave falsa: Apple tiene que contestar «InvalidProviderToken» (prueba que llegamos y que la petición está bien
// armada; con la llave de Andrés contestaría 200).
// Corre desde supabase/functions/avisos-push:  deno run -A --config deno.json ../../../scripts/prueba-avisos-push.ts
import { appDe, cuerpoDelAviso, firmaParaApple, mandaAUnTelefono } from '../supabase/functions/avisos-push/apns.ts'

let n = 0
const ok = (t: string) => { n += 1; console.log(`OK    ${t}`) }
const cierto = (v: unknown, m: string) => { if (!v) throw new Error(m) }
const igual = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n  salió ${JSON.stringify(a)}\n  esperaba ${JSON.stringify(b)}`) }

/* Una llave P-256 de prueba, en el mismo formato que el .p8 de Apple (PKCS8 en PEM). */
const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', par.privateKey))
const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der)).match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----`
const deB64url = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)), (c) => c.charCodeAt(0))

/* La firma: cabecera, datos y que se verifique con la llave pública. */
{
  const jwt = await firmaParaApple(pem, 'ABC123DEFG', 'UQ99Q69ULQ', 1_790_000_000_000)
  const [cab, datos, firma] = jwt.split('.')
  igual(JSON.parse(new TextDecoder().decode(deB64url(cab))), { alg: 'ES256', kid: 'ABC123DEFG' }, 'cabecera ES256 con el Key ID')
  igual(JSON.parse(new TextDecoder().decode(deB64url(datos))), { iss: 'UQ99Q69ULQ', iat: 1_790_000_000 }, 'emisor = Team ID, iat en segundos')
  const vale = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, par.publicKey, deB64url(firma), new TextEncoder().encode(`${cab}.${datos}`))
  cierto(vale && deB64url(firma).length === 64, 'la firma se verifica (64 bytes, r||s como pide JWS)')
  igual(await firmaParaApple(pem, 'ABC123DEFG', 'UQ99Q69ULQ', 1_790_000_000_000 + 10 * 60 * 1000), jwt, 'se reusa por 40 min (Apple la acepta hasta 1 h)')
  ok('firma para Apple: ES256, Team ID, Key ID, verificable')
}

/* El aviso y qué se hace con cada respuesta de Apple. */
{
  const aviso = { titulo: 'Tu plan cambió', cuerpo: 'Carlos actualizó tu plan «Gallos Negros».', datos: { tipo: 'plan', plan_id: 'p-1' } }
  igual(cuerpoDelAviso(aviso), { aps: { alert: { title: 'Tu plan cambió', body: 'Carlos actualizó tu plan «Gallos Negros».' }, sound: 'default' }, tipo: 'plan', plan_id: 'p-1' }, 'el cuerpo que entiende iOS')
  const pedidas: any[] = []
  const falso = (respuestas: [number, any][]) => (async (url: string, init: any) => {
    pedidas.push({ url, headers: init.headers })
    const [estado, cuerpo] = respuestas.shift()!
    return new Response(cuerpo ? JSON.stringify(cuerpo) : null, { status: estado })
  }) as any
  igual(await mandaAUnTelefono('t1', aviso, 'jwt', falso([[200, null]])), { ok: true, sirve: true }, '200: entregado')
  cierto(pedidas[0].url === 'https://api.push.apple.com/3/device/t1' && pedidas[0].headers['apns-topic'] === 'com.traininglabapp.app' && pedidas[0].headers['apns-push-type'] === 'alert', 'a producción, con el bundle y tipo alert')
  igual(await mandaAUnTelefono('t2', aviso, 'jwt', falso([[410, { reason: 'Unregistered' }]])), { ok: false, sirve: false, motivo: 'Unregistered' }, '410: esa dirección ya no existe (se borra)')
  pedidas.length = 0
  igual(await mandaAUnTelefono('t3', aviso, 'jwt', falso([[400, { reason: 'BadDeviceToken' }], [200, null]])), { ok: true, sirve: true }, 'dirección de pruebas: la entrega el servidor de pruebas')
  cierto(pedidas[1].url.startsWith('https://api.sandbox.push.apple.com'), 'segundo intento, en pruebas')
  igual(await mandaAUnTelefono('t4', aviso, 'jwt', falso([[403, { reason: 'InvalidProviderToken' }]])), { ok: false, sirve: true, motivo: 'InvalidProviderToken' }, 'llave mal: no se borra la dirección')
  ok('envío: entregado, dirección vencida, dirección de pruebas y llave mal')
  pedidas.length = 0
  igual(await mandaAUnTelefono('t5', aviso, 'jwt', falso([[200, null]]), 'com.traininglabapp.pruebas'), { ok: true, sirve: true }, 'TL Completa: entregado')
  cierto(pedidas[0].headers['apns-topic'] === 'com.traininglabapp.pruebas', 'una dirección de TL Completa va a TL Completa')
  pedidas.length = 0
  await mandaAUnTelefono('t6', aviso, 'jwt', falso([[200, null]]), 'com.otra.app')
  cierto(pedidas[0].headers['apns-topic'] === 'com.traininglabapp.app', 'una app desconocida cae en Training Lab')
  igual([appDe(null), appDe('com.traininglabapp.pruebas'), appDe('x')], ['com.traininglabapp.app', 'com.traininglabapp.pruebas', 'com.traininglabapp.app'], 'appDe')
  ok('cada aviso a su app: Training Lab o TL Completa')
}

/* De verdad, a Apple, con la llave falsa. */
{
  const r = await mandaAUnTelefono('0'.repeat(64), { titulo: 'x', cuerpo: 'x' }, await firmaParaApple(pem, 'ABC123DEFG', 'UQ99Q69ULQ', Date.now() + 3 * 3600 * 1000))
  cierto(['InvalidProviderToken', 'ExpiredProviderToken'].includes(r.motivo ?? ''), `Apple contestó y rechazó la llave falsa (salió: ${JSON.stringify(r)})`)
  ok(`Apple contesta (${r.motivo}): la conexión y la petición están bien armadas`)
}

console.log(`\nTodo bien: ${n} grupos de pruebas de avisos`)
