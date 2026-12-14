import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Activity, CalendarDays, ChevronLeft, HeartPulse, ListChecks, TrendingUp, Upload } from 'lucide-react';
import { LT, KP, FONT, UI } from '@/lib/theme';
import PantallaCompleta from '@/components/PantallaCompleta';
import { analisisDeFuerza } from '@/lib/metricas/fuerza';
import { lecturaParaElAtleta, lunesDe, sumaDias } from '@/lib/metricas/forma';
import { comoEntreno } from '@/lib/metricas/porSerie';
import { calendarioDelPlan, entrenosPorDia } from '@/lib/semanasDelPlan';
import { cambiosDeDia } from '@/lib/cambiosDeDia';
import { reparaCursor } from '@/lib/training-utils';
import { usePlanOpcional } from '@/contexts/PlanContext';
import { DENTRO } from '@/lib/capas';
import Entrenos from './Entrenos';
import ImportarEntrenos from './ImportarEntrenos';
import { AvisoDeFallo, Boton, Cargando, EstadoVacio, Pestanas } from './Piezas';
import Progreso from './Progreso';
import Salud from './Salud';
import Semanas from './Semanas';
import UmbralesDelAtleta from './UmbralesDelAtleta';
import { useMetricas } from './useMetricas';

/* «ENTRENOS Y MÉTRICAS» DE UN ATLETA (canvas «Entrenos y métricas · propuesta», tablero «Ficha», 12 dic 2026): la página que el coach abre desde su ficha, y el atleta desde
   su perfil («Mis entrenos y métricas»), para ver cómo entrena de verdad. Ya no es una ventana encima: en la compu del coach ocupa el lugar de la ficha, con su «‹ Nombre»
   para volver; en el teléfono (y en la app del atleta) es una pantalla completa.

   Cuatro pestañas: Entrenos (una semana a la vez, día por día: `Entrenos.jsx`), Progreso, Semanas y Salud. Importar archivos y los umbrales de pulso se abren desde la
   ficha del coach; en la app del atleta, aquí mismo.

   Andrés (10 oct 2026): «es muy importante (especialmente con el Apple Watch y app instalable) que el coach pueda ver todas las métricas del entrenamiento…
   ritmo cardiaco, etc.»; «se comparte todo»; y que el tablero «sea fácil de entender». Los datos son del atleta: los ve y los puede importar, y los ve quien
   lo atiende (su coach o su equipo). Ver `docs/metricas-del-entrenamiento.md`. */

const PESTANAS = [
  { id: 'entrenos', titulo: 'Entrenos', icono: ListChecks }, { id: 'progreso', titulo: 'Progreso', icono: TrendingUp },
  { id: 'semanas', titulo: 'Semanas', icono: CalendarDays }, { id: 'salud', titulo: 'Salud', icono: HeartPulse },
];
const SEMANAS_ATRAS = 64; // los 15 meses que pide `useMetricas`

/** El plan del atleta en SU app, con la forma que usa esta página. El coach lo manda desde la ficha (`plan`), que ya lo tiene cargado. */
function usePlanPropio() {
  const ctx = usePlanOpcional();
  return useMemo(() => {
    const programas = (ctx?.programas ?? []).map((p) => ({ clave: p.clave, phases: p.phases, kind: p.kind, estructura: p.estructura, creado: p.creado ?? null, profesion: p.profesional?.profesion ?? null, principal: p.esPrincipal }));
    const suyo = programas.find((p) => p.principal) ?? programas[0] ?? null;
    return { programas, clave: suyo?.clave ?? null };
  }, [ctx?.programas]);
}

