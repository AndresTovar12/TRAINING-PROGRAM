import { entregaArchivo } from '@/lib/entregaArchivo';
import { tokenDeAhora } from '@/lib/api';
import { permisoDeAppleGuardado } from '@/lib/permisoDeApple';

/* LO QUE UNA PERSONA PUEDE HACER CON SU CUENTA (15 oct 2026): ver qué se llevaría borrarla, descargar sus datos y eliminarla. Ver `supabase/functions/mi-cuenta`. */

async function llama(cuerpo) {
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mi-cuenta`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${await tokenDeAhora()}` },
    body: JSON.stringify(cuerpo),
  }).catch(() => null);
  if (!res) throw new Error('No se pudo conectar. Revisa tu internet e inténtalo de nuevo.');
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(datos?.error || 'No se pudo completar. Inténtalo de nuevo.'), { codigo: datos?.codigo });
  return datos;
}

/** Qué pasaría al borrarla: `{ es_coach, es_dueno, tiene_contrasena, atletas, membresias_activas, compradores_activos }`. */
export const resumenDeMiCuenta = () => llama({ accion: 'resumen' });

/** Todos los datos de la cuenta, como un objeto (para guardarlo en un archivo). */
export const misDatos = () => llama({ accion: 'exportar' });

/** Borra la cuenta DEFINITIVAMENTE. `confirmacion` debe ser «ELIMINAR»; `contrasena` si la cuenta tiene una. */
export const eliminaMiCuenta = async ({ confirmacion, contrasena }) => { await permisoDeAppleGuardado(); return llama({ accion: 'eliminar', confirmacion, contrasena }); };

/** Entró con Apple o Google y tiene menos de 13 años (26 dic 2026): la cuenta que acababa de nacer se elimina. Solo sirve con un registro sin terminar; si ya está armada contesta `CUENTA_LISTA`. */
export const cancelaMiRegistro = async () => { await permisoDeAppleGuardado(); return llama({ accion: 'cancelar_registro' }); };

/** Entrega un objeto como archivo `.json` (sin pasar por ningún servidor): se baja en la web y se comparte en la app del iPhone. */
export const descargaComoArchivo = (objeto, nombre) => entregaArchivo(new Blob([JSON.stringify(objeto, null, 2)], { type: 'application/json' }), nombre);
