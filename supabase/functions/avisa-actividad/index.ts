/**
 * AVISA AL DUEÑO DE LO IMPORTANTE (26 dic 2026): se eliminó una cuenta, se restableció una contraseña o alguien pasó a ser coach.
 *
 * La llama la base sola al anotar una de esas acciones (`registro_de_actividad_avisa`) y, si un correo no salió, la tarea de cada hora (`limpia_seguridad`).
 * No recibe datos ni los devuelve: lee lo pendiente de las últimas 24 horas en `registro_de_actividad` y se lo manda al correo del dueño. Cada renglón se aparta
 * con `avisado_en` antes de mandar, así llamarla muchas veces no manda correos de más. Por eso puede ir sin sesión (`verify_jwt: false`).
 * El correo nunca lleva contraseñas, códigos ni correos de nadie: solo quién, qué, a quién, desde dónde y a qué hora.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

type Renglon = { id: number; creado_en: string; quien_nombre: string | null; accion: string; a_quien_nombre: string | null; desde: string }

const ASUNTO: Record<string, string> = {
  eliminar_cuenta: 'Se eliminó una cuenta',
  eliminar_mi_cuenta: 'Se eliminó una cuenta',
  restablecer_contrasena: 'Se restableció una contraseña',
  hacer_coach: 'Hay un coach nuevo',
  crear_coach: 'Hay un coach nuevo',
}
const frase = (r: Renglon) => {
  const yo = r.quien_nombre || 'Alguien'
  const otro = r.a_quien_nombre || 'una persona'
  if (r.accion === 'eliminar_cuenta') return `${yo} eliminó la cuenta de ${otro}.`
  if (r.accion === 'eliminar_mi_cuenta') return `${yo} eliminó su cuenta.`
  if (r.accion === 'restablecer_contrasena') return `${yo} restableció la contraseña de ${otro}.`
  if (r.accion === 'hacer_coach') return `${yo} convirtió en coach a ${otro}.`
  return `${yo} creó la cuenta de coach de ${otro}.`
}
const DESDE: Record<string, string> = { app: 'Desde la app', web: 'Desde la web', conector: 'Desde el conector', servidor: 'Desde el servidor' }
const cuando = (iso: string) => {
  const v = Object.fromEntries(new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: false })
    .formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  return `${v.day} ${String(v.month).replace('.', '')}, ${v.hour}:${v.minute}`
}
// Los nombres los escribe la gente: en el correo van como texto, nunca como código.
const seguro = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const SITIO = 'https://app.traininglabapp.com'
const CONSEJO = 'Si no reconoces este cambio, cambia tu contraseña y desconecta tus IAs en Mi perfil.'

function correo(r: Renglon) {
  const detalle = `${DESDE[r.desde] ?? DESDE.servidor} · ${cuando(r.creado_en)}`
  return {
    subject: `${ASUNTO[r.accion]} en Training Lab`,
    text: [frase(r), detalle, '', CONSEJO, '', '—', `Training Lab · ${SITIO.replace('https://', '')}`].join('\n'),
    html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>@font-face{font-family:'Bricolage Grotesque';font-style:normal;font-weight:800;src:url('${SITIO}/fonts/bricolage-latin.woff2') format('woff2');}</style>
</head><body style="margin:0;background:#f4f5f8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111318">
  <div style="max-width:460px;margin:0 auto;padding:32px 20px">
    <div style="background:#ffffff;border-radius:20px;padding:32px 28px;border:1px solid #e6e8ee">
      <div style="font-family:'Bricolage Grotesque',-apple-system,Helvetica,Arial,sans-serif;font-size:24px;font-weight:800;letter-spacing:-0.4px">Training <span style="color:#1E40E0">Lab</span></div>
      <p style="font-size:17px;line-height:1.45;font-weight:600;margin:22px 0 0">${seguro(frase(r))}</p>
      <p style="font-size:14px;line-height:1.55;color:#6b7080;margin:6px 0 0">${seguro(detalle)}</p>
      <p style="font-size:14px;line-height:1.55;color:#3d4250;margin:20px 0 0">${CONSEJO}</p>
    </div>
  </div></body></html>`,
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  const listo = new Response(null, { status: 204 })
  try {
    const bd = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { autoRefreshToken: false, persistSession: false } })
    const { data: pendientes, error } = await bd.from('registro_de_actividad').update({ avisado_en: new Date().toISOString() })
      .is('avisado_en', null).eq('resultado', 'bien').in('accion', Object.keys(ASUNTO)).gte('creado_en', new Date(Date.now() - 86400_000).toISOString())
      .select('id, creado_en, quien_nombre, accion, a_quien_nombre, desde')
    if (error) throw new Error(error.message)
    if (!pendientes?.length) return listo

    const llave = (Deno.env.get('RESEND_API_KEY') ?? Deno.env.get('SMTP_PASSWORD') ?? '').trim()
    const { data: duenos } = await bd.from('profiles').select('id').eq('is_owner', true).eq('is_active', true)
    const para: string[] = []
    for (const d of duenos ?? []) {
      const { data } = await bd.auth.admin.getUserById(d.id)
      const c = data?.user?.email ?? ''
      if (c && !/@(sin-correo\.traininglabapp\.com|(.+\.)?traininglab\.app)$/i.test(c)) para.push(c)
    }
    for (const r of pendientes as Renglon[]) {
      let salio = false
      if (llave && para.length) {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${llave}`, 'Content-Type': 'application/json', 'Idempotency-Key': `actividad-${r.id}` },
          body: JSON.stringify({ from: (Deno.env.get('CORREO_REMITENTE') ?? 'Training Lab <no-reply@traininglabapp.com>').trim(), to: para, ...correo(r) }),
          signal: AbortSignal.timeout(10_000),
        }).catch(() => null)
        salio = !!res?.ok
        if (res) await res.body?.cancel()
      }
      if (!salio) {
        console.error('avisa-actividad: el correo no salió; se reintenta en una hora')
        await bd.from('registro_de_actividad').update({ avisado_en: null }).eq('id', r.id)
      }
    }
  } catch (e) {
    console.error('avisa-actividad:', e instanceof Error ? e.message : e)
  }
  return listo
})
