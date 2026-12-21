import { falla, llama } from '@/lib/compraApi';

/* COMPRAR CON APPLE en el iPhone (función `apple`). VERSIÓN 2: hoy no entra en ninguna de las dos apps (`FUERA_DE_LAS_APPS` en vite.config.js). */

/** Pide la firma al servidor, abre la hoja de Apple y confirma. Devuelve el id de la compra, o null si la persona la cerró. */
export async function compraConApple({ usuario, slug }) {
  const { status, datos } = await llama('apple', { accion: 'firmar', usuario, slug });
  if (status !== 200 || !datos?.datos) throw falla(status, datos, 'La compra con Apple no está disponible.');
  const { CompraApple } = await import('@/lib/compraAppleNativa');
  const r = await CompraApple.comprar({ producto: datos.producto, datos: datos.datos, cuenta: datos.cuenta });
  if (r?.cancelada) return null;
  if (r?.pendiente) throw Object.assign(new Error('Tu compra está esperando aprobación. Te avisamos cuando esté lista.'), { codigo: 'pendiente' });
  const c = await llama('apple', { accion: 'confirmar', compra_id: datos.compra_id, transaccion: r.transaccion });
  if (c.status !== 200 || !c.datos?.ok) throw falla(c.status, c.datos, 'Apple no confirmó la compra. Si se te cobró, escríbenos.');
  return datos.compra_id;
}

/** «Restaurar compras»: las membresías vigentes de este Apple ID se ponen al día en la cuenta. Devuelve cuántas. */
export async function restauraComprasDeApple() {
  const { CompraApple } = await import('@/lib/compraAppleNativa');
  const r = await CompraApple.restaurar();
  const { status, datos } = await llama('apple', { accion: 'restaurar', transacciones: r?.transacciones ?? [] });
  if (status !== 200 || !datos?.ok) throw falla(status, datos, 'No se pudieron restaurar tus compras. Inténtalo otra vez.');
  return datos.restauradas ?? 0;
}
