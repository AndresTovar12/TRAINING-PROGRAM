import { createPortal } from 'react-dom';
import { FolderInput, Trash2 } from 'lucide-react';
import { T, KP } from '@/lib/theme';
import { botonBlanco, botonPrincipal } from '@/features/misplanes/estilos';
import { Fijo } from '@/components/PantallaCompleta';

/**
 * La barra que sale abajo cuando hay cosas marcadas con «Seleccionar»: «Mover a…» y «Eliminar». Flota sobre
 * la pantalla (capa «ventana»: arriba de la lista; las ventanas que abre, como «Mover», se cuelgan después y quedan encima) y queda centrada en compu y en celular.
 */
export default function BarraDeSeleccion({ onMover, onEliminar }) {
  return createPortal(
    <Fijo capa="ventana"
      style={{
        left: 0, right: 0, bottom: 'calc(16px + var(--zona-abajo))', display: 'flex', justifyContent: 'center', padding: '0 12px', pointerEvents: 'none',
      }}
    >
      <div
        className="animate-fade-in"
        style={{
          pointerEvents: 'auto', display: 'flex', gap: 8, width: 'min(460px, 100%)', background: T.bg2,
          border: 'none', borderRadius: 18, padding: 8, boxShadow: KP.shPop,
        }}
      >
        <button type="button" onClick={onMover} style={{ ...botonPrincipal(false), flex: 1 }}>
          <FolderInput size={17} /> Mover a…
        </button>
        <button
          type="button" onClick={onEliminar}
          style={{ ...botonBlanco(), flex: 1, color: T.danger, background: KP.dangerSoft }}
        >
          <Trash2 size={16} /> Eliminar
        </button>
      </div>
    </Fijo>,
    document.body,
  );
}