/** El marco: en la compu del coach, la página donde estaba la ficha; si no, una pantalla completa con «‹» fijo arriba. */
function Marco({ enPagina, volverA, titulo, alVolver, children }) {
  // Al abrir se empieza desde arriba, y al volver la ficha queda a la altura en que estaba.
  useLayoutEffect(() => {
    if (!enPagina) return undefined;
    const antes = window.scrollY;
    window.scrollTo(0, 0);
    return () => window.scrollTo(0, antes);
  }, [enPagina]);
  useEffect(() => {
    if (enPagina) return undefined;
    const alTeclear = (e) => { if (e.key === 'Escape') alVolver(); };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [enPagina, alVolver]);
  const boton = (
    <button
      type="button" onClick={alVolver} className="kp-press"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 46, maxWidth: '100%', padding: '0 18px 0 14px', borderRadius: UI.rBoton, border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 700, background: UI.relleno, color: KP.ink, touchAction: 'manipulation' }}
    >
      <ChevronLeft size={17} style={{ flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{volverA}</span>
    </button>
  );
  const encabezado = <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1.15, color: KP.ink }}>{titulo}</h1>;
  if (enPagina) {
    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: FONT, color: LT.text, '--pegado': '76px', '--hoja-px': '0px', '--hoja-pb': '0px' }}>
        <div>{boton}</div>
        {encabezado}
        <div>{children}</div>
      </div>
    );
  }
  return (
    <PantallaCompleta
      capa="ventana" altoVisible quieta enPortal role="dialog" aria-modal="true" aria-label={titulo} className="animate-fade-in" fondo={UI.fondo} fondoEncabezado={UI.fondo} zonas="arriba"
      encabezado={<div style={{ width: '100%', maxWidth: 1080, margin: '0 auto', boxSizing: 'border-box', padding: '10px 16px 8px' }}>{boton}</div>}
      style={{ fontFamily: FONT, color: LT.text }}
    >
      <div data-hoja-cuerpo style={{ maxWidth: 1080, margin: '0 auto', boxSizing: 'border-box', padding: '6px 16px calc(24px + var(--zona-abajo))', '--pegado': '0px', '--hoja-px': '16px', '--hoja-pb': 'calc(24px + var(--zona-abajo))' }}>
        {encabezado}
        <div style={{ marginTop: 14 }}>{children}</div>
      </div>
    </PantallaCompleta>
  );
}

