import { useEffect, useRef, useState } from 'react';
import { Clock, Loader2 } from 'lucide-react';
import { FONT, KP } from '@/lib/theme';
import { useAuth } from '@/contexts/AuthContext';
import { datosDeEntrada } from '@/lib/compraApi';
import { empezarGratis, guardaPlanPorEmpezar, leePlanPublico, yaEmpezo } from '@/lib/tiendaApi';
import BotonApple from '@/components/BotonApple';
import BotonGoogle from '@/components/BotonGoogle';
import AuthScreen from '@/features/auth/AuthScreen';
import LineaLegal from '@/features/legal/LineaLegal';
import Inicio from '@/features/inicio/Inicio';
import { Boton } from '@/components/ui';
import { Aviso, Marco } from './PiezasDeTienda';
import Descarga, { Encabezado, Tarjeta, conQueEntraA } from './Descarga';
import CuandoEmpiezas from './CuandoEmpiezas';
import AsignarAlAtleta from '@/features/misplanes/AsignarAlAtleta';
import { miPlanParaMi } from '@/lib/misPlanes';
import { guardaModo } from '@/lib/modo';

/* «EMPEZAR GRATIS» EN LA WEB (21 dic 2026, tablero «Entra con el link del coach»): la cuenta → ¿cuándo empiezas? → descarga la app. Sin ningún paso de pago.
   Con sesión se empieza de una vez. Sin sesión: Apple, Google, usuario y contraseña (el registro de siempre) o «Ya tengo cuenta»; el plan se anota antes, porque Apple y
   Google sacan de la página y al volver `App.jsx` regresa aquí. Aquí solo se llega tocando «Empezar gratis» (`tocoEmpezar`), nunca por abrir una liga. Las preguntas del inicio (su edad, su reloj…) salen después, al abrir la app. */

const esAndroid = () => /android/i.test(navigator.userAgent ?? '');

