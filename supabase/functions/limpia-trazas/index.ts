/**
 * Borra las TRAZAS DEL GPS de más de 90 días (8 dic 2026, `src/lib/trazaGpsApi.js`).
 *
 * La llama una tarea programada de la base (pg_cron + pg_net) una vez al día, como «limpia-mensajes». No lleva contraseña: lo único que hace es quitar del
 * bucket privado «trazas» lo que ya venció, así que llamarla de más no puede dañar nada. Los nombres vencidos los da `public.trazas_vencidas` (solo la llave
 * de servicio); se quitan con la API de Storage, por lotes de 500 y hasta 20 lotes por llamada (lo que quede, mañana).
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const BUCKET = 'trazas'
export const DIAS_DE_TRAZA = 90
const LOTE = 500
const LOTES_POR_LLAMADA = 20

Deno.serve(async (req) => {
  if (req.method !== 'POST' && req.method !== 'GET') return new Response('Método no permitido', { status: 405 })
  const bd = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  let borradas = 0
  const errores: string[] = []
  try {
    for (let i = 0; i < LOTES_POR_LLAMADA; i += 1) {
      const { data, error } = await bd.rpc('trazas_vencidas', { dias: DIAS_DE_TRAZA, lote: LOTE })
      if (error) throw error
      const nombres = (data ?? []).map((f: { name: string }) => f.name).filter(Boolean)
      if (!nombres.length) break
      const { error: e } = await bd.storage.from(BUCKET).remove(nombres)
      if (e) { errores.push(e.message); break }
      borradas += nombres.length
      if (nombres.length < LOTE) break
    }
  } catch (e) {
    errores.push(e instanceof Error ? e.message : String(e))
  }
  const cuerpo = { borradas, dias: DIAS_DE_TRAZA, errores }
  if (errores.length) console.error('limpia-trazas:', cuerpo)
  return new Response(JSON.stringify(cuerpo), { status: errores.length ? 500 : 200, headers: { 'Content-Type': 'application/json' } })
})
