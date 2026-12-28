import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Copy, Eye, Loader2, MoreHorizontal, Pencil, Plus, QrCode, Share, Star, Store, Trash2 } from 'lucide-react';
import { T, KP, FONT, UI } from '@/lib/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useConfirmacion } from '@/components/Confirmacion';
import { useAviso } from '@/components/AvisoPasajero';
import FotoDePlan from '@/components/FotoDePlan';
import PantallaCompleta from '@/components/PantallaCompleta';
import { Avatar, Boton, FilaDeHoja, HojaDeAbajo, useCabeceraDeSeccion, useEnBanda } from '@/components/ui';
import MostrarQR from '@/features/admin/MostrarQR';
import { botonPrincipal } from '@/features/misplanes/estilos';
import PaginaDelPlan from '@/features/tienda/PaginaDelPlan';
import { Gratis, compartirPagina } from '@/features/tienda/piezasDelPlan';
import { PrecioEnLinea } from '@/features/tienda/PrecioYCompra';
import AvisosDeCobro from '@/features/vitrina/AvisosDeCobro';
import FichaDelPlanEnVenta from '@/features/vitrina/FichaDelPlanEnVenta';
import TuPagina from '@/features/vitrina/TuPagina';
import { useConCobros } from '@/lib/etapa';
import { enLaApp } from '@/lib/nativo';
import { useRecorridoDePantalla } from '@/lib/useRecorridoDePantalla';
import { ETIQUETA_DE_CONTENIDO, borraBorrador, ligaPublica, listaMiVitrina, retiraPlan } from '@/lib/vitrinaApi';

/* MI VITRINA: los planes que un coach publica (nombre que decidió Andrés, 10 oct 2026; antes se llamaba «menú»). La tiene cualquier profesional.

   VERSIÓN 1, TODO GRATIS (21 dic 2026, tablero «Mi vitrina»): cada plan es una tarjeta con su foto (encima, su estado, editar y «···»), su nombre, qué es, «Gratis», cuántas
   personas lo tienen y un solo botón grande, «Compartir». Un plan que ya tenía precio queda «Fuera de la vitrina» con su precio guardado: no se regala.
   Cuando a este coach le tocan los cobros (`useConCobros`, solo en la web), las tarjetas llevan su precio y arriba salen los avisos de dinero (`AvisosDeCobro`). */

const ESTADOS = {
  borrador: { texto: 'Borrador', fondo: KP.amberSoft, tinta: KP.amber },
  publicado: { texto: 'Publicado', fondo: KP.mintSoft, tinta: KP.mint },
  fuera: { texto: 'Fuera de la vitrina', fondo: T.bg3, tinta: T.text2 },
};
/** Lo que se le dice al coach: con todo gratis, un plan con precio está fuera aunque siga publicado en la base. */
const estadoDe = (plan, conCobros) => (plan.estado === 'borrador' ? 'borrador' : plan.estado === 'publicado' && (plan.gratis || conCobros) ? 'publicado' : 'fuera');
const personas = (n) => `${n} ${n === 1 ? 'persona' : 'personas'}`;
/** «Programa · 12 semanas · 3 días». */
const queEs = (p) => [
  ETIQUETA_DE_CONTENIDO[p.contenido ?? 'programa'],
  p.semanas > 0 ? `${p.semanas} ${p.semanas === 1 ? 'semana' : 'semanas'}` : null,
  p.dias > 0 ? `${p.dias} ${p.dias === 1 ? 'día' : 'días'}` : null,
].filter(Boolean).join(' · ');

const Redondo = ({ etiqueta, onClick, children }) => (
  <button
    type="button" aria-label={etiqueta} onClick={onClick} className="kp-press"
    style={{ width: 34, height: 34, borderRadius: 17, border: 'none', padding: 0, cursor: 'pointer', background: 'rgba(17,19,24,0.38)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', color: '#fff', display: 'grid', placeItems: 'center' }}
  >
    {children}
  </button>
);