export default function EmpezarGratis({ usuario, slug, alVolver }) {
  const { user, profile, loading } = useAuth();
  const [plan, setPlan] = useState(undefined);
  const [paso, setPaso] = useState('cuenta'); // cuenta | usuario | entrar | cuando | descarga
  const [compraId, setCompraId] = useState(null);
  const [entrada, setEntrada] = useState(null);
  const [error, setError] = useState(null);
  const [mio, setMio] = useState(null);
  const asignado = useRef(false); // ya va camino a la app: cerrar la ventana no regresa a la página del plan
  const pedido = useRef(null); // la cuenta para la que ya se pidió: la sesión se avisa varias veces y solo se pide una

  useEffect(() => {
    let vivo = true;
    leePlanPublico(usuario, slug).then((p) => { if (vivo) setPlan(p); }).catch(() => { if (vivo) setPlan(null); });
    return () => { vivo = false; };
  }, [usuario, slug]);

  const uid = user?.id ?? null;
  useEffect(() => {
    if (loading || !uid || !profile || pedido.current === uid) return;
    pedido.current = uid;
    (async () => {
      try {
        /* Un profesional (27 dic 2026): si el plan es suyo se lo asigna directo; si es de otro coach, lo empieza como cualquier persona. Al entrar a la app, modo atleta. */
        if (profile.role === 'admin' && profile.username === usuario) { const item = await miPlanParaMi(uid, slug); yaEmpezo(); setMio(item); return; }
        const id = await empezarGratis(usuario, slug);
        yaEmpezo();
        if (profile.role === 'admin') guardaModo(uid, 'atleta');
        // Quien ya había elegido cuándo empieza va directo a la app.
        const d = await datosDeEntrada(id).catch(() => null);
        setCompraId(id);
        setEntrada(d);
        setPaso(d?.elegida ? 'descarga' : 'cuando');
      } catch (e) { yaEmpezo(); setError(e.message); }
    })();
  }, [uid, profile, loading, usuario, slug]);

  const antes = () => guardaPlanPorEmpezar(usuario, slug);
  if (!uid && paso === 'usuario') return <Inicio modo="nuevo" soloAtleta onVolver={() => setPaso('cuenta')} />;
  if (!uid && paso === 'entrar') return <AuthScreen onVolver={() => setPaso('cuenta')} aviso={plan?.titulo ? `${plan.titulo} se guarda en la cuenta con la que entres.` : null} />;
  if (plan === null || plan?.con_precio) return <Aviso titulo="Este plan ya no está disponible" boton="Ir a Training Lab" alTocar={() => window.location.assign('/')} />;

  if (mio) {
    return (
      <Marco ancho={560} alVolver={alVolver}>
        <AsignarAlAtleta atleta={profile} inicial={mio} onCerrar={() => { if (!asignado.current) alVolver(); }} onAsignado={() => { asignado.current = true; guardaModo(uid, 'atleta'); window.location.assign('/'); }} />
      </Marco>
    );
  }

  let contenido;
  if (error) {
    contenido = (
      <Tarjeta estilo={{ alignItems: 'center', textAlign: 'center', padding: '28px 22px' }}>
        <div style={{ width: 76, height: 76, borderRadius: 24, background: KP.amberSoft, color: KP.amber, display: 'grid', placeItems: 'center' }}><Clock size={34} /></div>
        <div style={{ fontSize: 23, fontWeight: 800 }}>No se pudo empezar tu plan</div>
        <div role="alert" style={{ fontSize: 16, fontWeight: 500, color: KP.ink2, lineHeight: 1.5 }}>{error}</div>
        <Boton ancho onClick={alVolver}>Volver al plan</Boton>
      </Tarjeta>
    );
  } else if (plan === undefined || loading || (uid && !compraId)) {
    contenido = <div role="status" style={{ display: 'flex', justifyContent: 'center', padding: 48, color: KP.ink2 }}><Loader2 size={24} className="spin" /></div>;
  } else if (paso === 'cuando' && compraId) {
    const alaApp = () => { setPaso('descarga'); window.scrollTo(0, 0); };
    contenido = <CuandoEmpiezas compraId={compraId} alCerrar={alaApp} alListo={async () => { setEntrada(await datosDeEntrada(compraId).catch(() => null)); alaApp(); }} />;
  } else if (paso === 'descarga' && compraId) {
    contenido = <Descarga entrada={entrada} conQueEntra={conQueEntraA(user, profile)} alSeguirEnLaWeb={() => window.location.assign('/')} />;
  } else {
    const apple = <BotonApple key="a" antes={antes} style={{ minHeight: 56, borderRadius: 17, fontSize: 17, fontWeight: 700, marginTop: 0 }} />;
    // estilo-ok: el botón blanco de Google lleva su orilla fina (reglas de marca de Google)
    const google = <BotonGoogle key="g" antes={antes} style={{ minHeight: 56, borderRadius: 17, fontSize: 17, background: '#fff', boxShadow: 'inset 0 0 0 1px #DADDE3' }} />;
    contenido = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Encabezado titulo={plan.titulo} detalle={plan.coach?.nombre ? `de ${plan.coach.nombre}` : null} />
        <Tarjeta>
          <div style={{ fontSize: 21, fontWeight: 800, textAlign: 'center', marginBottom: 4 }}>Crea tu cuenta para entrar a tu plan</div>
          {esAndroid() ? [google, apple] : [apple, google]}
          <Boton tipo="secundario" ancho onClick={() => { antes(); setPaso('usuario'); }}>Crear usuario y contraseña</Boton>
          <Boton tipo="texto" onClick={() => { antes(); setPaso('entrar'); }}>Ya tengo cuenta</Boton>
          <LineaLegal />
        </Tarjeta>
      </div>
    );
  }
  return <Marco ancho={560} alVolver={paso === 'cuenta' && !uid ? alVolver : undefined}><div style={{ fontFamily: FONT, color: KP.ink }}>{contenido}</div></Marco>;
}
