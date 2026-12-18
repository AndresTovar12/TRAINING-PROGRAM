/**
 * MANDA LOS AVISOS PENDIENTES AL IPHONE (1 dic 2026, Andrés: «que el atleta reciba notificaciones cuando se agregó su plan o cuando se modificó por algún
 * entrenador»).
 *
 * Quién decide QUÉ avisar es la base: la regla `avisa_cambio_de_plan` (docs/sql/2026-12-01-avisos-push.sql) deja una fila en `avisos_push` cuando alguien que
 * no es el atleta le crea o le cambia el plan (una sola por tanda: si hubo otro cambio en la última hora, no repite) y llama a esta función. Esta función solo
 * ENTREGA: toma lo pendiente, se lo manda a Apple (APNs) a cada iPhone del atleta (`dispositivos_push`) y anota cómo le fue.
 *
 * No lleva contraseña, como `limpia-mensajes`: lo único que hace es entregar lo que ya está en la cola, así que llamarla de más no daña nada. Una tarea de la
 * base (pg_cron) la llama también cada 10 minutos, por si una llamada se perdió.
 *
 * La llave de Apple: secretos `APNS_KEY_P8` (el texto del archivo .p8 de una llave con «Apple Push Notifications service») y `APNS_KEY_ID`. Sin ellos no manda
 * nada y deja la cola como está (se mandará en cuanto existan; lo de más de 24 h se da por vencido).
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { appDe, firmaParaApple, mandaAUnTelefono } from './apns.ts'
import { cuandoEmpieza, textoDePlanNuevo } from './primeraSesion.ts'

const EQUIPO = 'UQ99Q69ULQ' // Team ID de Apple Developer (no es secreto)
const LLAVE_PEM = (Deno.env.get('APNS_KEY_P8') ?? '').trim()
// Sin espacios ni saltos de línea de más (al pegar en Supabase se cuelan; un Key ID con un espacio da «InvalidProviderToken»).
const LLAVE_ID = (Deno.env.get('APNS_KEY_ID') ?? '').trim()
const LOTE = 50
const HORA_MS = 3600 * 1000

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') return new Response('Método no permitido', { status: 405 })
  // «Espera» (2 dic 2026): el aviso de plan nuevo sale un minuto después, cuando la app del coach ya guardó en qué semana empieza el atleta
  // (para decir bien «Tu primera sesión es hoy»). La regla de la base pide la espera; la tarea de cada 5 minutos no.
  if (req.method === 'POST') {
    const cuerpo = await req.json().catch(() => ({}))
    const espera = Math.min(90, Math.max(0, Number(cuerpo?.espera) || 0))
    if (espera) await new Promise((r) => setTimeout(r, espera * 1000))
  }
  const bd = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const resumen = { enviados: 0, sin_dispositivo: 0, fallos: 0, vencidos: 0, direcciones_borradas: 0, sin_llave: false }

  // Lo viejo no se manda: un «actualizó tu plan» de hace dos días ya no sirve.
  const { data: viejos } = await bd.from('avisos_push').update({ estado: 'vencido' }).eq('estado', 'pendiente').lt('creado_en', new Date(Date.now() - 24 * HORA_MS).toISOString()).select('id')
  resumen.vencidos = viejos?.length ?? 0
  // La cola no crece para siempre: lo de más de 30 días se borra.
  await bd.from('avisos_push').delete().lt('creado_en', new Date(Date.now() - 30 * 24 * HORA_MS).toISOString())

  if (!LLAVE_PEM || !LLAVE_ID) {
    resumen.sin_llave = true
    return Response.json(resumen)
  }

  // Solo lo que ya toca mandar (`enviar_desde`: un plan nuevo espera un minuto).
  const { data: pendientes, error } = await bd.from('avisos_push').select('id, user_id, tipo, titulo, cuerpo, datos').eq('estado', 'pendiente')
    .or(`enviar_desde.is.null,enviar_desde.lte.${new Date().toISOString()}`).order('creado_en').limit(LOTE)
  if (error) return Response.json({ error: error.message }, { status: 500 })
  if (!pendientes?.length) return Response.json(resumen)

  const jwt = await firmaParaApple(LLAVE_PEM, LLAVE_ID, EQUIPO)
  const usuarios = [...new Set(pendientes.map((a) => a.user_id))]
  const { data: dispositivos } = await bd.from('dispositivos_push').select('token, user_id, app').in('user_id', usuarios)
  // Cada dirección con su app (Training Lab o TL Completa, 17 dic 2026): Apple la rechaza si se manda a la otra.
  const porUsuario = new Map<string, { token: string; app: string }[]>()
  for (const d of dispositivos ?? []) porUsuario.set(d.user_id, [...(porUsuario.get(d.user_id) ?? []), { token: d.token, app: appDe(d.app) }])

  for (const a of pendientes) {
    // Plan nuevo: «Tu primera sesión es hoy / mañana / el jueves», con la misma cuenta que la app. Si no se puede asegurar, no se dice.
    if (a.tipo === 'plan_nuevo' && a.datos?.plan_id && !String(a.cuerpo).includes('primera sesión')) {
      const [{ data: plan }, { data: est }] = await Promise.all([
        bd.from('plans').select('data, profesional_id, status').eq('id', a.datos.plan_id).maybeSingle(),
        bd.from('user_app_state').select('data').eq('user_id', a.user_id).maybeSingle(),
      ])
      const cuando = plan?.status === 'active' ? cuandoEmpieza(plan, est?.data ?? {}) : null
      const cuerpo = textoDePlanNuevo(a.cuerpo, cuando)
      if (cuerpo !== a.cuerpo) {
        a.cuerpo = cuerpo
        await bd.from('avisos_push').update({ cuerpo }).eq('id', a.id)
      }
    }
    const tokens = porUsuario.get(a.user_id) ?? []
    if (!tokens.length) {
      await bd.from('avisos_push').update({ estado: 'sin_dispositivo', enviado_en: new Date().toISOString() }).eq('id', a.id)
      resumen.sin_dispositivo += 1
      continue
    }
    let alguno = false
    const motivos: string[] = []
    for (const { token, app } of tokens) {
      try {
        const r = await mandaAUnTelefono(token, a, jwt, fetch, app)
        if (r.ok) alguno = true
        else {
          motivos.push(r.motivo ?? 'sin motivo')
          if (!r.sirve) { await bd.from('dispositivos_push').delete().eq('token', token); resumen.direcciones_borradas += 1 }
        }
      } catch (e) {
        motivos.push(e instanceof Error ? e.message : String(e))
      }
    }
    await bd.from('avisos_push').update({ estado: alguno ? 'enviado' : 'fallo', enviado_en: new Date().toISOString(), detalle: motivos.length ? motivos.join('; ').slice(0, 300) : null }).eq('id', a.id)
    if (alguno) resumen.enviados += 1
    else resumen.fallos += 1
  }
  if (resumen.fallos) console.error('avisos-push: no se pudieron entregar', resumen)
  return Response.json(resumen)
})
