import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Compass } from 'lucide-react';
import { FONT, KP, UI, oficioCorto } from '@/lib/theme';
import PantallaCompleta from '@/components/PantallaCompleta';
import { leeExplorar } from '@/lib/explorarApi';
import { entrenosRecientes } from '@/lib/entrenoLibreApi';
import { coachesParaMostrar, deporteFavorito, deportesDelCoach, deportesQueSalen, desdeTexto, nombreDeDeporte, planesDeLosCoaches, planesTexto } from '@/lib/explorar';
import { Avatar, BotonElegir, Buscador, Fila, Grupo, Segmentado } from '@/components/ui';
import { enLaApp } from '@/lib/nativo';
import { empezarGratis } from '@/lib/tiendaApi';
import { miPlanParaMi } from '@/lib/misPlanes';
import { useAuth } from '@/contexts/AuthContext';
import { useModo } from '@/contexts/ModoContext';
import { usePlan } from '@/contexts/PlanContext';
import AsignarAlAtleta from '@/features/misplanes/AsignarAlAtleta';
import PaginaDelCoach from '@/features/tienda/PaginaDelCoach';
import PaginaDelPlan from '@/features/tienda/PaginaDelPlan';
import CuandoEmpiezas from '@/features/tienda/CuandoEmpiezas';
import { CabezaDeCompra } from '@/features/tienda/CompraConApple';
import { PrecioEnLinea } from '@/features/tienda/PrecioYCompra';
import { Gratis } from '@/features/tienda/piezasDelPlan';

/* EXPLORAR (12 oct 2026): para quien no tiene plan (o quiere otro): coaches con planes en su vitrina. Buscador, «Disciplina ▾», «Planes | Coaches», y el deporte que más ha
   entrenado primero.

   VERSIÓN 1, TODO GRATIS (21 dic 2026, tablero «Explorar»): cada plan dice coach, nombre, cuánto dura y «Gratis». Los que tienen precio no salen, salvo en la web a quien le
   toque según la «Etapa» (lo decide la base).

   DENTRO DE LA APP la página del coach y la del plan se abren aquí mismo y «Empezar gratis» lleva a «¿Cuándo empiezas?». En la web, tocar algo abre la página pública
   (`/@usuario/plan`). La compra con Apple (dibujos app-s1 y app-s2) espera a la versión 2: `CompraConApple` no entra en las apps. */

/** «12 semanas · 3 días» · «Rutina semanal · 3 días». */
const cuantoDura = (p) => [
  p.kind === 'weekly' || p.contenido === 'rutina' ? 'Rutina semanal' : p.semanas > 0 ? `${p.semanas} ${p.semanas === 1 ? 'semana' : 'semanas'}` : null,
  p.dias > 0 ? `${p.dias} ${p.dias === 1 ? 'día' : 'días'}` : null,
].filter(Boolean).join(' · ');

function FilaDePlan({ p, onClick }) {
  return (
    <button type="button" onClick={onClick} className="kp-press" style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', background: UI.tarjeta, borderRadius: 22, border: 'none', padding: 14, textAlign: 'left', cursor: 'pointer', fontFamily: FONT, color: KP.ink, boxShadow: UI.sombraGrupo }}>
      <span style={{ width: 84, height: 84, borderRadius: 18, overflow: 'hidden', background: KP.blueSoft, flexShrink: 0 }}>{p.foto && <img src={p.foto} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14.5, fontWeight: 600, color: KP.ink2 }}><Avatar nombre={p.coach?.nombre} foto={p.coach?.foto} tamano={22} />{p.coach?.nombre}</span>
        <span style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{p.titulo}</span>
        {cuantoDura(p) && <span style={{ fontSize: 15, fontWeight: 500, color: KP.ink2, lineHeight: 1.35 }}>{cuantoDura(p)}</span>}
        <span style={{ marginTop: 2 }}>{p.gratis ? <Gratis tamano={17} /> : <PrecioEnLinea plan={p} tamano={17} chico={14.5} />}</span>
      </span>
      <ChevronRight size={20} color={KP.ink3} style={{ flexShrink: 0 }} />
    </button>
  );
}