function Tarjeta({ plan, conCobros, alEditar, alCompartir, alMas }) {
  const estado = estadoDe(plan, conCobros);
  const e = ESTADOS[estado];
  const conMenu = plan.estado === 'publicado' || (plan.estado === 'borrador' && !plan.version_n);
  return (
    <div style={{ background: UI.tarjeta, borderRadius: 20, boxShadow: UI.sombraGrupo, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'relative', height: 104, background: plan.foto_url ? '#1B1D24' : '#C9D1EC' }}>
        {plan.foto_url && <img src={plan.foto_url} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
        <span style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 6 }}>
          <span style={{ padding: '4px 9px', borderRadius: 8, background: e.fondo, color: e.tinta, fontSize: 12.5, fontWeight: 800 }}>{e.texto}</span>
          {plan.recomendado && <span style={{ padding: '4px 9px', borderRadius: 8, background: '#fff', color: KP.blue, fontSize: 12.5, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Star size={11} fill="currentColor" />Empieza aquí</span>}
        </span>
        <span style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 8 }}>
          <Redondo etiqueta={`Editar ${plan.titulo}`} onClick={() => alEditar(plan)}><Pencil size={15} strokeWidth={2.3} /></Redondo>
          {conMenu && <Redondo etiqueta={`Más de ${plan.titulo}`} onClick={() => alMas(plan)}><MoreHorizontal size={17} strokeWidth={2.6} /></Redondo>}
        </span>
      </div>
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        <div style={{ fontSize: 18, fontWeight: 800, color: KP.ink, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{plan.titulo}</div>
        <div style={{ fontSize: 13.5, fontWeight: 500, color: KP.ink2 }}>{queEs(plan)}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          {plan.gratis ? <Gratis /> : conCobros ? <PrecioEnLinea plan={{ ...plan, precio: plan.precio_mxn }} tamano={22} chico={14} /> : <span />}
          <span style={{ fontSize: 13.5, fontWeight: 600, color: KP.ink2 }}>{personas(plan.suscriptores ?? 0)}</span>
        </div>
        {estado === 'publicado' && (
          <Boton ancho onClick={() => alCompartir(plan)} estilo={{ marginTop: 'auto' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Share size={17} strokeWidth={2.4} /> Compartir</span></Boton>
        )}
      </div>
    </div>
  );
}

const Cuadro = ({ Icono, texto, azul = false, onClick }) => (
  <button type="button" onClick={onClick} className="kp-press" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, border: 'none', background: 'none', padding: '4px 0', cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 600, color: KP.ink }}>
    <span style={{ width: 54, height: 54, borderRadius: 16, background: azul ? KP.blueSoft : UI.relleno, color: azul ? KP.blue : KP.ink, display: 'grid', placeItems: 'center' }}><Icono size={22} strokeWidth={2.2} /></span>
    {texto}
  </button>
);

/** «Compartir»: copiar la liga, enseñar el QR o el menú del teléfono (WhatsApp, Instagram, Mensajes…). */
function HojaDeCompartir({ plan, usuario, alCerrar, alVerQR }) {
  const { avisa } = useAviso();
  const liga = ligaPublica(usuario, plan.slug);
  const copia = async () => {
    try { await navigator.clipboard.writeText(liga); avisa('Liga copiada'); alCerrar(); } catch { avisa('No se pudo copiar la liga'); }
  };
  const mas = async () => { if (await compartirPagina(plan.titulo, usuario, plan.slug) === 'copiada') avisa('Liga copiada'); };
  return (
    <HojaDeAbajo titulo="Compartir" onCerrar={alCerrar}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '14px 0 18px' }}>
        <FotoDePlan src={plan.foto_url} tamano={64} />
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 17, fontWeight: 700 }}>{plan.titulo}</span>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 500, color: KP.ink2, wordBreak: 'break-all', userSelect: 'all' }}>{liga.replace(/^https?:\/\//, '')}</span>
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        <Cuadro Icono={Copy} texto="Copiar" azul onClick={copia} />
        <Cuadro Icono={QrCode} texto="QR" onClick={alVerQR} />
        <Cuadro Icono={MoreHorizontal} texto="Más…" onClick={mas} />
      </div>
    </HojaDeAbajo>
  );
}

