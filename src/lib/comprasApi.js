import { supabase } from '@/lib/supabase';

/* LOS PLANES QUE EL ATLETA COMPRÓ, contra la Edge Function `programa-comprado`.

   El plan publicado de un coach solo lo puede leer su coach (la base lo impide). El atleta lo pide a esta función, que corre en el servidor y le devuelve su programa YA
   RECORTADO a la ventana que le toca (lo ya entrenado, hoy y un mes adelante; del resto, solo nombres). Ver `lib/ventana.js` y el diseño de monetización.

   Una compra devuelta es: { compra_id, estado, tipo, inicio, titulo, chat, tecnica, ventana_semanas, vendedor, programa }, y `programa` = { title, data, cursorInicial, resumen }
   (null mientras un personalizado no se entrega). Solo trae las compras de QUIEN ENTRÓ: quien ve la app de otra persona («Ver como») no recibe nada. */
export async function leeMisCompras() {
  /* Antes de despertar a la función (que tarda lo suyo la primera vez), se pregunta a la base —rápido— si esta persona tiene alguna compra viva. Casi nadie la tiene todavía:
     que todos abran la app esperando a una función que va a contestar «nada» no vale la pena.
     De paso se sabe cuáles guardó (`guardada_en`, 13 dic 2026): esas no salen en su semana. Y, para «Tus programas» (14 dic 2026), lo que paga, por dónde y si ya la canceló. */
  const { data: sesion } = await supabase.auth.getSession();
  const uid = sesion?.session?.user?.id;
  if (!uid) return [];
  const { data: vivas, error: errVivas } = await supabase.from('compras').select('id, guardada_en, cancelada_en, canal, precio_mxn')
    .eq('atleta_id', uid).in('estado', ['activa', 'gracia', 'vencida', 'por_armar']);
  if (errVivas) throw errVivas;
  if (!vivas?.length) return [];
  const { data, error } = await supabase.functions.invoke('programa-comprado', { body: {} });
  if (error) throw error;
  const deLaBase = new Map(vivas.map((c) => [c.id, c]));
  return (Array.isArray(data?.compras) ? data.compras : []).map((c) => {
    const b = deLaBase.get(c.compra_id);
    return { ...c, guardada_en: b?.guardada_en ?? null, cancelada_en: b?.cancelada_en ?? null, canal: b?.canal ?? null, precio: b?.precio_mxn ?? null };
  });
}

/** Guarda una compra (deja de salir en Home, Entrenar, el reloj y «Tu programa») o la regresa. Solo la suya: lo cuida la base (`guarda_compra`). */
export async function guardaCompra(compraId, guardar) {
  const { error } = await supabase.rpc('guarda_compra', { p_compra: compraId, p_guardar: guardar });
  if (error) throw new Error(error.code === '42501' ? error.message : 'No se pudo guardar. Revisa tu internet e inténtalo otra vez.');
}
