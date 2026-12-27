import { useState, useRef, useEffect, useCallback, lazy, Suspense } from 'react';
import { ChevronRight, Dumbbell, Loader2, Lock, LogOut, Sparkles, UserCog, RefreshCw } from 'lucide-react';
import { useNewVersion } from '@/lib/useNewVersion';
import { useEsperaDeArranque } from '@/lib/useEsperaDeArranque';
import { useAuth } from '@/contexts/AuthContext';
import { enLaApp } from '@/lib/nativo';
import { hayPrimeraDescarga, olvidaPrimeraDescarga } from '@/lib/primeraDescarga';
import { invitacionParaVolver, reclamarInvitacion, volverConInvitacion } from '@/lib/api';
import { cargaPosters } from '@/lib/posters';
import { AppStateProvider } from '@/contexts/AppStateContext';
import { PalabrasProvider, usePalabras } from '@/contexts/PalabrasContext';
import { AVISO_ABRE_PERFIL } from '@/lib/abrePerfil';
import { useRecorridoAbierto } from '@/lib/recorridoDelHome';
import SincronizaReloj from '@/features/profile/SincronizaReloj';
import AvisosDelTelefono from '@/features/profile/AvisosDelTelefono';
import ConectaRelojGlobal from '@/features/reloj/ConectaRelojGlobal';
import { RecibeDelReloj, SinPlanAlReloj } from '@/features/reloj/RelojSinTelefono';
import { PlanProvider } from '@/contexts/PlanContext';
import AuthScreen from '@/features/auth/AuthScreen';
import NuevaContrasena from '@/features/auth/NuevaContrasena';
import ActivarInvitacion from '@/features/auth/ActivarInvitacion';
import UnirseAlEquipo from '@/features/auth/UnirseAlEquipo';
import Inicio, { CuentaEnCamino } from '@/features/inicio/Inicio';
import { esInvitado, invitacionPendiente, marcaInvitado, olvidaInvitacionPendiente } from '@/features/inicio/marcas';
import { correoPorConfirmarDe, cuentaNaciendo } from '@/features/inicio/cuentaNueva';
import TrainingApp from '@/features/training/TrainingApp';
import PermisoIA from '@/features/ia/PermisoIA';
import { ligaParaEmpezar, planPorEmpezar, rutaDeTienda, tocoEmpezar } from '@/lib/tiendaApi';
import { compraPendiente, ligaDeCompra } from '@/lib/compraApi';
import { rutaDecodificada } from '@/lib/rutas';
import { useCerrarSesion } from '@/lib/useCerrarSesion';
import { AvisoDeLaCola, AvisoSinConexion } from '@/components/SinConexion';

// La tienda pública (`/@usuario`, `/@usuario/plan`): la ve cualquiera, con o sin cuenta. Va aparte para que quien solo usa la app no la baje.
const TiendaPublica = lazy(() => import('@/features/tienda/TiendaPublica'));
/* QUE ABRA RÁPIDO (8 dic 2026, la app tardaba ~5.5 s en abrir): el panel del coach, la presentación de la web y «Mi perfil» se bajan SOLO cuando se usan. Antes
   iban en el mismo archivo que todo lo demás y el iPhone leía ~3 MB de código antes de dibujar nada; un atleta leía el panel del coach completo sin usarlo. */
const AdminApp = lazy(() => import('@/features/admin/AdminApp'));
const LandingPage = lazy(() => import('@/features/landing/LandingPage'));
const ProfileScreen = lazy(() => import('@/features/profile/ProfileScreen'));
const Catalogo = lazy(() => import('@/features/catalogo/Catalogo'));
import { FONT, KP, UI, oficioCorto } from '@/lib/theme';
import { Fijo } from '@/components/PantallaCompleta';

/* Al abrir la app no se dibuja: la pantalla azul del arranque la tapa y lleva su letrero si tarda (`lib/cargaDeArranque.js`, 14 dic 2026). Con la app ya
   abierta (se entró a la cuenta, bajó una pantalla) es esta. */
