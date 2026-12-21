import { useState } from 'react';
import { Flag } from 'lucide-react';
import { FONT, KP } from '@/lib/theme';
import { reportaVitrina } from '@/lib/tiendaApi';
import { useConfirmacion } from '@/components/Confirmacion';
import { useAviso } from '@/components/AvisoPasajero';

/* «REPORTAR» en la página de un plan y en la de un coach, dentro de la app (21 dic 2026). Apple lo pide donde se ve lo que publican otras personas (regla 1.2).
   Mismo camino que en Mensajes: se confirma, le llega al dueño y el coach no se entera. `slug`: el plan; sin él, el coach. */
export default function Reportar({ usuario, slug = null }) {
  const pregunta = useConfirmacion();
  const { avisa } = useAviso();
  const [mandando, setMandando] = useState(false);
  async function reporta() {
    const va = await pregunta({ titulo: slug ? '¿Reportar este plan?' : '¿Reportar a este coach?', detalle: 'Lo revisa el administrador de Training Lab. El coach no se entera.', confirmar: 'Reportar', peligro: true });
    if (!va) return;
    setMandando(true);
    try { await reportaVitrina(usuario, slug); avisa('Reporte enviado. Gracias por avisar.'); } catch (e) { avisa(e.message); }
    setMandando(false);
  }
  return (
    <button type="button" onClick={reporta} disabled={mandando} style={{ alignSelf: 'center', display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 44, padding: '0 16px', border: 'none', background: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 14.5, fontWeight: 600, color: KP.ink2 }}>
      <Flag size={15} /> Reportar
    </button>
  );
}
