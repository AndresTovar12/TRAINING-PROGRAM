import { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { useIsDesktop } from '@/lib/useViewport';
import { useArrastreDeHoja } from '@/lib/arrastreDeHoja';
import { FONT, KP, LT, UI } from '@/lib/theme';
import PantallaCompleta from '@/components/PantallaCompleta';

/**
 * La hoja blanca que sube desde abajo (14 dic 2026): «Ajustar mi plan» y «Cambiar de día». En la computadora sale al centro. Se cierra con «Cerrar», tocando fuera, con Escape o
 * bajándola con el dedo desde la rayita. `titulo` y `detalle`: el encabezado. `cerrar`: lo que dice el botón de salir («Volver» dentro de una pregunta, para que no se confunda
 * con «Cancelar membresía»).
 */
export default function HojaDeAbajo({ titulo, detalle, cerrar = 'Cerrar', onCerrar, children }) {
  const compu = useIsDesktop();
  const hojaRef = useRef(null);
  const veloRef = useRef(null);
  const { zona } = useArrastreDeHoja({ hojaRef, veloRef, alCerrar: onCerrar, curva: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  const cierra = useRef(onCerrar);
  useEffect(() => { cierra.current = onCerrar; });
  // Escape cierra solo esta hoja, no también la ventana desde la que se abrió (que escucha la misma tecla).
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); cierra.current?.(); } };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, []);
  return (
    <PantallaCompleta
      capa="lista" zonas="ninguna" quieta enPortal
      style={{ display: 'flex', alignItems: compu ? 'center' : 'flex-end', justifyContent: 'center', padding: compu ? 24 : 0, fontFamily: FONT }}
    >
      <div ref={veloRef} onClick={onCerrar} className="animate-fade-in" style={{ position: 'absolute', inset: 0, background: 'rgba(17,19,24,0.4)' }} />
      <div
        ref={hojaRef} role="dialog" aria-modal="true" aria-label={titulo} className={compu ? 'animate-fade-in' : 'animate-sheet'}
        style={{
          position: 'relative', width: '100%', maxWidth: compu ? 440 : 560, maxHeight: '88svh', display: 'flex', flexDirection: 'column', boxSizing: 'border-box',
          background: UI.tarjeta, color: KP.ink, borderRadius: compu ? 24 : '26px 26px 0 0', boxShadow: KP.shPop, paddingBottom: compu ? 12 : 'calc(10px + var(--zona-abajo))',
        }}
      >
        <div {...(compu ? null : zona)} style={{ flexShrink: 0, padding: compu ? '20px 18px 0' : '10px 18px 0', touchAction: compu ? undefined : 'none' }}>
          {!compu && <div aria-hidden="true" style={{ width: 38, height: 5, borderRadius: 3, background: '#D5D9E2', margin: '0 auto 14px' }} />}
          <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800, letterSpacing: -0.3, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{titulo}</h2>
          {detalle && <p style={{ margin: '3px 0 0', fontSize: 13.5, fontWeight: 500, color: LT.text2 }}>{detalle}</p>}
        </div>
        <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', minHeight: 0, padding: '0 18px 12px' }}>{children}</div>
        <button
          type="button" onClick={onCerrar}
          style={{ flexShrink: 0, height: 48, margin: '0 18px', border: 'none', background: 'transparent', color: LT.text2, fontFamily: FONT, fontSize: 15.5, fontWeight: 700, cursor: 'pointer', touchAction: 'manipulation' }}
        >
          {cerrar}
        </button>
      </div>
    </PantallaCompleta>
  );
}

const TONOS = { azul: [KP.blueSoft, KP.blue], ambar: ['#FFF1E0', '#B35A00'], gris: ['#F0F1F4', '#4B5160'], rojo: [KP.dangerSoft, KP.danger] };

/** Un renglón de la hoja: ícono en su cuadro de color, qué hace y una línea de detalle. `separado`: con aire arriba, para un grupo aparte. */
export function FilaDeHoja({ icono: Icono, tono = 'azul', texto, detalle, onClick, deshabilitada = false, separado = false }) {
  const [fondo, color] = TONOS[tono];
  return (
    <button
      type="button" onClick={onClick} disabled={deshabilitada} className="ui-fila-hoja"
      style={{
        display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 60, padding: '8px 4px', marginTop: separado ? 8 : 0, border: 'none', background: 'transparent',
        textAlign: 'left', fontFamily: FONT, color: KP.ink, cursor: deshabilitada ? 'default' : 'pointer', opacity: deshabilitada ? 0.5 : 1, touchAction: 'manipulation',
      }}
    >
      {Icono && <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 13, flexShrink: 0, display: 'grid', placeItems: 'center', background: fondo, color }}><Icono size={19} strokeWidth={2.4} /></span>}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 16, fontWeight: 700 }}>{texto}</span>
        {detalle && <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, color: LT.text2, marginTop: 1 }}>{detalle}</span>}
      </span>
      <ChevronRight size={17} color="#B4BAC6" strokeWidth={2.4} aria-hidden="true" style={{ flexShrink: 0 }} />
    </button>
  );
}
