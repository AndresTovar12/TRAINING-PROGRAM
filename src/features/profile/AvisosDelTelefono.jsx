import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { preparaAvisos } from '@/lib/avisosPush';

/* AVISOS DEL TELÉFONO (1 dic 2026): con la sesión de un atleta en la app de iPhone, pide el permiso de notificaciones (una vez) y guarda este teléfono para que
   el servidor le avise cuando su entrenador le asigna o le cambia el plan (`lib/avisosPush.js`). En la web no hace nada. No dibuja nada.
   Espera 3 s después de abrir: el permiso no sale encima del arranque. */
export default function AvisosDelTelefono() {
  const { session } = useAuth();
  const uid = session?.user?.id ?? null;
  useEffect(() => {
    if (!uid) return undefined;
    const t = setTimeout(() => { preparaAvisos(); }, 3000);
    return () => clearTimeout(t);
  }, [uid]);
  return null;
}