function Splash({ label = 'Cargando…' }) {
  const enArranque = useEsperaDeArranque(label);
  if (enArranque) return null;
  return (
    <div
      style={{
        minHeight: '100svh', display: 'flex', flexDirection: 'column', gap: 20,
        alignItems: 'center', justifyContent: 'center', fontFamily: FONT,
        background:
          'radial-gradient(1100px 620px at 50% -8%, #e7ecfe 0%, rgba(244,245,248,0) 60%), #f4f5f8',
      }}
    >
      <div
        className="kp-pulse"
        style={{
          width: 60, height: 60, borderRadius: 18, display: 'grid', placeItems: 'center',
          background: KP.blue,
          boxShadow: KP.shBtn,
        }}
      >
        <Dumbbell size={28} color="#fff" strokeWidth={2.4} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: KP.ink2, fontWeight: 600, fontSize: 14 }}>
        <Loader2 size={16} className="spin" /> {label}
      </div>
      <style>{`
        .spin{animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
        .kp-pulse{animation:kp-pulse 1.8s ease-in-out infinite}
        @keyframes kp-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
        @media (prefers-reduced-motion: reduce){.kp-pulse{animation:none}}
      `}</style>
    </div>
  );
}

/* «Cargando tu perfil…»: si no llega (mala señal), no se queda girando para siempre: tras varios intentos dice qué pasó y deja reintentar o salir (auditoría p43). */
function CargandoPerfil() {
  const { perfilFalla, reintentaPerfil, signOut } = useAuth();
  if (!perfilFalla) return <Splash label="Cargando tu perfil…" />;
  const boton = { width: '100%', minHeight: 50, borderRadius: 16, border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 16, fontWeight: 800, touchAction: 'manipulation' };
  return (
    <div style={{ minHeight: '100svh', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: FONT, background: '#f4f5f8', textAlign: 'center' }}>
      <div role="alert" style={{ maxWidth: 340, fontSize: 17, fontWeight: 700, color: KP.ink, lineHeight: 1.4 }}>No pudimos cargar tu perfil. Revisa tu señal e inténtalo otra vez.</div>
      <div style={{ width: '100%', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="button" onClick={reintentaPerfil} style={{ ...boton, background: KP.blue, color: '#fff' }}>Reintentar</button>
        <button type="button" onClick={signOut} style={{ ...boton, background: '#e9ebf0', color: KP.ink }}>Salir</button>
      </div>
    </div>
  );
}

function AccountMenu({ perfil, onPerfil }) {
  const { profile, user, isAdmin } = useAuth();
  // Con cosas por subir (sin conexión), antes de salir se dice que no se pierden (ver `useCerrarSesion`).
  const signOut = useCerrarSesion();
  const { t } = usePalabras();
  const [open, setOpen] = useState(false);
  // Si quien lo monta manda `onPerfil`, Mi perfil se abre desde fuera también (el panel del coach lo abre en «Primeros
  // pasos» → Conectar con IA). Si no, lo lleva el menú solo, como siempre.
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
  // Mientras corre el recorrido de Home, el botón se queda a la vista: es su último paso (`lib/recorridoDelHome.js`).
  const enRecorrido = useRecorridoAbierto();
  const seEsconde = escondido && !open && !enRecorrido;

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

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
                {profile?.username ? `@${profile.username} · ` : ''}{isAdmin ? (oficioCorto(profile?.profesion)?.toLowerCase() || 'coach') : t('atleta')}
              </div>
            </div>
          </div>
          {[
            { texto: 'Mi perfil', Icono: UserCog, accion: () => setProfileOpen(true), puesta: true },
            /* Atajo a "Conectar con IA", que vive en Mi perfil. Andrés: "a los atletas no les pusiste cómo conectarse";
               al fondo de Mi perfil no se encontraba. Abre Mi perfil justo ahí. */
            { texto: 'Conectar con IA', Icono: Sparkles, accion: () => setProfileOpen('ia') },
          ].map(({ texto, Icono, accion, puesta }) => (
            <button
              key={texto} type="button" onClick={() => { accion(); setOpen(false); }} className="kp-press"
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
    {profileOpen && <Suspense fallback={null}><ProfileScreen enfoque={typeof profileOpen === 'string' ? profileOpen : null} onClose={() => setProfileOpen(false)} /></Suspense>}
    </>
  );
}

/** Aviso de versión nueva: aparece al detectar un deploy más reciente. */
function UpdateBanner() {
  const stale = useNewVersion();
  if (!stale) return null;
  return (
    <Fijo capa="aviso"
      className="animate-fade-in"
      style={{
        left: 12, right: 12, bottom: 'calc(12px + var(--zona-abajo))',
        display: 'flex', alignItems: 'center', gap: 12,
        background: KP.surface, border: 'none', borderRadius: 16,
        padding: '12px 14px', boxShadow: KP.shPop, fontFamily: FONT,
        maxWidth: 520, marginInline: 'auto',
      }}
    >
      <span style={{ width: 34, height: 34, borderRadius: 11, flexShrink: 0, background: KP.blueSoft, color: KP.blue, display: 'grid', placeItems: 'center' }}>
        <RefreshCw size={17} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: KP.ink, lineHeight: 1.2 }}>Hay una versión nueva</div>
        <div style={{ fontSize: 12.5, color: KP.ink2, marginTop: 2 }}>Actualiza para verla.</div>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="kp-press"
        style={{
          flexShrink: 0, border: 'none', cursor: 'pointer', borderRadius: 12, padding: '11px 16px',
          background: KP.blue, color: '#fff',
          fontFamily: FONT, fontSize: 14, fontWeight: 800, boxShadow: KP.shBtn,
        }}
      >
        Actualizar
      </button>
    </Fijo>
  );
}

/**
 * Pantalla para una cuenta desactivada.
 *
 * No es un error ni una expulsion: los datos siguen ahi y el master puede
 * reactivarla con un clic. Por eso el texto dice a quien acudir en vez de
 * limitarse a negar el paso.
 */
function CuentaDesactivada() {
  const { signOut, profile } = useAuth();
  const nombre = profile?.full_name?.split(' ')[0] || profile?.username || '';
  return (
    <div
      style={{
        minHeight: '100svh', display: 'flex', flexDirection: 'column', gap: 18,
        alignItems: 'center', justifyContent: 'center', fontFamily: FONT, padding: 24,
        textAlign: 'center',
        background:
          'radial-gradient(1100px 620px at 50% -8%, #e7ecfe 0%, rgba(244,245,248,0) 60%), #f4f5f8',
      }}
    >
      <div
        style={{
          width: 60, height: 60, borderRadius: 18, display: 'grid', placeItems: 'center',
          background: KP.dangerSoft, color: KP.danger,
        }}
      >
        <Lock size={26} strokeWidth={2.2} />
      </div>
      <div style={{ maxWidth: 380 }}>
        <h1 style={{ fontSize: 21, fontWeight: 800, color: KP.ink, margin: '0 0 8px', letterSpacing: -0.4 }}>
          {nombre ? `${nombre}, tu cuenta está pausada` : 'Tu cuenta está pausada'}
        </h1>
        <p style={{ fontSize: 15, color: KP.ink2, lineHeight: 1.55, margin: 0, fontWeight: 500 }}>
          No se borró nada: tu plan y todo tu historial siguen guardados.
          Habla con tu entrenador para que la vuelva a activar.
        </p>
      </div>
      <button
        type="button"
        onClick={signOut}
        className="kp-press"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 4,
          padding: '13px 22px', borderRadius: 999, border: 'none',
          background: UI.relleno, color: KP.ink, cursor: 'pointer',
          fontFamily: FONT, fontSize: 15, fontWeight: 700,
        }}
      >
        <LogOut size={16} /> Cerrar sesión
      </button>
    </div>
  );
}

