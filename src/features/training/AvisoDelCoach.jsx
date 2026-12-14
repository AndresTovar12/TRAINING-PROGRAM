import BotonEntendido from '@/components/BotonEntendido';
import { FONT, KP } from '@/lib/theme';

/** «Tu coach movió tu plan», con el detalle y su «Entendido». Lo escribió el coach dentro del puntero (`aviso`). */
export default function AvisoDelCoach({ aviso, onEntendido, etiqueta }) {
  if (!aviso?.texto) return null;
  return (
    <div style={{ margin: '12px 18px 0', background: KP.blueSoft, borderRadius: 16, padding: '13px 15px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontFamily: FONT }}>
      <div style={{ flex: '1 1 180px', minWidth: 0 }}>
        {etiqueta && <div style={{ fontSize: 12.5, fontWeight: 700, color: KP.ink2 }}>{etiqueta}</div>}
        <div style={{ fontSize: 14.5, fontWeight: 800, color: KP.ink, lineHeight: 1.3 }}>{aviso.texto}</div>
        {aviso.detalle && <div style={{ fontSize: 13.5, fontWeight: 600, color: KP.ink2, marginTop: 2 }}>{aviso.detalle}</div>}
      </div>
      {onEntendido && <BotonEntendido color={KP.blue} style={{ marginLeft: 'auto' }} onClick={onEntendido} />}
    </div>
  );
}
