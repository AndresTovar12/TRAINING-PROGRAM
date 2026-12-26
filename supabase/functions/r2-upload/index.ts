/**
 * Autoriza una subida a Cloudflare R2.
 *
 * POR QUE EXISTE ESTA FUNCION:
 * El archivo NO pasa por aqui. Esta funcion solo firma un permiso temporal, y
 * el telefono sube el video DIRECTO a Cloudflare. Eso importa por dos razones:
 *   1. El archivo nunca cruza Supabase, asi que no aplica ningun limite suyo.
 *   2. El navegador puede reportar el avance real de la subida.
 *
 * La contraseña de R2 vive solo aqui, en el servidor. Nunca llega al navegador.
 *
 * SEGURIDAD: solo cuentas de coach o master pueden pedir permiso de subida. Un
 * atleta autenticado NO puede: se verifica su rol contra la base antes de
 * firmar nada.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { AwsClient } from 'npm:aws4fetch@1.0.20'

// La direccion publica NO es secreta: es justamente la que abren los atletas
// para ver los videos. Por eso puede vivir en el codigo.
//
// DOMINIO PROPIO (15 oct 2026): los archivos NUEVOS salen con `https://videos.traininglabapp.com`.
// El secreto `R2_PUBLIC_URL`, si existe, manda sobre esa (sirve para volver atras sin tocar el codigo).
// La anterior (`r2.dev`) sigue reconocida: `sellar` y la limpieza trabajan con la RUTA del archivo
// (`videos/<id>.mp4`), no con el host. Ver docs/dominio.md.
const PUBLICA_ANTERIOR = 'https://pub-4a3ae85521d744b5abf16550ea171189.r2.dev'
const PUBLICA_PROPIA = 'https://videos.traininglabapp.com'
const PUBLICA = (Deno.env.get('R2_PUBLIC_URL') ?? '').trim().replace(/\/+$/, '') || PUBLICA_PROPIA
const HOSTS_PROPIOS = [...new Set([PUBLICA, PUBLICA_PROPIA, PUBLICA_ANTERIOR])]
const RUTA_EN_URL = /((?:videos|covers|media)\/[A-Za-z0-9._-]+)$/

// Lista cerrada de sitios propios (lote 1 de seguridad, oct 2026): YA NO vale cualquier `*.vercel.app`.
// `https://app.traininglabapp.com` va en el codigo y, si hace falta otra, por secreto
// (`SITIO_URL`, `ALLOWED_ORIGINS` o `ORIGENES_EXTRA`, separadas por coma).
const ORIGENES_PROPIOS = ['https://app.traininglabapp.com', 'https://training-program-kappa.vercel.app' /* despliegue anterior, mismo dueño */, Deno.env.get('SITIO_URL'), ...(Deno.env.get('ALLOWED_ORIGINS') ?? '').split(','), ...(Deno.env.get('ORIGENES_EXTRA') ?? '').split(',')]
  .map((o) => (o ?? '').trim().replace(/\/+$/, ''))
  .filter(Boolean)

const DEFAULT_ORIGINS = [
  'http://localhost:5173', 'capacitor://localhost', /* app de iPhone (Capacitor) */
  'http://localhost:4173',
  'http://127.0.0.1:5173',
]

