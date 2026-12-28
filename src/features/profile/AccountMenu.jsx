import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ChevronRight, LogOut, Sparkles, UserCog } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useModo } from '@/contexts/ModoContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { AVISO_ABRE_PERFIL } from '@/lib/abrePerfil';
import { usePedido, useRecorridoAbierto } from '@/lib/recorridosEstado';
import { senalaLaCuenta } from '@/lib/recorridos';
import { useRecorridoDePantalla } from '@/lib/useRecorridoDePantalla';
import { useCerrarSesion } from '@/lib/useCerrarSesion';
import { FONT, KP, oficioCorto } from '@/lib/theme';
import { Fijo } from '@/components/PantallaCompleta';
import { Segmentado } from '@/components/ui';

const ProfileScreen = lazy(() => import('@/features/profile/ProfileScreen'));

/** El botón de la cuenta (la foto, arriba a la derecha) y su menú, en el panel del coach y en la app del atleta. */
export default function AccountMenu({ perfil, onPerfil }) {
  const { profile, user, isAdmin } = useAuth();
  // Con cosas por subir (sin conexión), antes de salir se dice que no se pierden (ver `useCerrarSesion`).
  const signOut = useCerrarSesion();
  const { t } = usePalabras();
  const { modo, conModos, cambia } = useModo();
  const enPanel = isAdmin && modo === 'coach';
  const [open, setOpen] = useState(false);
  // Si quien lo monta manda `onPerfil`, Mi perfil se abre desde fuera también (el panel del coach). Si no, lo lleva el menú solo, como siempre.
  const [perfilLocal, setPerfilLocal] = useState(false);
  const profileOpen = onPerfil ? perfil : perfilLocal;
  const setProfileOpen = onPerfil || setPerfilLocal;
  const ref = useRef(null);
  // «Conecta tu Apple Watch en Mi perfil → Dispositivos» desde cualquier pantalla (`lib/abrePerfil.js`): abre Mi perfil en esa sección.
  const abreEn = useRef(setProfileOpen);
  useEffect(() => { abreEn.current = setProfileOpen; });
  useEffect(() => {
    const alAviso = (e) => abreEn.current(e.detail?.seccion || true);
    window.addEventListener(AVISO_ABRE_PERFIL, alAviso);
    // Al regresar de dar permiso en Garmin (`?garmin=conectado` o `?garmin=error`, ver la función `garmin`): Mi perfil → Dispositivos, que dice cómo salió.
    const garmin = new URLSearchParams(window.location.search).get('garmin');
    if (garmin) {
      try { sessionStorage.setItem('tl:garmin', garmin); } catch { /* sin almacenamiento: solo no sale el aviso */ }
      window.history.replaceState(null, '', window.location.pathname);
      abreEn.current('dispositivos');
    }
    return () => window.removeEventListener(AVISO_ABRE_PERFIL, alAviso);
  }, []);

  /* El botón es fijo arriba a la derecha: al bajar por la página se quedaba ENCIMA de los ▶ de las sesiones y de las filas de ejercicios y los tapaba (auditoría p33).
     Ahora se esconde cuando se baja y vuelve al subir (o al estar arriba), como la barra del navegador. Con el menú abierto no se esconde. */
  const [escondido, setEscondido] = useState(false);
  useEffect(() => {
    let previo = window.scrollY;
    const alMover = () => {
      const y = window.scrollY;
      if (y < 60) setEscondido(false);
      else if (y > previo + 6) setEscondido(true);
      else if (y < previo - 6) setEscondido(false);
      previo = y;
    };
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, []);
  // Mientras corre el recorrido del Inicio, que termina en este botón, se queda a la vista.
  const enRecorrido = senalaLaCuenta(useRecorridoAbierto());
  const seEsconde = escondido && !open && !enRecorrido;

  useEffect(() => {
    // Lo que se toca en un recorrido no es «afuera»: el de esta cuenta señala los renglones del menú.
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('[data-recorrido-guiado]')) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  /* EL RECORRIDO «TU CUENTA» (27 dic 2026): al tocar la foto. Pedido desde Mi perfil → Recorridos, abre el menú. */
  const elSuyo = enPanel ? 'cuenta-coach' : 'cuenta-atleta';
  const recorrido = useRecorridoDePantalla([elSuyo], { activo: open });
  const pedido = usePedido();
  const [atendido, setAtendido] = useState(null);
  if (pedido?.id === elSuyo && pedido.vez !== atendido) { setAtendido(pedido.vez); setOpen(true); }

  const name = profile?.full_name || profile?.username || user?.email || 'Cuenta';
  const iniciales = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'U';
  const grande = true; // desde el paso 6 (coach en el teléfono) también el coach: cae sobre su banda azul
  const avatar = profile?.avatar_url;

  return (
    <>
    <Fijo capa="barra" ref={ref} style={{ top: 'calc(16px + var(--zona-arriba) + var(--aviso-vista, 0px))', right: 16, fontFamily: FONT, opacity: seEsconde ? 0 : 1, pointerEvents: seEsconde ? 'none' : 'auto', transform: seEsconde ? 'translateY(-8px)' : 'none', transition: 'opacity .18s, transform .18s' }}>
      {/* REESTRUCTURA VISUAL (15 oct 2026): las iniciales en un cuadro azul claro de 52 px, como en las capturas de Andrés. Al atleta le
          queda a la altura del saludo de Home; al coach en el teléfono, sobre su banda azul. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Cuenta"
        aria-expanded={open}
        data-recorrido="perfil"
        className="kp-press"
        style={{
          width: grande ? 52 : 42, height: grande ? 52 : 42, borderRadius: grande ? 16 : 13, overflow: 'hidden', border: 'none',
          background: KP.blueSoft, cursor: 'pointer', display: 'grid', placeItems: 'center',
          fontWeight: 800, color: KP.blue, fontSize: grande ? 17 : 15, padding: 0, boxShadow: '0 4px 14px rgba(30,64,224,0.12)',
          marginTop: grande ? 6 : 0,
        }}
      >
        {avatar ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : iniciales}
      </button>
      {open && (
        <div
          className="animate-fade-in"
          style={{
            position: 'absolute', top: grande ? 66 : 50, right: 0, width: 288, maxWidth: 'calc(100vw - 32px)', background: KP.surface,
            borderRadius: 20, padding: 8, boxShadow: KP.shPop,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px 12px' }}>
            <div style={{
              width: 44, height: 44, borderRadius: 14, overflow: 'hidden', flexShrink: 0, background: KP.blueSoft,
              display: 'grid', placeItems: 'center', color: KP.blue, fontWeight: 800, fontSize: 15,
            }}
            >
              {avatar ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : iniciales}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: KP.ink, fontSize: 15.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
              <div style={{ fontSize: 13, color: KP.ink2, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {profile?.username ? `@${profile.username} · ` : ''}{enPanel ? (oficioCorto(profile?.profesion)?.toLowerCase() || 'coach') : t('atleta')}
              </div>
            </div>
          </div>
          {/* MODO COACH Y MODO ATLETA (27 dic 2026): la misma cuenta crea y entrena. Un atleta no lo ve. */}
          {conModos && (
            <div data-recorrido="modo" style={{ padding: '0 4px 10px' }}>
              <Segmentado
                etiqueta="Modo de la app" valor={modo} opciones={[{ valor: 'coach', texto: 'Coach' }, { valor: 'atleta', texto: 'Atleta' }]}
                onCambio={(m) => { if (m === modo) return; setOpen(false); cambia(m); }}
              />
            </div>
          )}
          {[
            { id: 'mi-perfil', texto: 'Mi perfil', Icono: UserCog, accion: () => setProfileOpen(true), puesta: true },
            /* Atajo a "Conectar con IA", que vive en Mi perfil. Andrés: "a los atletas no les pusiste cómo conectarse";
               al fondo de Mi perfil no se encontraba. Abre Mi perfil justo ahí. */
            { id: 'conectar-ia', texto: 'Conectar con IA', Icono: Sparkles, accion: () => setProfileOpen('ia') },
          ].map(({ id, texto, Icono, accion, puesta }) => (
            <button
              key={texto} type="button" data-recorrido={id} onClick={() => { accion(); setOpen(false); }} className="kp-press"
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 12px', marginBottom: 2,
                borderRadius: 14, border: 'none', background: puesta ? KP.blueSoft : 'transparent', cursor: 'pointer',
                fontFamily: FONT, fontSize: 15.5, fontWeight: 600, color: puesta ? KP.blue : KP.ink, textAlign: 'left',
              }}
            >
              <Icono size={18} color={puesta ? KP.blue : KP.ink} /> <span style={{ flex: 1 }}>{texto}</span> <ChevronRight size={16} color={KP.ink3} />
            </button>
          ))}
          <button
            type="button"
            onClick={signOut}
            className="kp-press"
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 12px',
              borderRadius: 14, border: 'none', background: 'transparent', cursor: 'pointer',
              fontFamily: FONT, fontSize: 15.5, fontWeight: 600, color: KP.danger, textAlign: 'left',
            }}
          >
            <LogOut size={18} /> Cerrar sesión
          </button>
        </div>
      )}
    </Fijo>
    {recorrido.elemento}
    {profileOpen && <Suspense fallback={null}><ProfileScreen enfoque={typeof profileOpen === 'string' ? profileOpen : null} onClose={() => setProfileOpen(false)} /></Suspense>}
    </>
  );
}
