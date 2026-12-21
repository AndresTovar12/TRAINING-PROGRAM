import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { enLaApp } from '@/lib/nativo';

/* ¿ESTA PERSONA VE PRECIOS? (versión 1, con todo gratis; 21 dic 2026). Ver `docs/version-1-todo-gratis.md`.

   En la WEB manda la «Etapa» del dueño (Monetización): «Todo gratis» · «Probar cobros» (solo las cuentas zz_) · «Cobros abiertos». Lo contesta la base (`cobros_para_mi`).
   En las DOS APPS la respuesta es siempre no y ni se pregunta: se arman con `VITE_SIN_COBROS=1`, que además deja fuera las pantallas de pago (`vite.config.js`). */

const siempreGratis = () => __SIN_COBROS__ || enLaApp();

const leidas = new Map(); // por cuenta (o 'nadie'), para no preguntar en cada pantalla
export function leeCobrosParaMi(uid = null) {
  if (siempreGratis()) return Promise.resolve(false);
  const clave = uid ?? 'nadie';
  if (!leidas.has(clave)) {
    leidas.set(clave, supabase.rpc('cobros_para_mi').then(({ data, error }) => {
      if (error) { leidas.delete(clave); return false; }
      return data === true;
    }));
  }
  return leidas.get(clave);
}

/** `true` solo en la web y si a quien mira le tocan los precios. Mientras se sabe, `false`: primero gratis, nunca un precio de más. */
export function useConCobros() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [con, setCon] = useState(false);
  useEffect(() => {
    let vivo = true;
    leeCobrosParaMi(uid).then((v) => { if (vivo) setCon(v); }).catch(() => {});
    return () => { vivo = false; };
  }, [uid]);
  return con;
}
