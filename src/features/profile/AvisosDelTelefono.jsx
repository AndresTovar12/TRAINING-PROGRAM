import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { alTocarUnAviso, preparaAvisos } from '@/lib/avisosPush';

/* AVISOS DEL TELÉFONO (1 dic 2026): con la sesión de un atleta en la app de iPhone, pide el permiso de notificaciones (una vez) y guarda este teléfono para que
   el servidor le avise cuando su entrenador le asigna o le cambia el plan (`lib/avisosPush.js`). En la web no hace nada. No dibuja nada.
   También la monta el panel del dueño (22 dic 2026), que abre «Almacenamiento» con `alTocar(datos)`, lo que trae la notificación que tocó.
   Espera 3 s después de abrir: el permiso no sale encima del arranque.
   `pide={false}` (un profesional que no sigue el plan de nadie, 27 dic 2026): no pregunta nada; si el permiso ya estaba dado, guarda este teléfono. */
export default function AvisosDelTelefono({ alTocar = null, pide = true }) {
  const { session } = useAuth();
  const uid = session?.user?.id ?? null;
  useEffect(() => {
    if (!uid) return undefined;
    const t = setTimeout(() => { preparaAvisos({ pide }); }, 3000);
    return () => clearTimeout(t);
  }, [uid, pide]);
  const toca = useRef(alTocar);
  useEffect(() => { toca.current = alTocar; });
  const escucha = !!alTocar;
  useEffect(() => (escucha ? alTocarUnAviso((datos) => toca.current?.(datos)) : undefined), [escucha]);
  return null;
}
