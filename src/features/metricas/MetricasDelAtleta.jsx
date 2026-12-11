import { useMemo, useRef, useState } from 'react';
import { Activity, ChevronLeft, Settings2, Upload } from 'lucide-react';
import { LT, KP, FONT } from '@/lib/theme';
import HojaFlotante from '@/components/HojaFlotante';
import { duracionTexto } from '@/lib/metricas/formato';
import { analisisDeFuerza } from '@/lib/metricas/fuerza';
import { lecturaParaElAtleta } from '@/lib/metricas/forma';
import { comoEntreno } from '@/lib/metricas/porSerie';
import CargaYForma from './CargaYForma';
import DetalleDeEntreno from './DetalleDeEntreno';
import Fuerza from './Fuerza';
import ImportarEntrenos from './ImportarEntrenos';
import ListaDeEntrenos from './ListaDeEntrenos';
import { Boton, Cargando, EstadoVacio, Pestanas } from './Piezas';
import Recuperacion from './Recuperacion';
import Resumen from './Resumen';
import UmbralesDelAtleta from './UmbralesDelAtleta';
import { useMetricas } from './useMetricas';
import { DENTRO } from '@/lib/capas';

/* LAS MÉTRICAS DE UN ATLETA: la pantalla que el coach abre desde su ficha (y el atleta desde su perfil) para ver cómo entrena de verdad, según su reloj.
   Cuatro pestañas (Resumen, Entrenos, Carga, Recuperación) y una quinta, Fuerza, cuando el atleta ha anotado series con peso en el entreno guiado; el detalle de
   cada entreno, la importación de archivos y los umbrales de pulso.

   Andrés (10 oct 2026): «es muy importante (especialmente con el Apple Watch y app instalable) que el coach pueda ver todas las métricas del entrenamiento…
   ritmo cardiaco, etc.»; «se comparte todo»; y que el tablero «sea fácil de entender». Los datos son del atleta: los ve y los puede importar, y los ve quien
   lo atiende (su coach o su equipo). Ver `docs/metricas-del-entrenamiento.md`. */

const PESTANAS = [
  { id: 'resumen', titulo: 'Resumen' }, { id: 'entrenos', titulo: 'Entrenos' }, { id: 'carga', titulo: 'Carga' }, { id: 'recuperacion', titulo: 'Recuperación' },
];
const PESTANA_DE_FUERZA = { id: 'fuerza', titulo: 'Fuerza' };

