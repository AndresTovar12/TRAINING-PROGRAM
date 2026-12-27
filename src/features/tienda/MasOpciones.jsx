import { useEffect, useRef, useState } from 'react';
import { Ban, Ellipsis, Flag } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { FONT, KP, UI } from '@/lib/theme';
import { reportaVitrina } from '@/lib/tiendaApi';
import { bloqueaPerfil } from '@/lib/bloqueosApi';
import { useConfirmacion } from '@/components/Confirmacion';
import { useAviso } from '@/components/AvisoPasajero';
import PantallaCompleta from '@/components/PantallaCompleta';

/* LOS TRES PUNTOS de la página de un coach y de un plan, DENTRO de la app (26 dic 2026, encargo App Store, punto 3; regla 1.2 de Apple). Junto a «Compartir» y con su estilo.
   Con `slug` es un plan: «Reportar plan». Sin él, un coach: «Reportar perfil» y «Bloquear perfil». No sale cuando el coach mira lo suyo. En la web pública no se dibuja. */
export default function MasOpciones({ usuario, nombre, slug = null, claro = false, alBloquear }) {
  const { profile } = useAuth();
  const pregunta = useConfirmacion();
  const { avisa } = useAviso();
  const boton = useRef(null);
  const [sitio, setSitio] = useState(null); // { arriba, derecha } con el menú abierto
  const [ocupado, setOcupado] = useState(false);
  const cierra = () => { setSitio(null); boton.current?.focus({ preventScroll: true }); };
  if (String(profile?.username ?? '').toLowerCase() === String(usuario ?? '').toLowerCase()) return null;

  const abre = () => {
    const r = boton.current.getBoundingClientRect();
    setSitio({ arriba: r.bottom + 6, derecha: Math.max(14, document.documentElement.clientWidth - r.right) });
  };
  async function hace(opciones, accion, listo) {
    setSitio(null);
    if (!await pregunta({ cancelar: 'Cancelar', peligro: true, ...opciones })) return;
    setOcupado(true);
    try { await accion(); setOcupado(false); listo(); } catch (e) { setOcupado(false); avisa(e.message); }
  }
  const reporta = () => hace(slug
    ? { titulo: `¿Reportar el plan ${nombre}?`, detalle: 'Revisaremos este plan. El coach no recibirá ninguna notificación.', confirmar: 'Reportar' }
    : { titulo: `¿Reportar el perfil de ${nombre}?`, detalle: 'Revisaremos este perfil. El coach no recibirá ninguna notificación.', confirmar: 'Reportar' },
  () => reportaVitrina(usuario, slug), () => avisa('Reporte enviado'));
  const bloquea = () => hace(
    { titulo: `¿Bloquear a ${nombre}?`, detalle: 'Su perfil y sus planes dejarán de aparecer en Explorar. Puedes desbloquearlo en cualquier momento.', confirmar: 'Bloquear' },
    () => bloqueaPerfil(usuario), () => { avisa('Perfil bloqueado'); alBloquear?.(); },
  );

  return (
    <>
      <button
        ref={boton} type="button" onClick={abre} disabled={ocupado} aria-label="Más opciones" aria-haspopup="menu" aria-expanded={!!sitio} className="kp-press"
        style={{ width: 44, height: 44, borderRadius: 14, border: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center', background: claro ? 'rgba(255,255,255,0.88)' : UI.relleno, color: KP.ink, fontFamily: FONT }}
      >
        <Ellipsis size={21} />
      </button>
      {sitio && (
        <Menu sitio={sitio} onCerrar={cierra}>
          <Opcion texto={slug ? 'Reportar plan' : 'Reportar perfil'} Icono={Flag} onClick={reporta} />
          {!slug && <Opcion texto="Bloquear perfil" Icono={Ban} rojo onClick={bloquea} />}
        </Menu>
      )}
    </>
  );
}

function Menu({ sitio, onCerrar, children }) {
  const caja = useRef(null);
  useEffect(() => { caja.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true }); }, []);
  const tecla = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onCerrar(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const xs = [...caja.current.querySelectorAll('[role="menuitem"]')];
    xs[(xs.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : xs.length - 1)) % xs.length]?.focus();
  };
  return (
    <PantallaCompleta capa="ventana" zonas="ninguna" enPortal onKeyDown={tecla} onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }} style={{ background: 'rgba(17,19,24,0.18)' }}>
      {/* estilo-ok: el menú flota sobre la foto; la sombra lo separa */}
      <div ref={caja} role="menu" aria-label="Más opciones" className="menu-de-puntos" style={{ position: 'absolute', top: sitio.arriba, right: sitio.derecha, width: 216, background: UI.tarjeta, borderRadius: 16, boxShadow: '0 14px 40px rgba(17,19,24,0.28)', overflow: 'hidden' }}>
        {children}
      </div>
      <style>{`
        .menu-de-puntos { transform-origin: 92% 0; animation: menu-de-puntos .2s cubic-bezier(.23,1,.32,1); }
        .menu-de-puntos > button + button { border-top: 1px solid ${UI.hilo} !important; }
        @keyframes menu-de-puntos { from { opacity: 0; transform: scale(.92); } }
        @media (prefers-reduced-motion: reduce) { .menu-de-puntos { animation: none; } }
      `}</style>
    </PantallaCompleta>
  );
}

function Opcion({ texto, Icono, rojo = false, onClick }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minHeight: 50, padding: '0 16px', border: 'none', background: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 15.5, fontWeight: 600, color: rojo ? KP.danger : KP.ink, textAlign: 'left' }}>
      {texto}<Icono size={18} />
    </button>
  );
}
