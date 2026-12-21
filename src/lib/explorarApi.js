import { supabase } from '@/lib/supabase';
import { enLaApp } from '@/lib/nativo';

/** Los coaches de Explorar con sus planes (ver `lib/explorar.js` y `docs/sql/2026-12-21-version-1-todo-gratis.sql`): los gratis; con precio, solo en la web y si la «Etapa» lo deja. */
export async function leeExplorar() {
  const { data, error } = await supabase.rpc('explorar_vitrina', __SIN_COBROS__ || enLaApp() ? {} : { p_con_precio: true });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}
