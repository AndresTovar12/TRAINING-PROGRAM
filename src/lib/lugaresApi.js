import { supabase } from '@/lib/supabase';

/* LUGARES PARA AGREGAR ATLETAS, contra la base (14 oct 2026; ver `lib/limiteDeAtletas.js`). */

/** Los lugares de quien pregunta: `{ limite, usados, libres, ilimitado }`. Con `profesionalId` solo contesta si quien pregunta es el dueño. */
export async function lugaresDe(profesionalId = null) {
  const { data, error } = await supabase.rpc('lugares_de', profesionalId ? { p: profesionalId } : {});
  if (error) throw error;
  return data;
}

/** Los paquetes de lugares que se pueden comprar (los activos, del más chico al más grande). */
export async function paquetesDeLugares() {
  const { data, error } = await supabase.from('paquetes_de_lugares').select('*').eq('activo', true).order('orden').order('atletas_total');
  if (error) throw error;
  return data ?? [];
}

/** Cuántos atletas gratis recibe cada profesional nuevo (ajuste del dueño). */
export async function atletasGratisDeFabrica() {
  const { data, error } = await supabase.from('ajustes_publicos').select('valor').eq('clave', 'atletas_gratis').maybeSingle();
  if (error) throw error;
  const n = Number(data?.valor);
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

/* ---------- Solo el dueño (la base se lo exige a cada una) ---------- */

/** Todos los paquetes, también los apagados. */
export async function todosLosPaquetes() {
  const { data, error } = await supabase.from('paquetes_de_lugares').select('*').order('orden').order('atletas_total');
  if (error) throw error;
  return data ?? [];
}

/** Crea o cambia un paquete. Sin `id` crea uno nuevo. */
export async function guardaPaquete(paquete) {
  const fila = {
    nombre: String(paquete.nombre ?? '').trim(),
    atletas_total: Math.round(Number(paquete.atletas_total)),
    precio_mxn: Number(paquete.precio_mxn),
    activo: paquete.activo !== false,
    orden: Math.round(Number(paquete.orden ?? 0)),
  };
  if (!fila.nombre) throw new Error('Ponle un nombre al paquete.');
  if (!(fila.atletas_total > 0)) throw new Error('Los atletas del paquete tienen que ser más de cero.');
  if (!(fila.precio_mxn >= 0)) throw new Error('El precio no puede ser negativo.');
  const q = paquete.id
    ? supabase.from('paquetes_de_lugares').update(fila).eq('id', paquete.id)
    : supabase.from('paquetes_de_lugares').insert(fila);
  const { data, error } = await q.select('*').single();
  if (error) throw error;
  return data;
}

export async function borraPaquete(id) {
  const { error } = await supabase.from('paquetes_de_lugares').delete().eq('id', id);
  if (error) throw error;
}

/** Cambia un ajuste del dueño (`atletas_gratis`, `etapa`, `envios_spei`). Con la `etapa` la base mueve sola `ventas_abiertas` y deja `compra_apple` apagado. */
export async function guardaAjuste(clave, valor) {
  const { error } = await supabase.from('ajustes_publicos').upsert({ clave, valor, actualizado_en: new Date().toISOString() });
  if (error) throw error;
}

/** Los ajustes de dinero en una sola lectura. `etapa`: 'gratis' (también si no se ha elegido), 'probar' o 'abierto'. */
export async function ajustesDeMonetizacion() {
  const { data, error } = await supabase.from('ajustes_publicos').select('clave, valor').in('clave', ['atletas_gratis', 'etapa', 'envios_spei']);
  if (error) throw error;
  const porClave = Object.fromEntries((data ?? []).map((f) => [f.clave, f.valor]));
  return {
    atletas_gratis: Number(porClave.atletas_gratis ?? 5),
    etapa: ['probar', 'abierto'].includes(porClave.etapa) ? porClave.etapa : 'gratis',
    envios_spei: porClave.envios_spei === true,
  };
}

/** Los poderes de un profesional tal como nacen. */
const DE_FABRICA = { limite_atletas: null, comision_especial: null, vitrina_suspendida: false };

/** Los poderes de un profesional. La base solo contesta al dueño y a ese mismo profesional; sin fila, son los de fábrica. */
export async function leePoderes(profesionalId) {
  const { data, error } = await supabase.from('poderes_del_profesional').select('limite_atletas, comision_especial, vitrina_suspendida').eq('profesional_id', profesionalId).maybeSingle();
  if (error) throw error;
  return data ?? DE_FABRICA;
}

/**
 * Los tres poderes que solo tiene el dueño sobre un profesional:
 *  - `limite_atletas`: `null` = el de fábrica, `-1` = sin tope, un número = ese tope.
 *  - `comision_especial`: `null` = la normal de la app, un número = ese porcentaje.
 *  - `vitrina_suspendida`: la tienda del profesional deja de verse y de vender.
 * No van en el perfil porque sus atletas pueden leerlo (26 dic 2026). La base revisa que quien guarda sea el dueño.
 */
export async function guardaPoderes(profesionalId, parche) {
  const permitido = {};
  for (const k of Object.keys(DE_FABRICA)) if (k in parche) permitido[k] = parche[k];
  const { data, error } = await supabase.rpc('guarda_poderes', { p_profesional: profesionalId, p_parche: permitido });
  if (error) throw error;
  return data;
}
