import { supabase } from '@/lib/supabase';

/** «Almacenamiento» (22 dic 2026): los coaches con más de 10 GB de videos, de mayor a menor: `[{ id, nombre, foto, videos, bytes }]`. La base solo se lo contesta al dueño. */
export async function leeAlmacenamiento() {
  const { data, error } = await supabase.rpc('almacenamiento_de_coaches');
  if (error) throw error;
  return data ?? [];
}