function Contenido({ atleta, esAtleta, abrirEn, onCerrar }) {
  const m = useMetricas(atleta.id);
  const contenido = useRef(null);
  const [vista, setVistaTal] = useState(abrirEn === 'recuperacion' ? 'recuperacion' : 'resumen');
  const [detalle, setDetalleTal] = useState(null);
  // Al cambiar de pestaña o abrir un entreno se empieza desde arriba (la hoja ya venía desplazada de la pantalla anterior).
  const arriba = () => contenido.current?.closest('[data-hoja-cuerpo]')?.scrollTo({ top: 0 });
  const setVista = (v) => { setVistaTal(v); arriba(); };
  const setDetalle = (d) => { setDetalleTal(d); arriba(); };
  const [panel, setPanel] = useState(abrirEn === 'importar' ? 'importar' : null); // null | 'importar' | 'umbrales'
  // `abrirEn: { sesion }` (la lista «Esta semana» del coach, 11 dic 2026): en cuanto carga, abre el entreno de esa sesión del plan. Con reloj, el del reloj
  // que se unió a ella; sin reloj, la sesión sola. Si no se encuentra (no se ha subido aún), se queda en el resumen.
  const [buscaSesion, setBuscaSesion] = useState(abrirEn?.sesion ?? null);
  if (buscaSesion && !m.cargando) {
    const conReloj = m.actividades.find((a) => m.sesionDe.get(a.id)?.id === buscaSesion);
    const sola = conReloj ? null : m.sesionesSinReloj.find((s) => s.id === buscaSesion);
    setBuscaSesion(null);
    if (conReloj || sola) setDetalleTal(conReloj ?? comoEntreno(sola));
  }
  const nombre = atleta.full_name || atleta.username || 'Atleta';
  const hayDatos = m.actividades.length > 0 || m.recuperacion.length > 0 || m.sesionesSinReloj.length > 0;
  const fuerza = useMemo(() => analisisDeFuerza(m.guiadas, { hoy: m.hoy }), [m.guiadas, m.hoy]);
  const pestanas = fuerza.hay ? [...PESTANAS, PESTANA_DE_FUERZA] : PESTANAS;
  const unidadPeso = atleta.unidad_peso === 'lb' ? 'lb' : 'kg';
  // Cuando lo abre el propio atleta, el veredicto de su recuperación se le dice a él («tu pulso en reposo…»), no a su coach («conviene preguntarle…»).
  const d = useMemo(() => {
    const lectura = esAtleta ? lecturaParaElAtleta(m.d.recuperacion) : null;
    return lectura ? { ...m.d, recuperacion: { ...m.d.recuperacion, veredicto: { ...m.d.recuperacion.veredicto, detalle: lectura.detalle } } } : m.d;
  }, [m.d, esAtleta]);

  // Los de la lista: los del reloj y también las sesiones guiadas sin reloj (si no, la cabecera decía «0 entrenos» sobre una lista de 5).
  const totalDeEntrenos = m.actividades.length + m.sesionesSinReloj.length;
  const subtitulo = m.cargando && !hayDatos ? '' : `${totalDeEntrenos} ${totalDeEntrenos === 1 ? 'entreno' : 'entrenos'}${m.d.estaSemana?.duracion_s ? ` · esta semana ${duracionTexto(m.d.estaSemana.duracion_s)}` : ''}`;
  const botonDeImportar = (
    <Boton principal icono={Upload} onClick={() => setPanel('importar')}>Importar entrenos</Boton>
  );

  const acciones = (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
      <Boton pequeno icono={Upload} onClick={() => setPanel('importar')}>Importar</Boton>
      <Boton pequeno icono={Settings2} onClick={() => setPanel('umbrales')}>Umbrales de pulso</Boton>
    </div>
  );

  let cuerpo;
  if (panel) {
    cuerpo = (
      <div>
        <button
          type="button" onClick={() => setPanel(null)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 2, padding: '6px 10px 6px 4px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, color: LT.blue, touchAction: 'manipulation' }}
        >
          <ChevronLeft size={18} /> Métricas
        </button>
        {panel === 'importar' && (
          <ImportarEntrenos
            atletaId={atleta.id} actividades={m.actividades} esAtleta={esAtleta}
            alTerminar={() => { m.recarga(); setPanel(null); setVista('entrenos'); }} alCancelar={() => setPanel(null)}
          />
        )}
        {panel === 'umbrales' && m.umbrales && (
          <UmbralesDelAtleta esAtleta={esAtleta} atletaId={atleta.id} umbrales={m.umbrales} escritos={m.escritos} alGuardar={() => { m.recarga(); setPanel(null); }} alCancelar={() => setPanel(null)} />
        )}
      </div>
    );
  } else if (m.error && !hayDatos) {
    cuerpo = (
      <EstadoVacio icono={Activity} titulo="No se pudieron cargar las métricas" texto={m.error}>
        <Boton principal onClick={m.recarga}>Reintentar</Boton>
      </EstadoVacio>
    );
  } else if (m.cargando && !hayDatos) {
    cuerpo = <Cargando texto="Cargando las métricas…" />;
  } else if (detalle) {
    // Un entreno del reloj trae su sesión guiada si se hizo a la vez; una sesión guiada sin reloj (`origen: 'app'`) es solo esa sesión y no se puede borrar de aquí.
    const sesion = detalle.origen === 'app' ? m.sesionesSinReloj.find((s) => s.id === detalle.sesionId) ?? null : m.sesionDe.get(detalle.id) ?? null;
    cuerpo = (
      <DetalleDeEntreno
        key={detalle.id} actividad={detalle} sesion={sesion} unidadPeso={unidadPeso} conStickers={esAtleta} atletaId={atleta.id}
        alVolver={() => setDetalle(null)} puedeBorrar={detalle.origen !== 'app'} alBorrado={() => { setDetalle(null); m.recarga(); }}
      />
    );
  } else if (!hayDatos) {
    cuerpo = (
      <>
        <EstadoVacio
          icono={Activity} titulo={esAtleta ? 'Aquí verás cómo entrenas' : `Todavía no hay métricas de ${nombre}`}
          texto={esAtleta
            ? 'Trae tus entrenos del Apple Watch u otro reloj y verás tu pulso, tu ritmo, tu carga y cómo recuperas. Tu coach también los ve.'
            : 'Cuando se importen sus entrenos del reloj (Apple Watch, Garmin, Strava…) verás su pulso, su ritmo, su carga y cómo recupera. Se pueden importar desde su perfil o desde aquí.'}
        >
          {botonDeImportar}
        </EstadoVacio>
      </>
    );
  } else {
    cuerpo = (
      <>
        {/* Las pestañas se quedan arriba al desplazarse: el coach salta de una a otra sin volver a subir. */}
        <div style={{ position: 'sticky', top: 'calc(var(--hoja-pt, 0px) * -1)', zIndex: DENTRO.tope, background: LT.bg, margin: 'calc(var(--hoja-pt, 0px) * -1) calc(var(--hoja-px, 18px) * -1) 0', padding: 'calc(var(--hoja-pt, 0px) + 2px) var(--hoja-px, 18px) 8px' }}>
          <Pestanas items={pestanas} valor={vista} onChange={setVista} etiqueta="Métricas" />
        </div>
        {acciones}
        <div style={{ marginTop: 16 }}>
          {vista === 'resumen' && <Resumen d={d} umbrales={m.umbrales} alAbrir={setDetalle} alIrA={setVista} esAtleta={esAtleta} sesiones={m.sesionesSinReloj} sesionDe={m.sesionDe} />}
          {vista === 'entrenos' && <ListaDeEntrenos d={m.d} hoy={m.hoy} alAbrir={setDetalle} puedeImportar alImportar={botonDeImportar} sesiones={m.sesionesSinReloj} />}
          {vista === 'carga' && <CargaYForma d={m.d} />}
          {vista === 'recuperacion' && <Recuperacion d={d} recuperacion={m.recuperacion} hoy={m.hoy} esAtleta={esAtleta} />}
          {vista === 'fuerza' && <Fuerza a={fuerza} hoy={m.hoy} unidadPeso={unidadPeso} />}
        </div>
      </>
    );
  }

  return (
    <HojaFlotante titulo={esAtleta ? 'Mis métricas' : `Métricas · ${nombre}`} subtitulo={subtitulo} onCerrar={onCerrar} ancho={1080}>
      <div ref={contenido} style={{ color: LT.text, background: 'transparent' }}>
        {m.cargando && hayDatos && <div role="status" style={{ /* estilo-ok: barrita de carga */ position: 'sticky', top: 0, height: 3, background: `linear-gradient(90deg, ${KP.blue}, transparent)`, borderRadius: 2, marginBottom: 6 }} />}
        {cuerpo}
      </div>
    </HojaFlotante>
  );
}

/** `atleta`: `{ id, full_name, username }`. `esAtleta`: lo abre el propio atleta (cambia los textos). `abrirEn`: `'importar'` para llegar directo a traer archivos, `'recuperacion'` para abrir en esa pestaña. */
export default function MetricasDelAtleta({ atleta, esAtleta = false, abrirEn = null, onCerrar }) {
  // Con `key` por atleta: al cambiar de persona, todo empieza de cero.
  return <Contenido key={atleta.id} atleta={atleta} esAtleta={esAtleta} abrirEn={abrirEn} onCerrar={onCerrar} />;
}
