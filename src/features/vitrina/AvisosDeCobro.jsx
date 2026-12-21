import { useEffect, useState } from 'react';
import { KP } from '@/lib/theme';
import { cobrosDeMiCuenta } from '@/lib/miDineroApi';

/* LO QUE UN COACH TIENE QUE SABER PARA COBRAR, arriba de Mi vitrina. Solo en la web y solo cuando le tocan los cobros (`useConCobros`); no entra en las dos apps
   (`FUERA_DE_LAS_APPS` en vite.config.js).
   Sin su cuenta de cobro lista, el plan sale «Publicado» pero nadie lo puede comprar ni aparece en Explorar, y nadie se lo decía (auditoría p50).
   `null` = todavía no se sabe (o no se pudo leer): en ese caso no se asusta a nadie. */
export default function AvisosDeCobro({ hayPublicados }) {
  const [cuentaLista, setCuentaLista] = useState(null);
  useEffect(() => {
    let vivo = true;
    cobrosDeMiCuenta().then((r) => { if (vivo) setCuentaLista(!!(r?.cuenta?.onboarding_completo && r?.cuenta?.cobros_ok && r?.cuenta?.depositos_ok)); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  if (cuentaLista !== false || !hayPublicados) return null;
  return (
    <div role="status" style={{ padding: '10px 14px', borderRadius: 12, background: KP.amberSoft, color: KP.amber, fontSize: 14, fontWeight: 700, lineHeight: 1.4 }}>
      Tus planes con precio están publicados, pero todavía nadie puede comprarlos ni aparecen en Explorar: falta conectar tu cuenta de cobro. Búscala en Mi perfil → Mis ganancias.
    </div>
  );
}
