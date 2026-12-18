// deno-lint-ignore-file no-explicit-any
/* HABLAR CON APPLE (APNs) para mandar un aviso a un iPhone: la firma (JWT ES256 con la llave .p8) y el envío. Sin la base: así se prueba solo
   (`scripts/prueba-avisos-push.ts`). Lo usa `index.ts`. */

export const BUNDLE = 'com.traininglabapp.app'
/** Las dos apps que salen del mismo código (17 dic 2026): Training Lab y TL Completa. Cada dirección se manda a la app que la pidió (`dispositivos_push.app`). */
export const APPS = [BUNDLE, 'com.traininglabapp.pruebas']
export const appDe = (app: unknown) => (APPS.includes(String(app)) ? String(app) : BUNDLE)
const APNS = { produccion: 'https://api.push.apple.com', pruebas: 'https://api.sandbox.push.apple.com' }
type Obj = Record<string, any>

/* ---------- La firma para Apple (JWT ES256; Apple la acepta hasta 1 hora) ---------- */
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const b64urlTexto = (t: string) => b64url(new TextEncoder().encode(t))
let firmaCache: { jwt: string; en: number } | null = null
export async function firmaParaApple(pem: string, llaveId: string, equipo: string, ahoraMs = Date.now()): Promise<string> {
  if (firmaCache && ahoraMs - firmaCache.en < 40 * 60 * 1000) return firmaCache.jwt
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0))
  const llave = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const texto = `${b64urlTexto(JSON.stringify({ alg: 'ES256', kid: llaveId }))}.${b64urlTexto(JSON.stringify({ iss: equipo, iat: Math.floor(ahoraMs / 1000) }))}`
  const f = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, llave, new TextEncoder().encode(texto)))
  const jwt = `${texto}.${b64url(f)}`
  firmaCache = { jwt, en: ahoraMs }
  return jwt
}

/** Lo que va dentro del aviso: el título, el texto y, aparte, los datos para la app (qué se cambió). */
export const cuerpoDelAviso = (a: Obj) => ({ aps: { alert: { title: a.titulo, body: a.cuerpo }, sound: 'default' }, ...(a.datos ?? {}) })

/** Un aviso a un iPhone. `{ ok, sirve }`: `sirve: false` = esa dirección ya no existe (se borra). Si producción dice que la dirección no es de ahí, prueba en pruebas. */
export async function mandaAUnTelefono(token: string, a: Obj, jwt: string, f: typeof fetch = fetch, app: string = BUNDLE): Promise<{ ok: boolean; sirve: boolean; motivo?: string }> {
  for (const base of [APNS.produccion, APNS.pruebas]) {
    const r = await f(`${base}/3/device/${token}`, {
      method: 'POST',
      headers: { authorization: `bearer ${jwt}`, 'apns-topic': appDe(app), 'apns-push-type': 'alert', 'apns-priority': '10', 'content-type': 'application/json' },
      body: JSON.stringify(cuerpoDelAviso(a)),
    })
    if (r.status === 200) return { ok: true, sirve: true }
    const motivo = (await r.json().catch(() => ({})))?.reason ?? `HTTP ${r.status}`
    if (r.status === 410 || motivo === 'Unregistered') return { ok: false, sirve: false, motivo }
    // Una dirección de una app instalada desde Xcode es de «pruebas»: se intenta allá antes de rendirse.
    if (motivo === 'BadDeviceToken' && base === APNS.produccion) continue
    return { ok: false, sirve: motivo !== 'BadDeviceToken', motivo }
  }
  return { ok: false, sirve: false, motivo: 'BadDeviceToken' }
}