// Se carga aparte: es de la tienda y solo la ve una vez el atleta nuevo de la web.
const DescargaLaApp = lazy(() => import('@/features/tienda/Descarga').then((m) => ({ default: m.DescargaLaApp })));

/** «Descarga la app» UNA vez, antes de su app, al atleta que acaba de crear su cuenta en la web (ver `lib/primeraDescarga.js`). */
function PrimeraDescarga({ children }) {
  const [muestra, setMuestra] = useState(hayPrimeraDescarga);
  useEffect(() => { if (muestra) olvidaPrimeraDescarga(); }, [muestra]);
  if (muestra) return <><Suspense fallback={null}><DescargaLaApp alSeguirEnLaWeb={() => setMuestra(false)} /></Suspense><UpdateBanner /></>;
  return children;
}

/**
 * Puerta de entrada para quien NO tiene sesion.
 *
 * Primero la pagina de presentacion, porque ahi suele llegar gente que todavia no conoce la app y una pantalla de contraseña sola no le dice nada. En
 * computadora sus «Iniciar sesión» y «Crear cuenta» abren LA PUERTA en una tarjeta centrada. En telefono (7 dic 2026; antes ahi no habia presentacion) la
 * presentacion manda a descargar la app y su «Iniciar sesión» abre la puerta: Apple, Google, o «Usar usuario y contraseña» → «Entra con tu usuario» →
 * «¿Nueva aquí? Crea tu cuenta». Dentro de la app del iPhone no sale: ahi ya se tiene la app.
 */
