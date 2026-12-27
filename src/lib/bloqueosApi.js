import { supabase } from '@/lib/supabase';

/* PERFILES BLOQUEADOS EN EXPLORAR (26 dic 2026, encargo App Store, punto 3; `docs/app-store.md`). El filtro lo hace la base (`explorar_vitrina`). Quién bloqueó a quién no se
   puede leer: la tabla está cerrada y solo se entra por estas tres funciones, cada quien a lo suyo. */
async function llama(funcion, datos) {
  const { data, error } = await supabase.rpc(funcion, datos);
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'No se pudo completar. Inténtalo de nuevo.');
  return data;
}

export const bloqueaPerfil = (usuario) => llama('bloquear_perfil', { p_usuario: usuario });
export const desbloqueaPerfil = (usuario) => llama('desbloquear_perfil', { p_usuario: usuario });
/** `[{ usuario, nombre, foto, profesion }]`, el más reciente primero. */
export const misPerfilesBloqueados = async () => (await llama('mis_perfiles_bloqueados')) ?? [];
