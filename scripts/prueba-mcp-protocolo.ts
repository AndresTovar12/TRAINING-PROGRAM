// deno-lint-ignore-file no-explicit-any
// La pieza que habla MCP (1 dic 2026): el conector se prueba de punta a punta con clientes de VERDAD, como lo usan Claude y ChatGPT:
//   · uno con el protocolo de 2025 (la librería vieja, `@modelcontextprotocol/sdk` 1.30.1: así entra ChatGPT y así entraba Claude);
//   · uno con el protocolo nuevo, 2026-07-28 (la librería nueva, `@modelcontextprotocol/client` 2.4.0: así quiere entrar Claude).
// Los dos le hablan a `atiendePara` (lo mismo que se publica) sin red: el `fetch` del cliente va directo al conector.
// Corre desde supabase/functions/mcp:  deno run -A --config deno.json ../../../scripts/prueba-mcp-protocolo.ts
import { Client as ClienteViejo } from 'npm:@modelcontextprotocol/sdk@1.30.1/client/index.js'
import { StreamableHTTPClientTransport as TransporteViejo } from 'npm:@modelcontextprotocol/sdk@1.30.1/client/streamableHttp.js'
import { Client as ClienteNuevo, StreamableHTTPClientTransport as TransporteNuevo } from 'npm:@modelcontextprotocol/client@2.4.0'
import { atiendePara } from '../supabase/functions/mcp/servidor.ts'
import { llaveDeNombre } from '../supabase/functions/mcp/util.ts'
import { baseEnMemoria, cierto, igual } from './mcp-prueba-comun.ts'

let n = 0
const ok = (nombre: string) => { n += 1; console.log(`OK    ${nombre}`) }

const fila = (name: string, cat: string) => ({
  id: `id-${llaveDeNombre(name)}`, name, equipment: 'Barra', description: null, muscle_primary: ['Piernas'], muscle_secondary: [], video_link: null, video_url: null,
  category_id: `c-${cat.toLowerCase()}`, categorias_secundarias: [], category: { name: cat, slug: cat.toLowerCase() }, created_by: 'master-1', disciplinas: ['pesas'],
})
const { db } = baseEnMemoria({
  exercises: [fila('Back Squat', 'Fuerza'), fila('RDL', 'Fuerza'), fila('Hang Clean', 'Potencia')],
  exercise_categories: [{ id: 'c-fuerza', name: 'Fuerza', slug: 'fuerza', created_by: null }, { id: 'c-potencia', name: 'Potencia', slug: 'potencia', created_by: null }],
  exercise_overrides: [], exercise_media: [], grupos_musculares: [], profiles: [], plans: [], user_app_state: [],
})
const coach: any = { id: 'coach-1', usuario: 'zz_coach', nombre: 'Coach Prueba', rol: 'coach', salud: false, unidad: 'kg', db }
const atiende = atiendePara(coach)
const URL_FALSA = new URL('http://conector.local/mcp')
let peticiones = 0
const directo = (url: string | URL | Request, init?: RequestInit) => { peticiones += 1; return atiende.fetch(new Request(url as any, init)) }