/**
 * La página del coach o del plan encima de Explorar, a pantalla completa («ventana»); se desliza entera. Antes dejaba ver la barra de abajo, que escondía «Empezar gratis»,
 * y la foto de la cuenta, que tapaba «Compartir» (21 dic 2026). Lo de adentro guarda sus zonas (la foto del coach llega hasta arriba); la franja tapa la hora cuando el
 * contenido pasa por debajo.
 */
function CapaDeLaPagina({ children }) {
  return <PantallaCompleta capa="ventana" zonas="ninguna" franja style={{ overflowY: 'auto', background: UI.fondo }}>{children}</PantallaCompleta>;
}

/** Dentro de la app: la página del coach o del plan encima de Explorar, y al empezarlo, «¿Cuándo empiezas?». */
function PaginaEnLaApp({ abierto, setAbierto, alBloquear }) {
  const [empezando, setEmpezando] = useState(false);
  const [error, setError] = useState(null);
  const { profile } = useAuth();
  const { cambia } = useModo();
  const { refresca } = usePlan();
  const [mio, setMio] = useState(null); // su propio plan (un profesional en modo atleta): se lo asigna directo
  const [empezado, setEmpezado] = useState(null); // { id } · con precio (versión 2): { id, titulo, coach, precio }
  if (empezado) {
    return (
      <CapaDeLaPagina>
        <div style={{ maxWidth: 560, margin: '0 auto', padding: 'calc(24px + var(--zona-arriba)) 16px calc(28px + var(--zona-abajo))' }}>
          <CuandoEmpiezas compraId={empezado.id} cabeza={empezado.precio ? <CabezaDeCompra comprada={empezado} /> : undefined} alListo={() => window.location.assign('/')} alCerrar={() => window.location.assign('/')} />
        </div>
      </CapaDeLaPagina>
    );
  }
  if (abierto.tipo === 'coach') {
    return <CapaDeLaPagina><PaginaDelCoach usuario={abierto.usuario} enLaApp alVolver={() => setAbierto(null)} alBloquear={alBloquear} alAbrirPlan={(slug) => setAbierto({ tipo: 'plan', usuario: abierto.usuario, slug, desdeCoach: true })} /></CapaDeLaPagina>;
  }
  const empieza = async () => {
    setEmpezando(true);
    setError(null);
    try {
      if (profile && abierto.usuario === profile.username) setMio(await miPlanParaMi(profile.id, abierto.slug));
      else setEmpezado({ id: await empezarGratis(abierto.usuario, abierto.slug) });
    } catch (e) { setError(e.message); }
    setEmpezando(false);
  };
  return (
    <CapaDeLaPagina>
      <PaginaDelPlan
        usuario={abierto.usuario} slug={abierto.slug} enLaApp empezando={empezando} error={error} alEmpezar={empieza} alComprada={setEmpezado}
        alVerCoach={() => setAbierto({ tipo: 'coach', usuario: abierto.usuario })} alVolver={() => setAbierto(abierto.desdeCoach ? { tipo: 'coach', usuario: abierto.usuario } : null)}
      />
      {mio && <AsignarAlAtleta atleta={profile} inicial={mio} onCerrar={() => setMio(null)} onAsignado={() => { refresca?.(); cambia('atleta', { tab: 'home' }); }} />}
    </CapaDeLaPagina>
  );
}