function corsHeaders(origin: string | null): Record<string, string> {
  let allow = DEFAULT_ORIGINS[0]
  if (origin) {
    if (DEFAULT_ORIGINS.includes(origin) || ORIGENES_PROPIOS.includes(origin)) allow = origin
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

// Tipos permitidos. Se valida aqui y no solo en el navegador, porque cualquiera
// puede llamar a esta funcion sin pasar por la app.
// La extension la pone el SERVIDOR segun el tipo (26 dic 2026): la que mande la app se ignora. Antes
// se aceptaba cualquiera, y un `.html` con tipo «image/png» podia abrirse como pagina en el dominio de videos.
const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
}

// Por cuenta y por hora. Lo mas que alguien ha subido en una hora son 9 archivos, y un lote del conector lleva
// hasta 50: 300 deja trabajar a cualquiera y corta a quien quiera llenar el almacenamiento.
const SUBIDAS_POR_HORA = 300

const CARPETAS_OK = new Set(['covers', 'videos', 'media'])

// Lo mas que cabe en UNA subida: R2 acepta ~5 GB por archivo (4.995 GiB) sin trocear.
// Una clase de una hora en 1080p pesa ~3.5 GB; en 4K ~11 GB, y esa no cabe en un solo
// envio. El tope vive tambien en la app (`LIMITE_MEDIA_MB`) para avisar antes de subir.
const TOPE_POR_ARCHIVO_BYTES = 4800 * 1048576
// Fotos y portadas: 100 MB sobran (la app las deja en pocos MB).
const TOPE_IMAGEN_BYTES = 100 * 1048576
// Cuanto dura valido el permiso para empezar la subida (un video de 5 GB por datos tarda horas; el limite de R2 mira solo el inicio).
const SEGUNDOS_DE_PERMISO = 6 * 3600

const gb = (b: number) => `${(Math.round((b / 1e9) * 10) / 10).toLocaleString('es-MX')} GB`

// Lo que las apps ya instaladas esperan en «espacio»: los mismos campos, sin limite.
const SIN_LIMITE = { usado: 0, limite: null, clientes: 0, ilimitado: true, base: 0, por_cliente: 0 }

// Un año, y sin volver a preguntar. Cada archivo se guarda con un nombre unico
// que no se reutiliza nunca —editar una foto crea otro archivo, no pisa el
// anterior— asi que no existe la version vieja que se pudiera quedar pegada.
const CACHE_ETERNO = 'public, max-age=31536000, immutable'

function clienteR2() {
  return new AwsClient({
    accessKeyId: (Deno.env.get('R2_ACCESS_KEY_ID') ?? '').trim(),
    // .trim() a proposito: un espacio pegado al copiar rompe la firma sin dar
    // ninguna pista util. Ya paso una vez durante la instalacion.
    secretAccessKey: (Deno.env.get('R2_SECRET_ACCESS_KEY') ?? '').trim(),
    service: 's3',
    region: 'auto',
  })
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(origin) })
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, origin)

  // --- Quien pide ---------------------------------------------------------
  const auth = req.headers.get('Authorization') ?? ''
  const token = auth.replace(/^Bearer\s+/i, '').trim()
  if (!token) return json({ error: 'Falta tu sesión. Vuelve a entrar.' }, 401, origin)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )

  const { data: usuario, error: errAuth } = await admin.auth.getUser(token)
  if (errAuth || !usuario?.user) {
    return json({ error: 'Tu sesión expiró. Vuelve a entrar e inténtalo otra vez.' }, 401, origin)
  }

  // Solo coaches y master suben al repertorio. Un atleta no.
  const { data: perfil } = await admin
    .from('profiles')
    .select('role, is_active')
    .eq('id', usuario.user.id)
    .maybeSingle()
  if (!perfil || perfil.role !== 'admin') {
    return json({ error: 'Tu cuenta no tiene permiso para subir al repertorio.' }, 403, origin)
  }
  // Una cuenta que el dueño pausó no puede seguir ocupando espacio con la sesión que ya tenía abierta (auditoría p127).
  if (perfil.is_active === false) {
    return json({ error: 'Tu cuenta está pausada. Habla con el administrador.' }, 403, origin)
  }

  // --- Que quiere subir ---------------------------------------------------
  let p: { tipo?: string; extension?: string; carpeta?: string; accion?: string; bytes?: number }
  try { p = await req.json() } catch { return json({ error: 'JSON inválido' }, 400, origin) }

  const accountId = (Deno.env.get('R2_ACCOUNT_ID') ?? '').trim()
  const bucket = (Deno.env.get('R2_BUCKET') ?? '').trim()

  /* --- Mantenimiento: ponerle la etiqueta de cache a lo que YA esta subido ---
   *
   * Los archivos subidos antes del 10 sep 2026 no llevan `Cache-Control`. Sin
   * esa etiqueta el navegador no guarda su copia, y el atleta se baja el video
   * entero cada vez que abre el ejercicio, todas las semanas.
   *
   * Esto se la pone SIN cambiar la direccion publica: se copia el objeto sobre
   * si mismo pidiendole a R2 que reemplace los metadatos. El contenido no
   * viaja: la copia ocurre dentro de Cloudflare. Por eso no hay que tocar la
   * base de datos, y siguen sirviendo las direcciones que ya estan guardadas
   * dentro de los planes de cada atleta.
   *
   * QUE ARCHIVOS TOCA, y por que eso hace que no haga falta protegerlo mas:
   * las rutas NO vienen de quien llama. Se sacan de la propia base de datos —
   * lo que ya esta referenciado por un ejercicio o por un video extra. Nadie
   * puede pedirle que toque un archivo arbitrario, ni siquiera adivinando su
   * nombre, porque no acepta nombres. Y lo unico que cambia es una etiqueta de
   * cache: el contenido no se toca. Por eso basta con ser coach o master, que
   * es lo que ya exige esta funcion mas arriba.
   */
  if (p.accion === 'sellar') {
    const [ejercicios, extras] = await Promise.all([
      admin.from('exercises').select('video_url, cover_image_url'),
      admin.from('exercise_media').select('url'),
    ])

    const urls = new Set<string>()
    const anota = (u: unknown) => {
      if (typeof u !== 'string' || !HOSTS_PROPIOS.some((h) => u.startsWith(`${h}/`))) return
      const ruta = u.match(RUTA_EN_URL)?.[1]
      if (ruta) urls.add(ruta)
    }
    for (const f of ejercicios.data ?? []) { anota(f.video_url); anota(f.cover_image_url) }
    for (const f of extras.data ?? []) anota(f.url)

    const aws = clienteR2()
    const hechas: string[] = []
    const fallidas: { ruta: string; estado: number }[] = []

    for (const limpia of urls) {
      const destino = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${limpia}`

      // El tipo se relee y se vuelve a mandar: al reemplazar los metadatos, lo
      // que no se repita se pierde, y un video sin tipo deja de reproducirse.
      const previo = await fetch(`${PUBLICA}/${limpia}`, { method: 'HEAD' })
      const tipoPrevio = previo.headers.get('content-type') || 'application/octet-stream'

      const r = await aws.fetch(destino, {
        method: 'PUT',
        headers: {
          'x-amz-copy-source': `/${bucket}/${limpia}`,
          'x-amz-metadata-directive': 'REPLACE',
          'Cache-Control': CACHE_ETERNO,
          'Content-Type': tipoPrevio,
        },
      })
      if (r.ok) hechas.push(limpia)
      else fallidas.push({ ruta: limpia, estado: r.status })
    }

    return json({ selladas: hechas.length, fallidas }, 200, origin)
  }

  const tipo = (p.tipo ?? '').trim().toLowerCase()
  if (!Object.hasOwn(EXTENSION, tipo)) {
    return json({ error: `Tipo de archivo no permitido (${tipo || 'desconocido'}).` }, 400, origin)
  }

  const carpeta = CARPETAS_OK.has((p.carpeta ?? '').trim()) ? p.carpeta!.trim() : 'media'
  const id = crypto.randomUUID()
  const ruta = `${carpeta}/${id}.${EXTENSION[tipo]}`

  /* --- Cuanto pesa ---------------------------------------------------------
   * Los videos no tienen limite total (22 dic 2026): solo el maximo por archivo. El peso se anota en
   * `medios_peso`; de ahi sale «Almacenamiento», que solo ve el dueno (docs/espacio-de-videos.md).
   * `bytes` lo declara la app, pero el servidor NO se fia de el: lo firma como `Content-Length`
   * dentro del permiso (ver «Firmar el permiso»), y Cloudflare rechaza (403) cualquier subida cuyo
   * tamaño real sea distinto. Asi, lo que se anota aqui es lo maximo que puede entrar, y declarar
   * poco para subir mucho ya no funciona (probado contra R2 el 25 oct 2026: firmado 10, enviado 20 o 5 = 403). */
  const bytes = Number.isFinite(Number(p.bytes)) && Number(p.bytes) > 0 ? Math.floor(Number(p.bytes)) : 0
  if (bytes <= 0) {
    return json({
      codigo: 'falta_tamano',
      error: 'No pudimos saber cuánto pesa el archivo. Actualiza la app e inténtalo otra vez.',
    }, 400, origin)
  }
  if (bytes > TOPE_POR_ARCHIVO_BYTES) {
    return json({
      codigo: 'archivo_muy_grande',
      error: `Este archivo pesa ${gb(bytes)} y el máximo por archivo es ${gb(TOPE_POR_ARCHIVO_BYTES)} (una clase de ~80 minutos en 1080p). Grábala en 1080p o divídela en dos partes.`,
    }, 413, origin)
  }
  // Una foto pesa unos KB (la app la comprime antes de subirla). Sin este tope, alguien podria subir un "PNG" de 4 GB
  // y no contaria como video.
  if (!tipo.startsWith('video/') && bytes > TOPE_IMAGEN_BYTES) {
    return json({
      codigo: 'archivo_muy_grande',
      error: `Esta imagen pesa ${gb(bytes)} y el máximo para fotos es ${gb(TOPE_IMAGEN_BYTES)}.`,
    }, 413, origin)
  }
  // Si el freno falla, se deja subir: no se bloquea a nadie por un problema nuestro.
  const { data: freno, error: errFreno } = await admin.rpc('aparta_usos', { p_usos: [{ ambito: 'r2_subida', clave: usuario.user.id, limite: SUBIDAS_POR_HORA, segundos: 3600 }] })
  if (errFreno) console.error('frenos_de_uso:', errFreno.message)
  if (freno?.ok === false) {
    return json({ codigo: 'muchas_subidas', error: 'Subiste muchos archivos en la última hora. Espera un poco e inténtalo de nuevo.' }, 429, origin)
  }
  if (bytes > 0) {
    const { error: errPeso } = await admin.from('medios_peso').insert({ ruta, coach_id: usuario.user.id, bytes, tipo })
    if (errPeso) console.error('medios_peso:', errPeso.message)
  }

  // --- Firmar el permiso --------------------------------------------------
  const aws = clienteR2()

  // `content-length` va FIRMADO con el tamaño declarado: R2 rechaza la subida si el cuerpo real mide otra cosa.
  // `content-type` tambien (26 dic 2026): todas las versiones de la app y el conector mandan el mismo tipo que declaran, y asi
  // el archivo se guarda como lo que se dijo que era. (`allHeaders: true` es lo que los mete en la firma.)
  const destino = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${ruta}?X-Amz-Expires=${SEGUNDOS_DE_PERMISO}`
  const firmada = await aws.sign(
    new Request(destino, { method: 'PUT' }),
    { aws: { signQuery: true, allHeaders: true }, headers: { 'content-length': String(bytes), 'content-type': tipo } },
  )

  return json({
    subir_a: firmada.url,               // donde el navegador manda el archivo
    url_publica: `${PUBLICA}/${ruta}`,  // lo que se guarda en la base
    ruta,
    espacio: SIN_LIMITE, // las apps ya instaladas leen este campo
  }, 200, origin)
})
