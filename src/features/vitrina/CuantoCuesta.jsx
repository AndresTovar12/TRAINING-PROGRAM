import { Globe, Smartphone } from 'lucide-react';
import { FONT, KP, UI } from '@/lib/theme';
import { Segmentado } from '@/components/ui';
import { TIPOS_DE_VENTA, esBiblioteca, esSuelto, precioMinimoDe, tipoDeCobroDe } from '@/lib/vitrinaApi';

/* «CUÁNTO CUESTA» de la ficha de un plan: cómo se cobra y el precio. Solo en la web y solo cuando al coach le tocan los cobros (`useConCobros`); no entra en las dos apps
   (`FUERA_DE_LAS_APPS` en vite.config.js). `f`: la ficha; `pon(campos)` la cambia. */
export default function CuantoCuesta({ f, pon }) {
  return (
    <>
      <div style={{ fontSize: 17, fontWeight: 800, color: KP.ink, margin: '8px 2px -4px' }}>Cuánto cuesta</div>
      <div style={{ background: UI.tarjeta, borderRadius: UI.rGrupo, boxShadow: UI.sombraGrupo, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!esSuelto(f.contenido) && !esBiblioteca(f.contenido) && (
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: KP.ink2, marginBottom: 8 }}>Cómo se cobra</div>
            <Segmentado etiqueta="Cómo se cobra" valor={f.tipo} onCambio={(v) => pon({ tipo: v })} opciones={TIPOS_DE_VENTA.map((o) => ({ valor: o.id, texto: o.nombre }))} />
          </div>
        )}
        <label style={{ display: 'block' }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: KP.ink2 }}>{tipoDeCobroDe(f.contenido, f.tipo) === 'pago_unico' ? 'Precio' : 'Precio al mes'}</span>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontSize: 32, fontWeight: 800, color: KP.blue }}>$</span>
            <input
              value={f.precio_mxn} inputMode="numeric" placeholder={String(precioMinimoDe(f.contenido))} aria-label="Precio en pesos"
              style={{ width: '100%', boxSizing: 'border-box', border: 'none', outline: 'none', background: 'transparent', fontFamily: FONT, color: KP.ink, flex: 1, minWidth: 0, fontSize: 34, fontWeight: 800, fontVariantNumeric: 'tabular-nums', padding: 0 }}
              onChange={(e) => pon({ precio_mxn: e.target.value.replace(/\D/g, '') })}
            />
            <span style={{ fontSize: 14, fontWeight: 600, color: KP.ink2 }}>MXN</span>
          </span>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 500, color: KP.ink2, marginTop: 2 }}>Mínimo ${precioMinimoDe(f.contenido)}</span>
        </label>
        <div style={{ display: 'flex', gap: 12, borderTop: `1px solid ${UI.hilo}`, paddingTop: 12 }}>
          <span style={{ display: 'flex', gap: 4, color: KP.ink2, paddingTop: 2 }}><Globe size={16} /><Smartphone size={16} /></span>
          <span><span style={{ display: 'block', fontSize: 15.5, fontWeight: 700, color: KP.ink }}>Mismo precio en todos lados</span><span style={{ display: 'block', fontSize: 14, fontWeight: 500, color: KP.ink2, lineHeight: 1.4 }}>Con Apple te llega menos y más tarde. Lo ves en Mis ganancias.</span></span>
        </div>
      </div>
    </>
  );
}