function Entrada({ codigo, onCodigoUsado }) {
  // Con un link o QR de equipo (`?unirse=`) se salta la presentación: quien llega ahí viene a entrar o a crear su cuenta con ese código.
  const [pantalla, setPantalla] = useState(codigo ? 'puerta' : null); // null (presentación) | 'puerta' | 'usuario' | 'register'

  const conPresentacion = !enLaApp();
  if (conPresentacion && pantalla === null) {
    return (
      <Suspense fallback={<Splash />}>
        <LandingPage
          onEntrar={() => setPantalla('puerta')}
          onRegistrarse={() => setPantalla('puerta')}
        />
      </Suspense>
    );
  }
  /* Crear la cuenta con usuario y contraseña: el inicio, una pregunta por pantalla (ver `features/inicio`). Se abre desde «¿Nueva aquí? Crea tu cuenta»; con
     un código de equipo, el código ya va puesto. Atrás regresa a «Entra con tu usuario», que es de donde salió. */
  if (pantalla === 'register') {
    return (
      <Inicio
        key="nuevo"
        modo="nuevo"
        codigo={codigo || ''}
        onVolver={() => setPantalla('usuario')}
        onCodigoUsado={codigo ? onCodigoUsado : undefined}
      />
    );
  }
  return (
    <AuthScreen
      key={pantalla ?? 'puerta'}
      empezar={pantalla === 'usuario' ? 'usuario' : 'puerta'}
      onVolver={conPresentacion && !codigo ? () => setPantalla(null) : undefined}
      onCrearCuenta={() => setPantalla('register')}
      aviso={codigo ? 'Para unirte al equipo, entra a tu cuenta o crea una: el código ya va puesto.' : undefined}
    />
  );
}

/**
 * Volvió de Apple o Google desde el link de invitación (inicio nuevo, 30 oct 2026): esa entrada crea una cuenta nueva, así que aquí se reclama la invitación
 * (`activar-invitacion`, modo `reclamar`): la cuenta queda con su coach y con lo que él ya le preparó, y el inicio sigue en «Sobre ti». Si no se pudo (la
 * cuenta ya estaba armada, o el link ya no sirve), se dice por qué y se sigue con su cuenta o se sale.
 * Si esa cuenta es la de un atleta que ese coach había quitado, vuelve con ella (22 dic 2026, `volver_con_invitacion`).
 */
