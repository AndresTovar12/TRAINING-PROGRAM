import { useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import HojaFlotante from '@/components/HojaFlotante';
import { Grupo, Fila, IconoDeFila } from '@/components/ui';
import { LT, FONT } from '@/lib/theme';

/* LOS PLANES QUE SE PAGAN Y NO ESTÁN AL DÍA: vencido → «Tu membresía venció» y «Renovar» (abre la página de quien lo vende); en gracia → «No pudimos cobrar tu renovación» y «Ver».
   Solo en la web y a quien le tocan los cobros (lo decide `AvisosDeCompra`); no entra en las dos apps (`FUERA_DE_LAS_APPS` en vite.config.js). */

const CAJA = { textAlign: 'center', padding: '28px 12px', fontFamily: FONT };

function HojaDeRenovar({ compra, onCerrar }) {
  const v = compra.vendedor;
  const quien = v?.nombre || v?.usuario || 'tu entrenador';
  const enGracia = compra.estado === 'gracia';
  const liga = v?.usuario ? `/@${v.usuario}${compra.slug ? `/${compra.slug}` : ''}` : null;
  return (
    <HojaFlotante titulo={compra.titulo} subtitulo={`de ${quien}`} onCerrar={onCerrar}>
      <div style={CAJA}>
        <div style={{ fontSize: 17, fontWeight: 800, color: LT.text }}>{enGracia ? 'No pudimos cobrar tu renovación' : 'Tu membresía venció'}</div>
        <div style={{ fontSize: 14.5, fontWeight: 600, color: LT.text2, lineHeight: 1.5, margin: '8px auto 0', maxWidth: 320 }}>
          {enGracia
            ? 'Revisa que tu tarjeta tenga fondos. Si el pago sigue sin pasar, tu membresía vence y dejas de ver el plan. Lo que ya anotaste se queda.'
            : `Para volver a ver tu plan, renuévalo desde la página de ${quien}. Lo que ya anotaste se queda.`}
        </div>
        {liga && (
          <a
            href={liga}
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: 50, marginTop: 18, padding: '0 22px', borderRadius: 16, background: LT.blue, color: '#fff', fontWeight: 700, fontSize: 16, textDecoration: 'none' }}
          >
            {enGracia ? 'Ver el plan' : 'Renovar'}
          </a>
        )}
      </div>
    </HojaFlotante>
  );
}

export default function PlanesPorRenovar({ planes }) {
  const [abierta, setAbierta] = useState(null);
  return (
    <>
      <Grupo>
        {planes.map((c) => (
          <Fila
            key={c.id} izquierda={<IconoDeFila>{c.estado === 'gracia' ? <AlertCircle size={18} /> : <RefreshCw size={18} />}</IconoDeFila>} texto={c.titulo}
            detalle={c.estado === 'gracia' ? 'No pudimos cobrar tu renovación' : 'Tu membresía venció'}
            valor={c.estado === 'gracia' ? 'Ver' : 'Renovar'} onClick={() => setAbierta(c)}
          />
        ))}
      </Grupo>
      {abierta && <HojaDeRenovar compra={abierta} onCerrar={() => setAbierta(null)} />}
    </>
  );
}
