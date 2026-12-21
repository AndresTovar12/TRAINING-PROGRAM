import { CalendarDays, Check } from 'lucide-react';
import { FONT, KP, UI } from '@/lib/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useIsDesktop } from '@/lib/useViewport';
import { diaLargo } from '@/lib/entradaAlPlan';
import { URL_APP_STORE, INSIGNIA_APP_STORE } from '@/lib/appStore';
import { Boton } from '@/components/ui';
import { Marco } from './PiezasDeTienda';

/* «DESCARGA LA APP» y las piezas que comparten «Empezar gratis» (`EmpezarGratis`) y «Compra confirmada» (`CompraLista`). */

const Palomita = () => (
  <div style={{ width: 84, height: 84, borderRadius: 26, background: KP.mintSoft, color: KP.mint, display: 'grid', placeItems: 'center', margin: '0 auto' }}><Check size={42} strokeWidth={3} /></div>
);
export const Encabezado = ({ titulo, detalle, nota, palomita = false }) => (
  <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 8, margin: '8px 0 6px' }}>
    {palomita && <Palomita />}
    <h1 style={{ margin: '10px 0 0', fontSize: 32, fontWeight: 800, letterSpacing: -0.7 }}>{titulo}</h1>
    {detalle && <div style={{ fontSize: 17, fontWeight: 600, color: KP.ink2 }}>{detalle}</div>}
    {nota && <div style={{ fontSize: 15.5, fontWeight: 500, color: KP.ink2 }}>{nota}</div>}
  </div>
);
export const Tarjeta = ({ children, estilo }) => <div style={{ background: UI.tarjeta, borderRadius: 22, boxShadow: UI.sombraGrupo, padding: 20, display: 'flex', flexDirection: 'column', gap: 12, ...estilo }}>{children}</div>;

/** Cómo entra a la app quien está aquí: con Apple, con Google o con su usuario. */
export function conQueEntraA(user, profile) {
  const proveedor = user?.app_metadata?.provider;
  if (proveedor === 'apple') return 'Entra con Apple, igual que aquí. Tu plan ya está ahí.';
  if (proveedor === 'google') return 'Entra con Google, igual que aquí. Tu plan ya está ahí.';
  return `Entra con tu usuario${profile?.username ? ` @${profile.username}` : ''}. Tu plan ya está ahí.`;
}

/** Descarga la app (y en la compu, «Seguir en la web»). */
export default function Descarga({ entrada, conQueEntra, alSeguirEnLaWeb }) {
  const esCompu = useIsDesktop();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Encabezado palomita titulo="Descarga la app" detalle="Ahí entrenas tu plan día a día." />
      {entrada?.inicio && (
        <Tarjeta estilo={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
          <span style={{ width: 46, height: 46, borderRadius: 14, background: KP.blueSoft, color: KP.blue, display: 'grid', placeItems: 'center' }}><CalendarDays size={22} /></span>
          <span><span style={{ display: 'block', fontSize: 17, fontWeight: 700 }}>Empiezas el {diaLargo(entrada.inicio)}</span>{entrada.total > 1 && <span style={{ display: 'block', fontSize: 15, fontWeight: 500, color: KP.ink2 }}>Semana {entrada.semana} de {entrada.total}</span>}</span>
        </Tarjeta>
      )}
      <Tarjeta estilo={{ alignItems: 'center', textAlign: 'center', padding: '26px 20px' }}>
        <a href={URL_APP_STORE} target="_blank" rel="noreferrer" aria-label="Descárgalo en el App Store">
          <img src={INSIGNIA_APP_STORE} alt="Descárgalo en el App Store" style={{ height: 56, display: 'block' }} />
        </a>
        <div style={{ fontSize: 16, fontWeight: 500, color: KP.ink2, lineHeight: 1.5 }}>{conQueEntra}</div>
      </Tarjeta>
      {esCompu && <Boton tipo="secundario" ancho onClick={alSeguirEnLaWeb}>Seguir en la web</Boton>}
    </div>
  );
}

/* La misma «Descarga la app», sin cambiarle nada, para el atleta que acaba de crear su cuenta en la página web (7 dic 2026). Sale UNA vez: después de la
   bienvenida, al tocar «Ir a mi app» (ver `PrimeraDescarga` en App.jsx). En la compu «Seguir en la web» la cierra. */
export function DescargaLaApp({ alSeguirEnLaWeb }) {
  const { user, profile } = useAuth();
  const conQueEntra = conQueEntraA(user, profile);
  return <Marco ancho={560}><div style={{ fontFamily: FONT, color: KP.ink }}><Descarga entrada={null} conQueEntra={conQueEntra} alSeguirEnLaWeb={alSeguirEnLaWeb} /></div></Marco>;
}