function ReclamaInvitacion({ token, onListo }) {
  const { signOut, refreshProfile } = useAuth();
  const [error, setError] = useState('');
  const pedido = useRef(false);
  useEffect(() => {
    if (pedido.current) return;
    pedido.current = true;
    reclamarInvitacion(token)
      .then(marcaInvitado)
      .catch(async (e) => {
        if (e.codigo !== 'CUENTA_LISTA' || !(await invitacionParaVolver(token).catch(() => null))) throw e;
        await volverConInvitacion(token);
      })
      .then(async () => {
        olvidaInvitacionPendiente();
        await refreshProfile();
        onListo();
      })
      .catch((e) => { olvidaInvitacionPendiente(); setError(e.message || 'No se pudo usar la invitación.'); });
  }, [token, refreshProfile, onListo]);

  if (!error) return <Splash label="Te estamos dejando con tu entrenador…" />;
  return (
    <div style={{ minHeight: '100svh', display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 28, fontFamily: FONT, background: '#fff' }}>
      <div style={{ maxWidth: 380 }}>
        <h1 style={{ fontSize: 21, fontWeight: 800, color: KP.ink, margin: '0 0 8px', letterSpacing: -0.4 }}>No pudimos usar la invitación</h1>
        <p style={{ fontSize: 15, color: KP.ink2, lineHeight: 1.55, margin: 0, fontWeight: 500 }}>{error}</p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%', maxWidth: 320 }}>
        <button type="button" onClick={onListo} className="kp-press"
          style={{ minHeight: 52, borderRadius: 16, border: 'none', background: KP.blue, color: '#fff', cursor: 'pointer', fontFamily: FONT, fontSize: 15.5, fontWeight: 700 }}>
          Seguir con esta cuenta
        </button>
        <button type="button" onClick={() => { onListo(); signOut(); }}
          style={{ minHeight: 44, border: 'none', background: 'none', color: KP.ink2, cursor: 'pointer', fontFamily: FONT, fontSize: 14.5, fontWeight: 700 }}>
          Salir
        </button>
      </div>
    </div>
  );
}

/**
 * Quien abre un link de invitación teniendo ya una sesión puesta.
 *
 * Le pasa a cualquiera que pruebe el link desde su propio navegador. Sin este
 * aviso la app lo mandaría a SU cuenta y parecería que el link está roto.
 *
 * Si su entrenador lo había quitado y lo vuelve a invitar (22 dic 2026), acepta aquí mismo con su cuenta de siempre.
 */
