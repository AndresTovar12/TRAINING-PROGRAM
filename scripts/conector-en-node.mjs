/* EL CONECTOR DE IA, EN NODE (27 dic 2026). `supabase/functions/mcp` está escrito para Deno (`npm:`, `jsr:`, `Deno.env`). Para que sus pruebas corran con
   `npm run pruebas` (y en la revisión de GitHub, que no trae Deno), aquí se resuelven esas tres cosas y se arma el servidor de una persona con sus herramientas de
   verdad. No abre red: quien prueba da su base en memoria (`mcp-prueba-comun.ts`).

     const c = await conector({ rol: 'coach', db });
     c.herramientas.get('ver_atleta').def       lo que lee la IA (título, descripción, datos que pide)
     await c.llama('ver_atleta', { atleta: 'ana' })   lo que contesta */
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
const PIEZA = `data:text/javascript,${encodeURIComponent(`
  export class McpServer {
    constructor(quien, opciones) { this.quien = quien; this.instrucciones = opciones?.instructions ?? ''; this.herramientas = new Map(); }
    registerTool(nombre, def, fn) { if (this.herramientas.has(nombre)) throw new Error('repetida: ' + nombre); this.herramientas.set(nombre, { def, fn }); }
  }
  export const createMcpHandler = () => ({ fetch: async () => new Response(null, { status: 501 }) });
`)}`;

globalThis.Deno ??= { env: { get: (k) => ({ SUPABASE_URL: 'http://base.local', SUPABASE_ANON_KEY: 'publica' })[k] }, serve: () => {} };
registerHooks({
  resolve(cual, contexto, sigue) {
    if (cual.startsWith('npm:@modelcontextprotocol/server')) return { url: PIEZA, shortCircuit: true };
    const deAqui = { ...contexto, parentURL: pathToFileURL(path.join(raiz, 'package.json')).href };
    if (cual.startsWith('npm:zod')) return sigue('zod', deAqui);
    if (cual.startsWith('jsr:@supabase/supabase-js')) return sigue('@supabase/supabase-js', deAqui);
    return sigue(cual, contexto);
  },
});

/* Sin red: lo que el conector pide a otra función de la app (los planes comprados) contesta al momento que no hay, en vez de esperar una dirección que no existe. */
globalThis.fetch = async () => new Response('{}', { status: 503 });

const mcp = (archivo) => import(pathToFileURL(path.join(raiz, 'supabase/functions/mcp', archivo)).href);

/** El conector de una persona: `{ instrucciones, herramientas: Map(nombre → { def, fn }), llama(nombre, datos) }`. `quien`: lo que cambie de una cuenta de prueba. */
export async function conector(quien = {}) {
  const { servidorPara } = await mcp('servidor.ts');
  const persona = {
    id: 'persona-1', usuario: 'zz_prueba', nombre: 'Prueba', rol: 'coach', coachId: null, unidad: 'kg', genero: null, profesion: null, clienteId: null, token: 't', db: null, ...quien,
  };
  const s = servidorPara(persona);
  return {
    instrucciones: s.instrucciones, herramientas: s.herramientas,
    llama: async (nombre, datos = {}) => {
      const h = s.herramientas.get(nombre);
      if (!h) throw new Error(`no existe la herramienta ${nombre}`);
      const r = await h.fn(h.def.inputSchema ? h.def.inputSchema.parse(datos) : datos);
      return { ...r, datos: r.structuredContent ?? null, texto: r.content?.[0]?.text ?? '' };
    },
  };
}
export { mcp };
