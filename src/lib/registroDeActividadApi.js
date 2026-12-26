import { supabase } from '@/lib/supabase';

export const RENGLONES = 50;

/** El registro, de lo más nuevo a lo más viejo, de 50 en 50 (`antesDe`: el id del último que ya se ve). La base solo se lo enseña al dueño. */
export async function leeActividad(antesDe = null) {
  let q = supabase.from('registro_de_actividad').select('id, creado_en, quien, quien_nombre, accion, a_quien, a_quien_nombre, desde, herramienta, resultado, detalle')
    .order('id', { ascending: false }).limit(RENGLONES);
  if (antesDe) q = q.lt('id', antesDe);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}
