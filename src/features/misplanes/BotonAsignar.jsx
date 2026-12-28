import { Send } from 'lucide-react';
import { T, FONT, KP } from '@/lib/theme';
import { botonBlanco } from '@/features/misplanes/estilos';

/* «ASIGNAR» JUNTO A «GUARDADO» (27 dic 2026): en el editor de un plan y en el de un workout, cuando se abrieron desde Mis planes y ya no hay nada sin guardar. Guardar sigue
   igual: no abre ninguna ventana. En la compu va en la barra, al lado de «Guardado»; en el teléfono no cabe ahí, así que va en una franja justo debajo. */
export function BotonAsignar({ onClick }) {
  return <button type="button" onClick={onClick} data-recorrido="asignar-guardado" style={{ ...botonBlanco(true), minHeight: 40, padding: '0 15px', flexShrink: 0 }}><Send size={15} /> Asignar</button>;
}

export function FranjaAsignar({ onClick }) {
  return (
    <div role="status" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px 8px 16px', background: KP.surface, borderBottom: `1px solid ${T.border}`, fontFamily: FONT }}>
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: T.text2 }}>Guardado en Mis planes</span>
      <BotonAsignar onClick={onClick} />
    </div>
  );
}