export default function Explorar({ userId }) {
  const [abierto, setAbierto] = useState(null); // dentro de la app: { tipo: 'coach' | 'plan', usuario, slug }
  const app = enLaApp();
  const [coaches, setCoaches] = useState(undefined); // undefined = cargando
  const [favorito, setFavorito] = useState(null);
  const [texto, setTexto] = useState('');
  const [deporte, setDeporte] = useState(null);
  const [vista, setVista] = useState('planes');
  const [vez, setVez] = useState(0); // al bloquear a un coach se vuelve a pedir la lista: el servidor ya no lo manda

  useEffect(() => {
    let vivo = true;
    leeExplorar().then((c) => { if (vivo) setCoaches(c); }).catch(() => { if (vivo) setCoaches([]); });
    if (userId) entrenosRecientes(userId, 80).then((e) => { if (vivo) setFavorito(deporteFavorito(e)); }).catch(() => {});
    return () => { vivo = false; };
  }, [userId, vez]);

  const fichas = useMemo(() => deportesQueSalen(coaches ?? [], favorito), [coaches, favorito]);
  const vistos = useMemo(() => coachesParaMostrar(coaches ?? [], { texto, deporte, favorito }), [coaches, texto, deporte, favorito]);
  const planes = useMemo(() => planesDeLosCoaches(vistos, 60), [vistos]);

  if (abierto) return <PaginaEnLaApp abierto={abierto} setAbierto={setAbierto} alBloquear={() => { setAbierto(null); setCoaches(undefined); setVez((n) => n + 1); }} />;
  return (
    <div style={{ background: UI.fondo, minHeight: '100svh' }}>
      <div style={{ padding: 'calc(24px + var(--zona-arriba)) 18px 120px', maxWidth: 1080, margin: '0 auto', fontFamily: FONT, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h1 style={{ margin: 0, paddingRight: 64, fontSize: 30, fontWeight: 800, color: KP.ink, letterSpacing: -0.6 }}>Explorar</h1>

        {coaches === undefined && <div role="status" aria-label="Cargando" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{[0, 1, 2].map((i) => <div key={i} className="kp-skeleton" style={{ height: 120, borderRadius: 22 }} />)}</div>}

        {coaches?.length === 0 && (
          <Grupo>
            <div style={{ textAlign: 'center', padding: '40px 20px' }}>
              <span style={{ width: 56, height: 56, borderRadius: 18, background: KP.blueSoft, color: KP.blue, display: 'inline-grid', placeItems: 'center' }}><Compass size={26} /></span>
              <div style={{ fontSize: 18, fontWeight: 800, color: KP.ink, marginTop: 14 }}>Todavía no hay planes publicados</div>
            </div>
          </Grupo>
        )}

        {coaches?.length > 0 && (
          <>
            <Buscador valor={texto} onCambio={setTexto} marcador="Buscar un coach o un plan" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'space-between' }}>
              {fichas.length > 0 && (
                <BotonElegir
                  etiqueta="Disciplina" valor={deporte ?? 'todas'} marcador="Todas"
                  opciones={[{ valor: 'todas', texto: 'Todas' }, ...fichas.map((d) => ({ valor: d, texto: nombreDeDeporte(d) }))]}
                  onCambio={(v) => setDeporte(v === 'todas' ? null : v)}
                />
              )}
              <span style={{ fontSize: 15.5, fontWeight: 500, color: KP.ink2 }}>{vista === 'planes' ? `${planes.length} ${planes.length === 1 ? 'plan' : 'planes'}` : `${vistos.length} ${vistos.length === 1 ? 'coach' : 'coaches'}`}</span>
              <div style={{ minWidth: 220, flex: '1 1 100%' }}>
                <Segmentado etiqueta="Ver" valor={vista} onCambio={setVista} opciones={[{ valor: 'planes', texto: 'Planes' }, { valor: 'coaches', texto: 'Coaches' }]} />
              </div>
            </div>

            {vistos.length === 0 && <div style={{ textAlign: 'center', padding: '28px 12px', fontSize: 15.5, fontWeight: 600, color: KP.ink2 }}>Nadie coincide con eso. Prueba con otra palabra u otra disciplina.</div>}

            {vista === 'planes' && planes.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: 14 }}>
                {planes.map((p) => (
                  <FilaDePlan
                    key={`${p.coach.usuario}/${p.slug}`} p={p}
                    onClick={() => (app ? setAbierto({ tipo: 'plan', usuario: p.coach.usuario, slug: p.slug }) : window.location.assign(`/@${p.coach.usuario}/${p.slug}`))}
                  />
                ))}
              </div>
            )}

            {vista === 'coaches' && vistos.length > 0 && (
              <Grupo>
                {vistos.map((c) => (
                  <Fila
                    key={c.usuario} izquierda={<Avatar nombre={c.nombre} foto={c.foto} tamano={48} />} texto={c.nombre}
                    detalle={<>{[oficioCorto(c.profesion), deportesDelCoach(c).slice(0, 3).map(nombreDeDeporte).join(' · ') || null, planesTexto(c.n_planes)].filter(Boolean).map((x) => <span key={x} style={{ display: 'block' }}>{x}</span>)}</>}
                    valor={desdeTexto(c) || null} valorTono="neutro"
                    onClick={() => (app ? setAbierto({ tipo: 'coach', usuario: c.usuario }) : window.location.assign(`/@${c.usuario}`))}
                  />
                ))}
              </Grupo>
            )}
          </>
        )}
      </div>
    </div>
  );
}
