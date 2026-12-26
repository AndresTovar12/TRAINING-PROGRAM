// «Registro de actividad»: cómo se lee cada renglón, y que ninguna herramienta del conector que cambia algo se quede sin su frase.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { CONOCIDAS, detalleDeActividad, fraseDeActividad } from '../src/lib/registroDeActividad.js';

process.env.TZ = 'America/Mexico_City';
const r = (x) => ({ quien: 'a', quien_nombre: 'Andrés', a_quien: 'm', a_quien_nombre: 'Mariane', desde: 'conector', resultado: 'bien', creado_en: '2026-12-26T16:40:00Z', ...x });
assert.equal(fraseDeActividad(r({ accion: 'restablecer_contrasena' })), 'Andrés restableció la contraseña de Mariane');
assert.match(detalleDeActividad(r({})), /^Desde el conector · 26 dic( 2026)?, 10:40$/);
assert.match(detalleDeActividad(r({ resultado: 'fallo', desde: 'web' })), /^Desde la web · .* · No se completó$/);
assert.equal(fraseDeActividad(r({ accion: 'cambiar_de_coach', detalle: 'Luis' })), 'Andrés pasó a Mariane con Luis');
assert.equal(fraseDeActividad(r({ accion: 'cambiar_de_coach', detalle: 'Sin coach' })), 'Andrés dejó sin coach a Mariane');
assert.equal(fraseDeActividad(r({ accion: 'cambiar_de_coach', a_quien: 'a', a_quien_nombre: 'Andrés', detalle: 'Luis' })), 'Andrés cambió de coach: ahora es Luis');
assert.equal(fraseDeActividad(r({ accion: 'conector', herramienta: 'editar_dia' })), 'Andrés cambió un día del plan de Mariane');
assert.equal(fraseDeActividad(r({ accion: 'conector', herramienta: 'crear_carpeta', a_quien: null, a_quien_nombre: null })), 'Andrés creó una carpeta');
assert.equal(fraseDeActividad(r({ accion: 'conector', herramienta: 'algo_nuevo', detalle: 'Algo nuevo' })), 'Andrés usó "Algo nuevo" con Mariane');
assert.equal(fraseDeActividad(r({ accion: 'conector', herramienta: 'crear_plan', detalle: 'Crear el plan de un atleta', resultado: 'fallo' })), 'Andrés intentó "Crear el plan de un atleta" para Mariane');
assert.equal(fraseDeActividad(r({ accion: 'eliminar_cuenta', quien_nombre: null, a_quien_nombre: null })), 'Alguien eliminó la cuenta de una persona');

const mcp = new URL('../supabase/functions/mcp/', import.meta.url);
const cambian = readdirSync(mcp).filter((f) => f.endsWith('.ts')).flatMap((f) => readFileSync(new URL(f, mcp), 'utf8').split(/registerTool\('/).slice(1)
  .filter((t) => !/annotations: SOLO_LEER/.test(t.split('seguro(')[0])).map((t) => t.split("'")[0]));
assert.ok(cambian.length > 40);
assert.deepEqual(cambian.filter((h) => !CONOCIDAS.herramientas.includes(h)), [], 'herramientas sin frase en src/lib/registroDeActividad.js');
const sql = readFileSync(new URL('../docs/sql/2026-12-26-seguridad.sql', import.meta.url), 'utf8');
for (const a of ['activar_cuenta', 'desactivar_cuenta', 'hacer_coach', 'quitar_coach', 'cambiar_de_coach']) assert.ok(sql.includes(`'${a}'`) && CONOCIDAS.acciones.includes(a), a);
console.log('✓ registro de actividad');
