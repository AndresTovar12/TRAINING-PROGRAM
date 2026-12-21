import { useEffect, useState } from 'react';
import { KP, UI } from '@/lib/theme';
import { leeAjuste } from '@/lib/compraApi';
import { compraConApple } from '@/lib/compraConApple';
import { Boton } from '@/components/ui';
import { pesosMXN } from './PrecioYCompra';

/* «COMPRAR CON APPLE» en la página de un plan, dentro del iPhone (26 nov 2026, dibujo app-s4). VERSIÓN 2: hoy no entra en ninguna de las dos apps
   (`FUERA_DE_LAS_APPS` en vite.config.js). Solo sale con el ajuste `compra_apple` prendido. */
export default function BotonDeApple({ plan, usuario, slug, alComprada, alFallar }) {
  const [conApple, setConApple] = useState(false);
  const [comprando, setComprando] = useState(false);
  useEffect(() => {
    let vivo = true;
    leeAjuste('compra_apple').then((v) => { if (vivo) setConApple(v); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  if (!conApple || plan.ventas === false) return null;
  async function compra() {
    setComprando(true);
    alFallar?.(null);
    try {
      const id = await compraConApple({ usuario, slug });
      if (id) alComprada?.({ id, titulo: plan.titulo, coach: plan.coach?.nombre, precio: plan.precio });
    } catch (e) { alFallar?.(e.message); }
    setComprando(false);
  }
  return ( // estilo-ok: botón con borde (dibujo app-s4: nada de azul lleno para comprar con Apple)
    <Boton tipo="secundario" cargando={comprando} onClick={compra} estilo={{ background: UI.tarjeta, border: `1.5px solid ${KP.lineHi}`, boxShadow: 'none', padding: '0 18px' }}>
      {plan.tipo === 'membresia' ? 'Suscribirme con Apple' : 'Comprar con Apple'}
    </Boton>
  );
}

/** Lo de arriba de «¿Cuándo empiezas?» después de pagar con Apple. */
export const CabezaDeCompra = ({ comprada }) => (
  <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6 }}>
    <h1 style={{ margin: '8px 0 0', fontSize: 32, fontWeight: 800, letterSpacing: -0.7 }}>Compra confirmada</h1>
    <div style={{ fontSize: 17, fontWeight: 600, color: KP.ink2 }}>{[comprada.titulo, comprada.coach].filter(Boolean).join(' · ')}</div>
    <div style={{ fontSize: 15.5, fontWeight: 500, color: KP.ink2 }}>Pagaste {pesosMXN(comprada.precio)} con Apple. Apple te manda el recibo.</div>
  </div>
);