export default function MiVitrina() {
  const enBanda = useEnBanda();
  const { profile } = useAuth();
  const pregunta = useConfirmacion();
  const conCobros = useConCobros();
  const usuario = profile?.username ?? '';
  const [planes, setPlanes] = useState(null);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(undefined); // undefined = cerrada · null = plan nuevo · fila = editar
  const [tuPagina, setTuPagina] = useState(false);
  const [compartiendo, setCompartiendo] = useState(null);
  const [mas, setMas] = useState(null); // el plan del menú «···»
  const [qr, setQr] = useState(null);
  const [viendo, setViendo] = useState(null); // en la app: el plan cuya página se ve aquí mismo

  const carga = useCallback(async () => {
    try { setPlanes(await listaMiVitrina()); setError(null); } catch (e) { setError(e?.message ?? 'No se pudo cargar tu vitrina.'); setPlanes((p) => p ?? []); }
  }, []);
  useEffect(() => { carga(); }, [carga]);

  /* La cabecera: «2 planes · 3 personas». */
  useCabeceraDeSeccion(() => {
    if (!planes) return { detalle: null, accion: null };
    return { detalle: `${planes.length} ${planes.length === 1 ? 'plan' : 'planes'} · ${personas(planes.reduce((t, p) => t + (p.suscriptores ?? 0), 0))}`, accion: null };
  }, [planes]);

  const retira = async (plan) => {
    const va = await pregunta({ titulo: '¿Quitar este plan de la vitrina?', detalle: 'Deja de mostrarse en tu página. Quien ya lo tiene lo conserva.', confirmar: 'Sí, quitarlo', peligro: true });
    if (!va) return;
    try { await retiraPlan(plan.id); await carga(); } catch (e) { setError(e?.message ?? 'No se pudo quitar de la vitrina.'); }
  };
  // Un borrador (nunca se publicó) se puede borrar: nadie lo tiene (auditoría p69).
  const borra = async (plan) => {
    const va = await pregunta({ titulo: '¿Borrar este borrador?', detalle: 'Nunca se publicó, así que nadie lo tiene. No se puede deshacer.', confirmar: 'Sí, borrarlo', peligro: true });
    if (!va) return;
    try { await borraBorrador(plan.id); await carga(); } catch (e) { setError(e?.message ?? 'No se pudo borrar.'); }
  };
  // En la app la página se ve aquí mismo, sin salir al navegador.
  const verPagina = (plan) => { if (enLaApp()) setViendo(plan); else window.open(ligaPublica(usuario, plan.slug), '_blank', 'noreferrer'); };
  const recorrido = useRecorridoDePantalla(['vitrina'], { activo: planes !== null });
  const delMenu = (hacer) => () => { const plan = mas; setMas(null); hacer(plan); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontFamily: FONT }}>
      {!enBanda && <div style={{ fontSize: 22, fontWeight: 800, color: T.text, letterSpacing: -0.4 }}>Mi vitrina</div>}
      <button type="button" data-recorrido="publicar-plan" onClick={() => setEditando(null)} style={{ ...botonPrincipal(false), width: '100%', minHeight: 52, fontSize: 16 }}><Plus size={18} /> Publicar un plan</button>
      <button type="button" data-recorrido="tu-pagina" onClick={() => setTuPagina(true)} className="kp-press" style={{ display: 'flex', alignItems: 'center', gap: 14, background: UI.tarjeta, borderRadius: 20, boxShadow: UI.sombraGrupo, border: 'none', padding: '12px 16px', textAlign: 'left', cursor: 'pointer', fontFamily: FONT }}>
        <Avatar nombre={profile?.full_name} foto={profile?.portada_url || profile?.avatar_url} tamano={46} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 16.5, fontWeight: 700, color: KP.ink }}>Tu página</span>
          <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, color: KP.ink2, lineHeight: 1.35 }}>Foto, frase, Sobre mí e Instagram</span>
        </span>
        <ChevronRight size={19} color={KP.ink3} />
      </button>
      {error && <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: KP.dangerSoft, color: KP.danger, fontSize: 14, fontWeight: 700 }}>{error}</div>}
      {conCobros && <AvisosDeCobro hayPublicados={!!planes?.some((p) => p.estado === 'publicado' && !p.gratis)} />}
      {planes === null ? (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.text2, fontWeight: 600, padding: 16 }}><Loader2 size={17} className="spin" /> Cargando…</div>
      ) : planes.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '44px 20px', background: KP.surface, borderRadius: 18, boxShadow: KP.shCard }}>
          <span style={{ width: 56, height: 56, borderRadius: 18, background: T.accentBg, color: T.accent, display: 'inline-grid', placeItems: 'center' }}><Store size={26} /></span>
          <div style={{ fontSize: 17, fontWeight: 800, color: T.text, marginTop: 14 }}>Aquí publicas lo tuyo</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: T.text2, lineHeight: 1.5, margin: '6px auto 0', maxWidth: 340 }}>Escoge un programa, una rutina, un workout o una clase de Mis planes y comparte tu liga.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: 16 }}>
          {planes.map((p) => <Tarjeta key={p.id} plan={p} conCobros={conCobros} alEditar={setEditando} alCompartir={setCompartiendo} alMas={setMas} />)}
        </div>
      )}
      {recorrido.elemento}
      {tuPagina && <TuPagina alCerrar={() => setTuPagina(false)} />}
      {compartiendo && <HojaDeCompartir plan={compartiendo} usuario={usuario} alCerrar={() => setCompartiendo(null)} alVerQR={() => { setQr(compartiendo); setCompartiendo(null); }} />}
      {qr && <MostrarQR liga={ligaPublica(usuario, qr.slug)} nombre={qr.titulo} onCerrar={() => setQr(null)} />}
      {mas && (
        <HojaDeAbajo titulo={mas.titulo} onCerrar={() => setMas(null)}>
          <div style={{ paddingTop: 8 }}>
            {estadoDe(mas, conCobros) === 'publicado' && <FilaDeHoja icono={Eye} texto="Ver página" onClick={delMenu(verPagina)} />}
            {mas.estado === 'publicado' && <FilaDeHoja icono={Trash2} tono="rojo" texto="Quitar de la vitrina" onClick={delMenu(retira)} />}
            {mas.estado === 'borrador' && !mas.version_n && <FilaDeHoja icono={Trash2} tono="rojo" texto="Borrar" onClick={delMenu(borra)} />}
          </div>
        </HojaDeAbajo>
      )}
      {viendo && (
        <PantallaCompleta capa="ventana" zonas="ninguna" franja enPortal style={{ overflowY: 'auto', background: UI.fondo }}>
          <PaginaDelPlan usuario={usuario} slug={viendo.slug} enLaApp propia alVolver={() => setViendo(null)} />
        </PantallaCompleta>
      )}
      {editando !== undefined && (
        <FichaDelPlanEnVenta
          key={editando?.id ?? 'nuevo'} plan={editando} conCobros={conCobros} slugsOcupados={planes?.filter((p) => p.id !== editando?.id).map((p) => p.slug) ?? []}
          alCerrar={(guardado) => { setEditando(undefined); if (guardado) carga(); }}
        />
      )}
    </div>
  );
}
