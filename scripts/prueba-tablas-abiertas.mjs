/* NINGUNA TABLA NUEVA QUEDA ABIERTA A TODOS (26 dic 2026): `node scripts/prueba-tablas-abiertas.mjs`.
   Le pregunta a la base de verdad (con la llave pública, la que ya trae la página) qué tablas puede leer cualquiera. Si sale una que no está en PERMITIDAS, falla.
   La regla: una cuenta solo lee lo que puede ver en las pantallas de la app (docs/seguridad.md). Lo normal es cerrar la tabla, no agregarla aquí. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Tabla abierta a propósito → por qué. */
const PERMITIDAS = {
  ajustes_publicos: 'interruptores generales que la app lee antes de iniciar sesión (etapa, atletas gratis); el de los depósitos solo lo lee el dueño',
};

const flujo = readFileSync(path.resolve(import.meta.dirname, '../.github/workflows/ios-testflight.yml'), 'utf8');
const de = (n) => process.env[n] || flujo.match(new RegExp(`${n}: (\\S+)`))?.[1];
const url = de('VITE_SUPABASE_URL'); const llave = de('VITE_SUPABASE_ANON_KEY');
for (const [t, porque] of Object.entries(PERMITIDAS)) if (!porque || porque.length < 20) { console.error(`✗ ${t}: falta escribir por qué está abierta`); process.exit(1); }

const pregunta = async (permitidas) => {
  const r = await fetch(`${url}/rest/v1/rpc/tablas_abiertas`, { method: 'POST', headers: { apikey: llave, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_permitidas: permitidas }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Object.assign(new Error(`la base contestó ${r.status}: ${(await r.text()).slice(0, 200)}`), { contesto: r.status < 500 });
  return r.json();
};
let abiertas; let todas;
for (let i = 1; ; i++) {
  try { [abiertas, todas] = [await pregunta(Object.keys(PERMITIDAS)), await pregunta([])]; break; } catch (e) {
    if (!e.contesto && i < 3) { await new Promise((ok) => { setTimeout(ok, 3000 * i); }); continue; }
    if (!e.contesto && !process.env.CI) { console.log(`– sin internet: no se revisó (${e.message})`); process.exit(0); }
    console.error(`✗ No se pudo revisar la base: ${e.message}`); process.exit(1);
  }
}
const sobran = Object.keys(PERMITIDAS).filter((t) => !todas.includes(t));
if (abiertas.length) { console.error(`✗ Cualquiera puede leer: ${abiertas.join(', ')}. Ponle una regla que revise quién pregunta, o escríbela en PERMITIDAS con su porqué.`); process.exit(1); }
if (sobran.length) { console.error(`✗ Ya no están abiertas, quítalas de PERMITIDAS: ${sobran.join(', ')}`); process.exit(1); }
console.log(`✓ Ninguna tabla abierta fuera de la lista (${Object.keys(PERMITIDAS).length} a propósito)`);
