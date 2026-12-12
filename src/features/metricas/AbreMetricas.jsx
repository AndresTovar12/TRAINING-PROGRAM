import { Component, Suspense, lazy } from 'react';
import { ChevronLeft } from 'lucide-react';
import HojaFlotante from '@/components/HojaFlotante';
import { FONT, KP, LT, UI } from '@/lib/theme';

/* Abre «Entrenos y métricas» de un atleta SIN meterla al paquete principal: las gráficas, los lectores de archivos y las pantallas pesan, y casi nadie las abre en cada
   sesión. Se bajan al primer toque. Si la descarga falla (sin señal), se dice con claridad y el resto de la app sigue como estaba. */

const MetricasDelAtleta = lazy(() => import('./MetricasDelAtleta'));

class Limite extends Component {
  state = { fallo: false };

  static getDerivedStateFromError() { return { fallo: true }; }

  componentDidCatch(error) { console.error('Las métricas no se pudieron abrir', error); }

  render() {
    if (!this.state.fallo) return this.props.children;
    const { enPagina, volverA, onCerrar } = this.props;
    const texto = (
      <div role="alert" style={{ padding: '28px 6px', color: LT.text2, fontSize: 15, fontWeight: 600, lineHeight: 1.5, fontFamily: FONT }}>
        No se pudieron abrir los entrenos y las métricas. Revisa tu conexión y vuelve a intentarlo.
      </div>
    );
    if (!enPagina) return <HojaFlotante titulo="Entrenos y métricas" onCerrar={onCerrar}>{texto}</HojaFlotante>;
    return (
      <div>
        <button type="button" onClick={onCerrar} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 46, padding: '0 18px 0 14px', borderRadius: UI.rBoton, border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 700, background: UI.relleno, color: KP.ink }}>
          <ChevronLeft size={17} />{volverA}
        </button>
        {texto}
      </div>
    );
  }
}

/** Las mismas propiedades que `MetricasDelAtleta` (ahí se explican): `atleta`, `esAtleta`, `abrirEn`, `plan`, `enPagina`, `onCerrar`. */
export default function AbreMetricas({ atleta, esAtleta = false, abrirEn = null, plan = null, enPagina = false, onCerrar }) {
  return (
    <Limite onCerrar={onCerrar} enPagina={enPagina} volverA={atleta.full_name || atleta.username || 'Volver'}>
      <Suspense fallback={null}>
        <MetricasDelAtleta atleta={atleta} esAtleta={esAtleta} abrirEn={abrirEn} plan={plan} enPagina={enPagina} onCerrar={onCerrar} />
      </Suspense>
    </Limite>
  );
}
