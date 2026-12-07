import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/* LAS FILAS DE `vinculo_incluye` DE UN ATLETA (7 dic 2026, ronda 2): qué incluye con cada profesional (chat y técnica). Las lee el atleta (o quien
   mira como atleta) y su coach principal (la base lo deja: RLS). Se leen UNA vez por atleta y se guardan: la cámara de técnica sale en cada sesión y no
   hay que preguntar cada vez. Mientras cargan devuelve `null` (las reglas de `lib/incluye.js` lo tratan como «como siempre»). Si falla la lectura, `[]`. */
const guardadas = new Map(); // atletaId -> Promise<filas>

function leeFilas(atletaId) {
  if (!guardadas.has(atletaId)) {
    const promesa = supabase.from('vinculo_incluye').select('atleta_id, profesional_id, chat, tecnica, origen').eq('atleta_id', atletaId)
      .then(({ data, error }) => (error ? [] : data ?? []), () => []);
    guardadas.set(atletaId, promesa);
  }
  return guardadas.get(atletaId);
}

/** Olvida lo guardado (después de cambiar lo que incluye un atleta desde su perfil). */
export const olvidaIncluye = (atletaId) => { if (atletaId) guardadas.delete(atletaId); else guardadas.clear(); };

export function useIncluyeDelAtleta(atletaId) {
  const [estado, setEstado] = useState({ atletaId: null, filas: null });
  useEffect(() => {
    if (!atletaId) return undefined;
    let vivo = true;
    leeFilas(atletaId).then((filas) => { if (vivo) setEstado({ atletaId, filas }); });
    return () => { vivo = false; };
  }, [atletaId]);
  return estado.atletaId === atletaId ? estado.filas : null;
}
