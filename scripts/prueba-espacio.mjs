/* Los videos no tienen límite total (22 dic 2026), solo el máximo por archivo: `node scripts/prueba-espacio.mjs`. Sin red.
   Quién pasa de 10 GB lo cuenta la base (`almacenamiento_de_coaches`) y solo se lo dice al dueño. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pesoDeVideo, avisoSiEsMuyGrande, TOPE_POR_ARCHIVO_MB } from '../src/lib/espacio.js';

const GB = 1e9;

/* ---- Cómo se escribe un peso ---- */
assert.equal(pesoDeVideo(0), '0 MB');
assert.equal(pesoDeVideo(350e6), '350 MB');
assert.equal(pesoDeVideo(3.5 * GB), '3.5 GB');
assert.equal(pesoDeVideo(10 * GB), '10 GB');

/* ---- Archivo demasiado grande para UNA subida ---- */
assert.equal(TOPE_POR_ARCHIVO_MB, 4800);
assert.equal(avisoSiEsMuyGrande(3.5 * GB), null, 'una clase de una hora en 1080p cabe');
assert.equal(avisoSiEsMuyGrande(4800 * 1048576), null, 'justo en el tope cabe');
assert.match(avisoSiEsMuyGrande(11 * GB), /pesa 11 GB y el máximo por archivo es 5 GB/, 'una hora en 4K no cabe: se dice qué hacer');
assert.match(avisoSiEsMuyGrande(11 * GB), /1080p/);

/* ---- Nadie se topa con un límite total ni ve cuánto ocupa ---- */
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const subida = lee('supabase/functions/r2-upload/index.ts');
assert.doesNotMatch(subida, /sin_espacio|espacio_del_coach'|No te alcanza/, 'la subida no revisa un límite total');
assert.match(subida, /limite: null/, 'las apps instaladas leen «espacio»: sin límite');
assert.match(subida, /TOPE_POR_ARCHIVO_BYTES = 4800 \* 1048576/, 'el máximo por archivo sigue');
assert.match(subida, /from\('medios_peso'\)\.insert/, 'el peso se sigue anotando: de ahí sale la lista del dueño');
for (const f of ['src/features/admin/MediaUpload.jsx', 'src/features/admin/ExercisesPanel.jsx', 'src/lib/api.js']) {
  assert.doesNotMatch(lee(f), /mi_espacio|leeMiEspacio|avisoSiNoCabe/, `${f}: el coach no ve su espacio`);
}

/* ---- «Almacenamiento» es solo del dueño ---- */
const panel = lee('src/features/admin/AdminApp.jsx');
assert.match(panel, /isMaster && !viendoComo \? \[\{ id: 'almacenamiento'/);
assert.match(panel, /tab === 'almacenamiento' && isMaster && !viendoComo/);

console.log('✓ espacio: todo bien');