function Contenido({ atleta, esAtleta, abrirEn, onCerrar, planDelCoach, enPagina }) {
  const m = useMetricas(atleta.id);
  const propio = usePlanPropio();
  const plan = planDelCoach ?? propio;
  const almacen = plan.clave ? `wr:sessions@${plan.clave}` : 'wr:sessions';
  const contenido = useRef(null);
  const [vista, setVistaTal] = useState(abrirEn === 'recuperacion' || abrirEn === 'salud' ? 'salud' : 'entrenos');
  // Al cambiar de pestaña o abrir un panel se empieza desde arriba.
  const arriba = () => (contenido.current?.closest('[data-cuerpo]') ?? window).scrollTo(0, 0);
  const setVista = (v) => { setVistaTal(v); arriba(); };
  const [panel, setPanelTal] = useState(abrirEn === 'importar' || abrirEn === 'umbrales' ? abrirEn : null); // null | 'importar' | 'umbrales'
  const setPanel = (p) => { setPanelTal(p); arriba(); };
  // Dónde está la pestaña Entrenos. `abrirEn: { dia }` abre ese día; `{ semana }` (un lunes), esa semana; si no, la de hoy.
  const [lugar, ponLugar] = useState(() => ({ lunes: lunesDe(abrirEn?.dia ?? abrirEn?.semana ?? m.hoy), dia: abrirEn?.dia ?? null, abierta: undefined }));

  const porDia = useMemo(
    () => entrenosPorDia({ actividades: m.actividades, sesionDe: m.sesionDe, sueltas: m.sesionesSinReloj, almacen, comoEntreno, sinSesiones: !m.deLaApp }),
    [m.actividades, m.sesionDe, m.sesionesSinReloj, almacen, m.deLaApp],
  );
  const programa = plan.programas.find((p) => p.clave === plan.clave) ?? null;
  // Sin lo que marcó en la app no se sabe qué hizo del plan: no se arma (si no, todo saldría como saltado).
  const calendario = useMemo(() => {
    if (!programa || !m.deLaApp) return null;
    // Lo pegado al programa del coach no tiene puntero propio: sigue al del coach.
    const cursor = m.deLaApp[plan.clave && !String(plan.clave).endsWith(':sobre') ? `wr:cursor@${plan.clave}` : 'wr:cursor'] ?? null;
    // Lo que el atleta pasó a otro día («Cambiar de día», 14 dic 2026): cuenta en su día nuevo y en el viejo no sale como saltada.
    const guardados = m.deLaApp[plan.clave ? `wr:dias@${plan.clave}` : 'wr:dias'];
    const cambios = cambiosDeDia({ phases: programa.phases, kind: programa.kind, cursor: reparaCursor(programa.phases, cursor).cursor }, programa.vistaDeRegistros ? programa.vistaDeRegistros(guardados) : guardados);
    return calendarioDelPlan({
      fases: programa.phases, kind: programa.kind, estructura: programa.estructura, creado: programa.creado, hoy: m.hoy, sesiones: m.deLaApp[almacen] ?? {}, cursor, cambios,
    });
  }, [programa, m.deLaApp, m.hoy, almacen, plan.clave]);

  // `abrirEn: { sesion }`: en cuanto carga, la semana y el día en que hizo esa sesión del plan (o, si no está registrada, el día que le tocaba esta semana).
  const [buscaSesion, setBuscaSesion] = useState(abrirEn?.sesion ?? null);
  if (buscaSesion && !m.cargando) {
    setBuscaSesion(null);
    const hecha = [...porDia.entries()].find(([, lista]) => lista.some((x) => x.sesion?.id === buscaSesion));
    const dia = hecha?.[0] ?? calendario?.semana(lunesDe(m.hoy)).dias.find((d) => d.sesiones.some((s) => s.id === buscaSesion))?.dia;
    if (dia) ponLugar({ lunes: lunesDe(dia), dia, abierta: hecha ? hecha[1].find((x) => x.sesion?.id === buscaSesion).clave : undefined });
  }

  const nombre = atleta.full_name || atleta.username || 'Atleta';
  const hayDatos = m.actividades.length > 0 || m.recuperacion.length > 0 || m.sesionesSinReloj.length > 0;
  const fuerza = useMemo(() => analisisDeFuerza(m.guiadas, { hoy: m.hoy }), [m.guiadas, m.hoy]);
  const unidadPeso = atleta.unidad_peso === 'lb' ? 'lb' : 'kg';
  // Cuando lo abre el propio atleta, el veredicto de su recuperación se le dice a él («tu pulso en reposo…»), no a su coach («conviene preguntarle…»).
  const d = useMemo(() => {
    const lectura = esAtleta ? lecturaParaElAtleta(m.d.recuperacion) : null;
    return lectura ? { ...m.d, recuperacion: { ...m.d.recuperacion, veredicto: { ...m.d.recuperacion.veredicto, detalle: lectura.detalle } } } : m.d;
  }, [m.d, esAtleta]);

  const fallos = [
    m.error && { texto: 'No se pudo actualizar. Lo que ves es lo último que cargó.', reintenta: m.recarga },
    plan.fallo && { texto: `No se pudo cargar ${esAtleta ? 'tu' : 'su'} plan. Los entrenos sí se ven.`, reintenta: plan.reintenta },
    m.falloDeLaApp && { texto: `No se pudo leer lo que ${esAtleta ? 'marcaste' : 'marcó'} en la app: faltan ${esAtleta ? 'tus' : 'sus'} sesiones del plan y los ejercicios. Lo del reloj sí se ve.`, reintenta: m.recarga },
  ].filter(Boolean);

  // En la ficha del coach, «Importar» y «Umbrales» se abren directo: al salir se vuelve a la ficha. En la app del atleta viven aquí.
  const sueltoDeLaFicha = !esAtleta && (abrirEn === 'importar' || abrirEn === 'umbrales') && panel === abrirEn;
  const cierraPanel = () => (sueltoDeLaFicha ? onCerrar() : setPanel(null));
  const titulo = panel === 'importar' ? 'Importar entrenos' : panel === 'umbrales' ? 'Umbrales de pulso' : esAtleta ? 'Mis entrenos y métricas' : 'Entrenos y métricas';
  const volverA = panel && !sueltoDeLaFicha ? 'Entrenos y métricas' : esAtleta ? 'Volver' : nombre;

  let cuerpo;
  if (panel === 'importar') {
    cuerpo = (
      <ImportarEntrenos
        atletaId={atleta.id} actividades={m.actividades} esAtleta={esAtleta}
        alTerminar={() => { m.recarga(); setPanel(null); setVista('entrenos'); }} alCancelar={cierraPanel}
      />
    );
  } else if (panel === 'umbrales') {
    cuerpo = m.umbrales ? (
      <UmbralesDelAtleta esAtleta={esAtleta} atletaId={atleta.id} umbrales={m.umbrales} escritos={m.escritos} alGuardar={() => { m.recarga(); cierraPanel(); }} alCancelar={cierraPanel} />
    ) : m.error ? <AvisoDeFallo texto="No se pudieron cargar los umbrales. Revisa tu conexión." onClick={m.recarga} /> : <Cargando />;
  } else if (m.error && !hayDatos) {
    cuerpo = (
      <EstadoVacio icono={Activity} titulo={`No se pudieron cargar ${esAtleta ? 'tus' : 'sus'} entrenos`} texto="Revisa tu conexión y vuelve a intentarlo.">
        <Boton principal onClick={m.recarga}>Reintentar</Boton>
      </EstadoVacio>
    );
  } else if (m.cargando && !hayDatos) {
    cuerpo = <Cargando texto="Cargando los entrenos…" />;
  } else {
    const vacio = (
      <EstadoVacio
        icono={Activity} titulo={esAtleta ? 'Aquí verás cómo entrenas' : `Todavía no hay métricas de ${nombre}`}
        texto={esAtleta
          ? 'Trae tus entrenos del Apple Watch u otro reloj y verás tu pulso, tu ritmo, tu carga y cómo recuperas. Tu coach también los ve.'
          : 'Cuando se importen sus entrenos del reloj (Apple Watch, Garmin, Strava…) verás su pulso, su ritmo, su carga y cómo recupera. Se pueden importar desde su perfil o desde aquí.'}
      >
        <Boton principal icono={Upload} onClick={() => setPanel('importar')}>Importar entrenos</Boton>
      </EstadoVacio>
    );
    const sinNada = !hayDatos && !(vista === 'entrenos' && calendario);
    cuerpo = (
      <>
        {/* Las pestañas se quedan arriba al desplazarse: se salta de una a otra sin volver a subir. */}
        <div style={{ position: 'sticky', top: 'var(--pegado)', zIndex: DENTRO.tope, background: UI.fondo, margin: '-8px calc(var(--hoja-px) * -1) 0', padding: '8px var(--hoja-px)' }}>
          <Pestanas items={PESTANAS} valor={vista} onChange={setVista} etiqueta={esAtleta ? 'Tus entrenos y métricas' : `Secciones de ${nombre}`} />
        </div>
        {esAtleta && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
            <Boton pequeno icono={Upload} onClick={() => setPanel('importar')}>Importar</Boton>
            <Boton pequeno icono={HeartPulse} onClick={() => setPanel('umbrales')}>Umbrales de pulso</Boton>
          </div>
        )}
        <div style={{ marginTop: esAtleta ? 12 : 4 }}>
          {sinNada ? vacio : (
            <>
              {vista === 'entrenos' && (
                <Entrenos
                  lugar={lugar} ponLugar={ponLugar} calendario={calendario} porDia={porDia} plan={plan} hoy={m.hoy} primera={lunesDe(sumaDias(m.hoy, -7 * SEMANAS_ATRAS))} esAtleta={esAtleta}
                  unidadPeso={unidadPeso} atletaId={atleta.id} alBorrado={m.recarga} fallos={fallos}
                />
              )}
              {vista !== 'entrenos' && fallos.length > 0 && <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>{fallos.map((f) => <AvisoDeFallo key={f.texto} texto={f.texto} onClick={f.reintenta} />)}</div>}
              {vista === 'progreso' && <Progreso fuerza={fuerza} guiadas={m.guiadas} hoy={m.hoy} unidadPeso={unidadPeso} />}
              {vista === 'semanas' && <Semanas d={m.d} umbrales={m.umbrales} guiadas={m.guiadas} sinReloj={m.sesionesSinReloj} hoy={m.hoy} unidadPeso={unidadPeso} />}
              {vista === 'salud' && <Salud d={d} recuperacion={m.recuperacion} hoy={m.hoy} esAtleta={esAtleta} />}
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <Marco enPagina={enPagina} volverA={volverA} titulo={titulo} alVolver={panel ? cierraPanel : onCerrar}>
      {m.cargando && hayDatos && <div role="status" aria-label="Actualizando" style={{ /* estilo-ok: barrita de carga */ height: 3, background: `linear-gradient(90deg, ${KP.blue}, transparent)`, borderRadius: 2, marginBottom: 6 }} />}
      <div ref={contenido}>{cuerpo}</div>
    </Marco>
  );
}

/**
 * `atleta`: `{ id, full_name, username }`. `esAtleta`: lo abre el propio atleta (cambia los textos a «tu»).
 * `abrirEn`: `'importar'` o `'umbrales'` para llegar directo a ese panel; `'salud'` (o `'recuperacion'`, su nombre de antes) para abrir en esa pestaña; `{ sesion }`, `{ dia }`
 * (`AAAA-MM-DD`) o `{ semana }` (un lunes) para abrir Entrenos en esa semana y ese día.
 * `plan`: el plan que ya tiene la ficha del coach: `{ programas: [{ clave, phases, kind, estructura, creado, profesion }], clave, fallo, reintenta }`. `clave`: cuál es «su plan».
 * `enPagina`: se dibuja donde está (la compu del coach) en vez de como pantalla completa.
 */
export default function MetricasDelAtleta({ atleta, esAtleta = false, abrirEn = null, onCerrar, plan = null, enPagina = false }) {
  // Con `key` por atleta: al cambiar de persona, todo empieza de cero.
  return <Contenido key={atleta.id} atleta={atleta} esAtleta={esAtleta} abrirEn={abrirEn} onCerrar={onCerrar} planDelCoach={plan} enPagina={enPagina} />;
}
