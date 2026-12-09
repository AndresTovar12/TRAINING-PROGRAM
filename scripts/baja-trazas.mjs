/* BAJA LAS TRAZAS DEL GPS NUEVAS (8 dic 2026): `node scripts/baja-trazas.mjs`.
   Del bucket privado `trazas` (`<cuenta>/<entreno>.json.gz`, ver `src/lib/trazaGpsApi.js`) a `scripts/trazas/reales/<cuenta>/<entreno>.json`, ya sin comprimir.
   Solo las que no están ya bajadas. Luego `node scripts/prueba-ruta.mjs` las reproduce y dice, por cada una, pausas en falso, tiempo contado, distancia y
   cuánto brinca el GPS.
   Necesita en `.env`: VITE_SUPABASE_URL (ya está) y SUPABASE_SERVICE_ROLE_KEY (la llave de servicio: Supabase → Project Settings → API). Solo el dueño la tiene.
   La carpeta `scripts/trazas/reales/` está en `.gitignore`: son datos de personas y NUNCA van al repositorio. Se borran solas del bucket a los 90 días. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createClient } from '@supabase/supabase-js';

const raiz = new URL('../', import.meta.url);
const env = Object.fromEntries((existsSync(new URL('.env', raiz)) ? readFileSync(new URL('.env', raiz), 'utf8') : '').split('\n')
  .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map(([, k, v]) => [k, v.replace(/^['"]|['"]$/g, '')]));
const url = process.env.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !llave) {
  console.error('Falta SUPABASE_SERVICE_ROLE_KEY en .env (Supabase → Project Settings → API → service_role). git no sube .env.');
  process.exit(1);
}
const bd = createClient(url, llave, { auth: { persistSession: false } });
const BUCKET = 'trazas';
const destino = new URL('./trazas/reales/', import.meta.url);

/** Todo lo de una carpeta del bucket, de 1000 en 1000. */
async function lista(carpeta) {
  const todo = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await bd.storage.from(BUCKET).list(carpeta, { limit: 1000, offset: desde, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    todo.push(...(data ?? []));
    if (!data || data.length < 1000) return todo;
  }
}

let nuevas = 0;
let ya = 0;
for (const cuenta of (await lista('')).filter((x) => !x.id)) {
  for (const archivo of (await lista(cuenta.name)).filter((x) => x.id && x.name.endsWith('.json.gz'))) {
    const local = new URL(`${cuenta.name}/${archivo.name.replace(/\.gz$/, '')}`, destino);
    if (existsSync(local)) { ya += 1; continue; }
    const { data, error } = await bd.storage.from(BUCKET).download(`${cuenta.name}/${archivo.name}`);
    if (error) { console.error(`no se pudo bajar ${cuenta.name}/${archivo.name}: ${error.message}`); continue; }
    const traza = JSON.parse(gunzipSync(Buffer.from(await data.arrayBuffer())).toString('utf8'));
    mkdirSync(new URL(`${cuenta.name}/`, destino), { recursive: true });
    writeFileSync(local, JSON.stringify(traza));
    nuevas += 1;
    console.log(`  ${cuenta.name.slice(0, 8)}…/${archivo.name}: ${traza.deporte}, ${traza.filas?.length ?? 0} puntos, ${traza.eventos?.length ?? 0} avisos del sensor`);
  }
}
console.log(`baja-trazas: ${nuevas} nuevas, ${ya} ya estaban (en scripts/trazas/reales/)`);
