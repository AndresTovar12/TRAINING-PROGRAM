import { useState } from 'react';
import { FONT, KP } from '@/lib/theme';
import { letraChica } from '@/features/inicio/estilos';
import DocumentoLegal from './DocumentoLegal';

/** «Al continuar, aceptas los Términos y condiciones y la Política de privacidad.» Va en toda pantalla donde se puede crear una cuenta. Los dos nombres se abren aquí mismo. */
export default function LineaLegal({ style }) {
  const [abierto, setAbierto] = useState(null);
  const liga = (cual, texto) => (
    <button type="button" onClick={() => setAbierto(cual)} style={{ display: 'inline', border: 'none', background: 'none', padding: '5px 0', margin: '-5px 0', color: KP.blue, fontFamily: FONT, fontSize: 'inherit', fontWeight: 700, lineHeight: 'inherit', cursor: 'pointer', touchAction: 'manipulation' }}>{texto}</button>
  );
  return (
    <>
      <p style={{ ...letraChica, color: KP.ink2, lineHeight: 1.45, ...style }}>Al continuar, aceptas los {liga('terminos', 'Términos y condiciones')} y la {liga('privacidad', 'Política de privacidad')}.</p>
      {abierto && <DocumentoLegal cual={abierto} onVolver={() => setAbierto(null)} />}
    </>
  );
}