/** Lo mismo para los dos clientes: herramientas, esquemas, instrucciones y una llamada de verdad. */
async function revisa(nombre: string, cliente: any) {
  const { tools } = await cliente.listTools()
  const nombres = tools.map((t: any) => t.name)
  cierto(nombres.includes('crear_ejercicios') && nombres.includes('ver_nombres_del_repertorio'), `${nombre}: ve las herramientas nuevas`)
  cierto(!nombres.some((x: string) => x.includes('plantilla')), `${nombre}: ya no hay «plantillas»`)
  const crear = tools.find((t: any) => t.name === 'crear_plan')
  const props = crear.inputSchema?.properties ?? {}
  cierto(props.atleta && props.confirmado && /vista previa/i.test(props.confirmado.description ?? ''), `${nombre}: los datos de crear_plan llegan con sus descripciones (${Object.keys(props).join(', ')})`)
  igual((crear.inputSchema.required ?? []).sort(), ['atleta', 'tipo', 'titulo'], `${nombre}: los obligatorios de crear_plan`)
  cierto(/PALABRAS DE LA APP/.test(cliente.getInstructions() ?? ''), `${nombre}: recibe las instrucciones`)

  const r = await cliente.callTool({ name: 'ver_nombres_del_repertorio', arguments: {} })
  igual([r.isError ?? false, r.structuredContent?.total, r.structuredContent?.de_la_app], [false, 3, ['Back Squat', 'Hang Clean', 'RDL']], `${nombre}: una herramienta contesta`)
  const b = await cliente.callTool({ name: 'buscar_ejercicios', arguments: { texto: 'squat' } })
  igual(b.structuredContent?.ejercicios?.map((e: any) => [e.nombre, e.disciplinas]), [['Back Squat', ['Gym']]], `${nombre}: buscar con datos`)
  const mal = await cliente.callTool({ name: 'crear_plan', arguments: { titulo: 'X' } }).catch((e: unknown) => ({ isError: true, lanzo: String(e) }))
  cierto(mal.isError, `${nombre}: datos que faltan se rechazan sin tumbar nada`)
  ok(`${nombre}: se conecta, ve las herramientas y las usa`)
}

/* El cliente de 2025 (como ChatGPT hoy). */
{
  const cliente = new ClienteViejo({ name: 'prueba-2025', version: '1.0.0' })
  await cliente.connect(new TransporteViejo(URL_FALSA, { fetch: directo as any }))
  cierto(/^2025-/.test((cliente as any).transport?.protocolVersion ?? ''), `habló 2025 (${(cliente as any).transport?.protocolVersion})`)
  await revisa('protocolo 2025', cliente)
  await cliente.close()
}

/* El cliente de 2026-07-28 (como Claude cuando abre con la versión nueva). */
{
  const cliente = new ClienteNuevo({ name: 'prueba-2026', version: '1.0.0' }, { versionNegotiation: { mode: 'auto' } } as any)
  await cliente.connect(new TransporteNuevo(URL_FALSA, { fetch: directo as any }))
  const version = (cliente as any).getNegotiatedProtocolVersion?.() ?? (cliente as any).transport?.protocolVersion ?? (cliente as any)._negotiatedProtocolVersion
  cierto(String(version ?? '').startsWith('2026-07-28'), `habló 2026-07-28 (salió: ${version})`)
  await revisa('protocolo 2026-07-28', cliente)
  await cliente.close()
}

/* Lo que antes salía 400: una petición marcada con la versión nueva, sin saludo previo. */
{
  const res = await directo(URL_FALSA, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'a-mano', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} } } }),
  })
  const cuerpo = await res.text()
  cierto(res.status === 200 && /crear_ejercicios/.test(cuerpo), `una petición de 2026-07-28 ya no sale 400 (salió ${res.status}: ${cuerpo.slice(0, 200)})`)
  ok('la versión 2026-07-28 ya no se rechaza')
}

/* Otra persona en la misma pieza: cada petición arma el servidor de SU dueño (un atleta no ve las herramientas del coach). */
{
  const atleta: any = { ...coach, id: 'atleta-1', usuario: 'zz_atleta', nombre: 'Atleta Prueba', rol: 'atleta', coachId: 'coach-1' }
  const suyo = atiendePara(atleta)
  const cliente = new ClienteViejo({ name: 'prueba-atleta', version: '1.0.0' })
  await cliente.connect(new TransporteViejo(URL_FALSA, { fetch: ((u: any, i: any) => suyo.fetch(new Request(u, i))) as any }))
  const nombres = (await cliente.listTools()).tools.map((t: any) => t.name)
  cierto(!nombres.includes('crear_plan') && nombres.includes('buscar_ejercicios'), 'el atleta ve SUS herramientas, no las del coach')
  await cliente.close()
  ok('cada petición arma el servidor de su dueño')
}

console.log(`\nTodo bien: ${n} grupos de pruebas del protocolo (${peticiones} peticiones)`)
