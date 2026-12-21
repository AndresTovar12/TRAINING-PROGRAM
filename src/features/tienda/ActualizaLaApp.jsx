import { ChevronLeft, Download } from 'lucide-react';
import { FONT, KP, UI } from '@/lib/theme';
import { URL_APP_STORE } from '@/lib/appStore';
import { Boton } from '@/components/ui';

/* «ACTUALIZA LA APP PARA ABRIR ESTE PLAN» (21 dic 2026, tablero «Actualiza la app»): sale en la app si alguien abre un plan con precio. Esta versión no trae cobros. */
export default function ActualizaLaApp({ alVolver }) {
  return (
    <div style={{ minHeight: '100svh', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', background: UI.fondo, fontFamily: FONT, color: KP.ink, padding: 'calc(14px + var(--zona-arriba)) 18px calc(28px + var(--zona-abajo))' }}>
      <button type="button" onClick={alVolver} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 10, border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: FONT, fontSize: 16, fontWeight: 700, color: KP.ink }}>
        <span style={{ width: 38, height: 38, borderRadius: 19, background: UI.relleno, display: 'grid', placeItems: 'center' }}><ChevronLeft size={19} /></span>Atrás
      </button>
      <div style={{ margin: 'auto', width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center', paddingBottom: 90 }}>
        <span style={{ width: 72, height: 72, borderRadius: 22, background: KP.blueSoft, color: KP.blue, display: 'grid', placeItems: 'center' }}><Download size={32} /></span>
        <h1 style={{ margin: 0, fontSize: 23, fontWeight: 800, lineHeight: 1.25 }}>Actualiza la app para abrir este plan</h1>
        <p style={{ margin: '0 0 6px', fontSize: 15.5, fontWeight: 500, color: KP.ink2, lineHeight: 1.45 }}>Necesita la versión más nueva de Training Lab.</p>
        <Boton ancho onClick={() => window.open(URL_APP_STORE, '_blank')}>Actualizar</Boton>
      </div>
    </div>
  );
}