function InvitacionConSesion({ token, onSalir }) {
  const { signOut, refreshProfile } = useAuth();
  const [vuelta, setVuelta] = useState(undefined); // undefined = preguntando · null = no es una vuelta · { coach }
  const [aceptando, setAceptando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    invitacionParaVolver(token).catch(() => null).then((x) => { if (vivo) setVuelta(x ?? null); });
    return () => { vivo = false; };
  }, [token]);
  const acepta = async () => {
    setAceptando(true);
    setError('');
    try {
      await volverConInvitacion(token);
      await refreshProfile();
      onSalir();
    } catch (e) { setError(e.message || 'No se pudo usar la invitación.'); setAceptando(false); }
  };
  if (vuelta === undefined) return <Splash />;
  return (
    <div
      style={{
        minHeight: '100svh', display: 'flex', flexDirection: 'column', gap: 18,
        alignItems: 'center', justifyContent: 'center', textAlign: 'center',
        padding: 28, fontFamily: FONT,
        background:
          'radial-gradient(1100px 620px at 50% -8%, #e7ecfe 0%, rgba(244,245,248,0) 60%), #f4f5f8',
      }}
    >
      <div style={{ maxWidth: 380 }}>
        <h1 style={{ fontSize: 21, fontWeight: 800, color: KP.ink, margin: '0 0 8px', letterSpacing: -0.4 }}>
          {vuelta ? `${vuelta.coach} te invitó otra vez` : 'Ya tienes una sesión abierta'}
        </h1>
        <p style={{ fontSize: 15, color: KP.ink2, lineHeight: 1.55, margin: 0, fontWeight: 500 }}>
          {vuelta
            ? 'Acepta con esta cuenta. Todo lo que ya entrenaste se queda.'
            : 'Para usar esta invitación hay que salir de la cuenta actual. Nada se pierde: vuelves a entrar cuando quieras.'}
        </p>
        {error && <p role="alert" style={{ fontSize: 15, color: KP.danger, lineHeight: 1.5, margin: '12px 0 0', fontWeight: 700 }}>{error}</p>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 320 }}>
        <button
          type="button"
          onClick={vuelta ? acepta : signOut}
          disabled={aceptando}
          className="kp-press"
          style={{
            opacity: aceptando ? 0.6 : 1,
            padding: '14px 22px', borderRadius: 999, border: 'none',
            background: KP.blue, color: '#fff',
            cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 800, boxShadow: KP.shBtn,
          }}
        >
          {vuelta ? (aceptando ? 'Aceptando…' : 'Aceptar invitación') : 'Salir y usar la invitación'}
        </button>
        <button
          type="button"
          onClick={onSalir}
          style={{
            padding: '13px 22px', borderRadius: 999, border: 'none',
            background: UI.relleno, color: KP.ink, cursor: 'pointer',
            fontFamily: FONT, fontSize: 15, fontWeight: 700,
          }}
        >
          {vuelta ? 'Ahora no' : 'Seguir con mi cuenta'}
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const { loading, user, profile, recuperando, perfilFalla } = useAuth();
  // Mi perfil del coach: lo abre el menú de la cuenta y también su panel (ver `AccountMenu`).
  const [perfilDelCoach, setPerfilDelCoach] = useState(false);

  /* La tabla de fotos de los videos se pide en cuanto hay sesión, mientras el
     perfil y el plan todavía cargan: cuando se dibuja la lista de ejercicios
     ya está (ver `posters`). */
  useEffect(() => { if (user) cargaPosters(); }, [user]);

  /* El link de invitación llega como `?invitacion=…`. Se lee una sola vez al
     arrancar: la app no tiene rutas, así que la dirección solo se mira aquí.
     Al terminar se borra de la barra para que no quede en el historial ni se
     vuelva a abrir esta pantalla al recargar. */
  const [invitacion, setInvitacion] = useState(
    () => new URLSearchParams(window.location.search).get('invitacion') || null,
  );
  const cierraInvitacion = useCallback(() => {
    window.history.replaceState({}, '', window.location.pathname);
    setInvitacion(null);
  }, []);
  /* Con Apple o Google desde el link, la invitación viaja en esta pestaña (`marcas.js`) y se reclama al volver con sesión (ver `ReclamaInvitacion`). Con
     usuario y contraseña, el inicio ya la usó al crear la cuenta (`marcaInvitado`): con la sesión puesta, el link se limpia solo. */
  const [, setReclamoVisto] = useState(0); // al terminar el reclamo, la app se vuelve a dibujar (la marca ya se borró)
  const reclamo = user ? invitacionPendiente() : null;
  const terminaReclamo = useCallback(() => { setReclamoVisto((n) => n + 1); cierraInvitacion(); }, [cierraInvitacion]);
  const invitacionUsada = !!(invitacion && user && esInvitado());
  useEffect(() => { if (invitacionUsada) cierraInvitacion(); }, [invitacionUsada, cierraInvitacion]);

  /* El link o QR del código de un profesional llega como `?unirse=CODIGO`. Se
     guarda en esta pestaña (`sessionStorage`) porque antes de poder usarlo hay
     que entrar o registrarse, y eso recarga la pantalla; y se borra de la barra.
     Se termina en `UnirseAlEquipo`, ya con sesión. */
  const [unirse, setUnirse] = useState(() => {
    try {
      const deLaLiga = new URLSearchParams(window.location.search).get('unirse');
      if (deLaLiga) {
        sessionStorage.setItem('tl:unirse', deLaLiga.trim());
        window.history.replaceState({}, '', window.location.pathname);
      }
      return sessionStorage.getItem('tl:unirse') || null;
    } catch { return null; }
  });
  const cierraUnirse = () => {
    try { sessionStorage.removeItem('tl:unirse'); } catch { /* sin almacenamiento */ }
    setUnirse(null);
  };

  // `/oauth/consent?authorization_id=…`: la IA de alguien pide permiso.
  const [permisoIA, setPermisoIA] = useState(() => {
    if (window.location.pathname !== '/oauth/consent') return null;
    const id = new URLSearchParams(window.location.search).get('authorization_id');
    // Sin id no hay nada que preguntar: la app normal, en su dirección normal.
    if (!id) window.history.replaceState({}, '', '/');
    return id || null;
  });
  const cierraPermiso = () => {
    window.history.replaceState({}, '', '/');
    setPermisoIA(null);
  };

  /* Las páginas de venta (`/@usuario`, `/@usuario/plan`, y las dos de regreso del pago) las ve cualquiera, sin cuenta. Con cuenta a medio crear (le falta el inicio) se sigue el
     camino de siempre y, al terminarlo, la dirección sigue siendo la del plan: ahí se retoma la compra. */
  // Abrió el enlace de «¿Olvidaste tu contraseña?»: antes que cualquier otra pantalla, escoge la nueva.
  if (recuperando && user) return <NuevaContrasena />;

  // Las piezas de la reestructura visual, para aprobarlas (ver `features/catalogo/Catalogo.jsx`). Sin cuenta: no lee ni guarda nada.
  if (window.location.pathname === '/catalogo') return <Suspense fallback={<Splash />}><Catalogo /></Suspense>;

  // Volvió de entrar con Apple o Google después de pagar sin cuenta (26 nov 2026): la llave del pago quedó guardada; se regresa a «Compra confirmada» para guardar la compra.
  if (user && !loading && window.location.pathname === '/' && compraPendiente()) {
    window.location.replace(ligaDeCompra(compraPendiente()));
    return <Splash />;
  }
  // Lo mismo con un plan gratis («Empezar gratis», 21 dic 2026): se regresa a ese plan para empezarlo.
  if (user && !loading && window.location.pathname === '/' && planPorEmpezar()) {
    window.location.replace(ligaParaEmpezar(planPorEmpezar()));
    return <Splash />;
  }

  // `/@algo` que no es una dirección válida de la tienda: se le dice, en vez de dejarlo caer en la pantalla de entrar.
  const tienda = rutaDeTienda(window.location.pathname) ?? (/^\/@/.test(rutaDecodificada(window.location.pathname)) ? { tipo: 'invalida' } : null);
  // La de «Listo» (después de pagar) se ve SIEMPRE: quien compró sin cuenta la estrena ahí con su inicio pendiente, y ese inicio no debe taparle cómo abrir o instalar la app.
  // «Empezar gratis» igual: la cuenta acaba de nacer y su inicio va después de elegir cuándo empieza.
  const empezando = tienda?.tipo === 'plan' && new URLSearchParams(window.location.search).get('empezar') === '1' && tocoEmpezar(tienda.usuario, tienda.slug);
  /* LA FECHA DE NACIMIENTO, ANTES QUE NADA (26 dic 2026, encargo App Store): entró con Apple o Google por primera vez, así que su cuenta ya nació, pero su registro no ha
     terminado. Va antes de guardar una compra, empezar un plan o quedarse con un coach: si tiene menos de 13 años, esa cuenta se elimina. Las cuentas ya armadas no la ven. */
  const sinTerminar = !!user && !loading && user.app_metadata?.provider !== 'email';
  if (sinTerminar && !profile && !perfilFalla && (tienda?.tipo === 'lista' || empezando)) return <CargandoPerfil />;
  if (sinTerminar && profile && profile.is_active !== false && profile.perfil_completo === false && !profile.fecha_nacimiento) return <Inicio key="edad" modo="edad" />;

  if (tienda && (tienda.tipo === 'lista' || empezando || loading || !user || (profile && profile.perfil_completo !== false && !profile.inicio_paso))) {
    return <Suspense fallback={<Splash />}><TiendaPublica ruta={tienda} /></Suspense>;
  }

  if (reclamo && !loading) {
    if (!profile) return <CargandoPerfil />;
    return <ReclamaInvitacion token={reclamo} onListo={terminaReclamo} />;
  }

  if (invitacion && !invitacionUsada) {
    if (loading) return <Splash />;
    if (user) return <InvitacionConSesion token={invitacion} onSalir={cierraInvitacion} />;
    return <ActivarInvitacion token={invitacion} onSalir={cierraInvitacion} />;
  }

  /* La IA de alguien (Claude, ChatGPT, Codex…) pide entrar a su cuenta.
     Supabase la manda aquí con `authorization_id`. Primero tiene que haber
     sesión —si no, se entra con la pantalla de siempre, con un aviso de por
     qué— y luego se pregunta. Ver `features/ia/PermisoIA.jsx`. */
  if (permisoIA) {
    if (loading) return <Splash />;
    if (!user) return <AuthScreen aviso="Para conectar tu IA, entra a tu cuenta de Training Lab." />;
    if (!profile) return <CargandoPerfil />;
    if (profile.is_active === false) return <CuentaDesactivada />;
    if (profile.perfil_completo === false) return <Inicio key="google" modo="google" codigo={unirse || ''} onCodigoUsado={cierraUnirse} />;
    return <PermisoIA authorizationId={permisoIA} onTerminar={cierraPermiso} />;
  }

  if (loading) return <Splash />;
  if (!user) return <><Entrada codigo={unirse} onCodigoUsado={cierraUnirse} /><UpdateBanner /></>;
  // La cuenta acaba de nacer (el código salió bueno): mientras llega su perfil se ve «Creando tu cuenta…», no la carga con el logo (31 oct 2026).
  if (!profile && !perfilFalla && cuentaNaciendo()) return <CuentaEnCamino />;
  if (!profile) return <CargandoPerfil />;

  // Cuenta pausada por el administrador. Va ANTES de elegir app: si no, el
  // atleta entraria a su rutina y solo fallarian las consultas, una por una.
  if (profile.is_active === false) return <CuentaDesactivada />;

  /* Entró con Google y le falta decir qué tipo de cuenta es (Google solo da correo y nombre): hasta que conteste, esto es
     lo único que se ve. Y quien creó su cuenta y cerró a la mitad de las preguntas retoma donde iba (`inicio_paso`). Las
     dos cosas son el mismo inicio (ver `features/inicio`); la `key` lo vuelve a armar al cambiar de modo. */
  if (profile.perfil_completo === false) return <><Inicio key="google" modo="google" codigo={unirse || ''} onCodigoUsado={cierraUnirse} /><UpdateBanner /></>;
  // La puerta también depende del SERVIDOR: una cuenta nueva con el correo sin confirmar no pasa aunque `inicio_paso` ya esté vacío ni aunque esta pestaña no se
  // acuerde del código (cerró la pestaña, cambió de aparato). Las cuentas viejas no traen `correo_pendiente` y siguen como estaban.
  if (profile.inicio_paso || correoPorConfirmarDe(user)) return <><Inicio key="retomar" modo="retomar" codigo={unirse || ''} onCodigoUsado={cierraUnirse} /><UpdateBanner /></>;

  // Abrió un link o QR de equipo: primero eso (ver `UnirseAlEquipo`), luego su app.
  if (unirse) return <><UnirseAlEquipo codigo={unirse} onTerminar={cierraUnirse} /><UpdateBanner /></>;

  // `PalabrasProvider`: si quien atiende es un fisio, la app dice «pacientes» y
  // «programa» (ver `lib/palabras.js`). Con cualquier otro oficio no cambia nada.
  if (profile.role === 'admin') {
    return (
      <PalabrasProvider perfil={profile}>
        <Suspense fallback={<Splash />}><AdminApp onAbrirPerfil={setPerfilDelCoach} /></Suspense>
        {/* Un coach también puede conectar su propio Apple Watch (Mi perfil → Dispositivos), y lo que entrene libre en el reloj le llega igual. */}
        <SincronizaReloj />
        <RecibeDelReloj />
        <SinPlanAlReloj />
        <ConectaRelojGlobal />
        <AccountMenu perfil={perfilDelCoach} onPerfil={setPerfilDelCoach} />
        <UpdateBanner />
      </PalabrasProvider>
    );
  }

  // Todos los atletas usan la misma app completa; su plan viene de la
  // tabla `plans` (el de Andres migrado verbatim, el resto asignado por admin).
  return (
    <PrimeraDescarga>
    <PalabrasProvider perfil={profile}>
      <AppStateProvider>
        <PlanProvider>
          {/* Sin conexión en el iPhone (1 nov 2026): el aviso fijo de arriba (antes de la app: la empuja hacia abajo) y el «No se guardó» de lo que el servidor
              rechace. En la web no dibujan nada. */}
          <AvisoSinConexion />
          <TrainingApp />
          <SincronizaReloj />
          {/* Avisos del servidor (1 dic 2026): el plan nuevo o cambiado por su entrenador. Pide el permiso y guarda este iPhone. */}
          <AvisosDelTelefono />
          {/* Lo que se entrenó en el Apple Watch sin el iPhone (1 nov 2026, parte 3): a la cola del teléfono al abrir la app. */}
          <RecibeDelReloj />
          <ConectaRelojGlobal />
          <AccountMenu />
          <UpdateBanner />
          <AvisoDeLaCola />
        </PlanProvider>
      </AppStateProvider>
    </PalabrasProvider>
    </PrimeraDescarga>
  );
}
