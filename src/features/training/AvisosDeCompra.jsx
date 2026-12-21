import { useState } from 'react';
import { WifiOff } from 'lucide-react';
import { Grupo, Fila, IconoDeFila } from '@/components/ui';
import PlanesPorRenovar from '@/features/training/PlanesPorRenovar';
import { useConCobros } from '@/lib/etapa';

/* LO QUE PASA CON UN PLAN DE LA VITRINA CUANDO NO ESTÁ AL DÍA (auditoría p9 y p10, 26 oct 2026): se dice, no desaparece sin una palabra.
     · la lista NO CARGÓ (sin señal, servidor caído…) → «No pudimos cargar tus planes» y «Reintentar»;
     · uno que se paga y venció o no se pudo cobrar → `PlanesPorRenovar`, solo en la web y a quien le tocan los cobros (`lib/etapa.js`).
   `porAtender`: [{ id, titulo, estado, vendedor, slug }] (lo arma `PlanContext`); `fallo`: si la lista no bajó; `reintenta`: vuelve a pedirla. */

export default function AvisosDeCompra({ porAtender = [], fallo = false, reintenta }) {
  const conCobros = useConCobros();
  const [reintentando, setReintentando] = useState(false);

  async function vuelve() {
    setReintentando(true);
    try { await reintenta?.(); } finally { setReintentando(false); }
  }

  return (
    <>
      {fallo && (
        <Grupo>
          <Fila
            izquierda={<IconoDeFila><WifiOff size={18} /></IconoDeFila>} texto="No pudimos cargar tus planes" detalle="Revisa tu conexión e inténtalo otra vez."
            valor={reintentando ? 'Cargando…' : 'Reintentar'} onClick={reintentando ? undefined : vuelve}
          />
        </Grupo>
      )}
      {conCobros && porAtender.length > 0 && <PlanesPorRenovar planes={porAtender} />}
    </>
  );
}
