import { conHibrido } from '@/lib/hibridoAlAtleta';
import { ponPantalla } from '@/lib/fallasDeLaApp';
import { Fragment, useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import {
  ChevronRight, ChevronLeft, Calendar, Lock,
  Check, X, Calculator, TrendingUp, Edit3, Layers,
  Clock, Dumbbell, Heart, Play, CalendarDays,
  Home as HomeIcon,
  Repeat, Scale, LineChart as LineChartIcon,
  MessageCircle, Timer, HeartPulse, Moon, Upload, Activity, Compass, CircleDot,
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { useIsDesktop, useIsWide } from '@/lib/useViewport';
import { T, FONT, NUM_STYLE, LT, tipoDeSesion, KP, UI, letraDeCampo } from '@/lib/theme';
import { usePlan, ComoPrograma } from '@/contexts/PlanContext';
import { usePerfilDeLaVista } from '@/contexts/VistaContext';
import { useRecuperacionReciente } from '@/lib/useRecuperacionReciente';
import AbreMetricas from '@/features/metricas/AbreMetricas';
import {
  sessionIdFor, calc1RM, today, isLoadedExercise, resolveCursor, findPreviousWeight, historialDePeso, formatIntensity, weekdayToday, weekdayLabel,
  esDescanso, diasDeEstaSemana, semanasPorDelante, reanudarPlan, semanaGlobal, diasDeLaSemana, claveDeDia,
} from '@/lib/training-utils';
import HojaFlotante from '@/components/HojaFlotante';
import { aKilos, desdeKilos, etiquetaUnidad } from '@/lib/unidades';
import { maximoParaHome, useUnRM } from '@/lib/unRM';
import { portadaParaAtleta, videosParaAtleta } from '@/lib/videos';
import { useAppState, useStorage } from '@/contexts/AppStateContext';
import { useMarcadorAlDia } from '@/features/training/useMarcadorAlDia';
import { useArranqueDeProgramas } from '@/features/training/useArranqueDeProgramas';
import { useDiaDeHoy } from '@/lib/useDiaDeHoy';
import { useEsperaDeArranque } from '@/lib/useEsperaDeArranque';
import { pideAbrirEntreno, hayEntrenoPendiente } from '@/lib/entrenoPendiente';
import { preparaAudio } from '@/lib/pitidos';
import { altaReciente } from '@/lib/comoVa';
import { FiltroDeAutor, EtiquetaDeAutor } from '@/features/training/EquipoDelAtleta';
import AvisoDeInvitacion from '@/features/training/AvisoDeInvitacion';
import { HojaDeBiblioteca, TarjetaDeBiblioteca } from '@/features/training/BibliotecaDeClases';
import AvisosDeCompra from '@/features/training/AvisosDeCompra';
import EntrenoLibre from '@/features/libre/EntrenoLibre';
import TiraDeSemana, { fechaDeLaSemana } from '@/features/training/home/TiraDeSemana';
import BotonHoy from '@/features/training/BotonHoy';
import TiraDeEntrenar from '@/features/training/TiraDeEntrenar';
import { fechaDePagina, paginaDeFecha, semanasDeEntrenar, textoDelDia } from '@/lib/tiraDeEntrenar';
import { HoyTeToca, HoyTeTocaEquipo, HoyDescansas, HoyEnPausa } from '@/features/training/home/HoyTeToca';
import { RelojEnHome } from '@/features/reloj/TarjetasDelReloj';
import { EntrenoEnElReloj, PlanAlReloj } from '@/features/reloj/RelojSinTelefono';
import { textoDeSemana } from '@/lib/vaEn';
import AvisoDelCoach from '@/features/training/AvisoDelCoach';
import TuPrograma from '@/features/training/programa/TuPrograma';
import { Cuadrito, FranjaDeSalud } from '@/features/training/home/Cuadros';
import Saludo from '@/features/training/home/Saludo';
import TeEstaArmando from '@/features/training/home/TeEstaArmando';
import TarjetaTuPlan from '@/features/training/home/TarjetaTuPlan';
import { useEntrenosRecientes } from '@/features/libre/useEntrenoLibre';
import { resumenDeLaSemana as semanaDeEntrenosLibres } from '@/lib/semanaLibre';
import { hoyLocal } from '@/lib/metricas/forma';
import { abrePerfil } from '@/lib/abrePerfil';
import { ponCorriendo, ponFaltas, usePedido } from '@/lib/recorridosEstado';
import { useRecorridoDePantalla } from '@/lib/useRecorridoDePantalla';
import { Boton, Grupo, Fila, IconoDeFila, TarjetaHeroe, Deslizador, EntradaNumero, Pastilla, BarraLateral } from '@/components/ui';

const Explorar = lazy(() => import('@/features/explorar/Explorar'));
const HojaElegirPlan = lazy(() => import('@/features/modo/HojaElegirPlan'));
const EntradaPendiente = lazy(() => import('@/features/tienda/EntradaPendiente'));
import {
  autorDe, autoresDe, entradasDeHoy, escribeRegistro, etiquetaDePrograma, nombreCorto, registrosDe,
  normalizaDia, resumenDeLaSemana, semanaUnificada, claveDeCursor, cursorDePrograma, programaBase,
  cambiosDePrograma, planConSuPuntero, sesionesDeHoy,
} from '@/lib/programas';
import { aFecha, lineaDelPlan, sesionEnElPlan, textoReprogramado } from '@/lib/cambiosDeDia';
import { CambiarDeDiaProvider, useCambiarDeDia } from '@/features/training/CambiarDeDia';
import FichaEjercicio from '@/features/training/FichaEjercicio';
import TarjetaDeSesion from '@/features/training/TarjetaDeSesion';
import { MarcarComoHecha, useBotonesDeLaSesion } from '@/features/training/BotonDelEntreno';
import PaginaDeSesionGlobal from '@/features/training/PaginaDeSesionGlobal';
import TarjetaDeClase from '@/features/training/TarjetaDeClase';
import ListaDeLaSesion from '@/features/training/ListaDeLaSesion';
import { claseDe, duracionTexto } from '@/lib/clases';
import { relojAMedias } from '@/lib/relojGuardado';
import Portada from '@/components/Portada';
import TarjetaDeVideo from '@/features/training/TarjetaDeVideo';
import BotonEntendido from '@/components/BotonEntendido';
import {
  minutosDelNombre, sinDuracion, sesionesDelTitulo, textoDeSesiones,
  hermanasDelDia, juntaPorDia, sesionQueRepite,
} from '@/lib/sesiones';
import { setTag, groupIntoSets } from '@/lib/setsDeUnaSesion';
import { aspectoDelTipo } from '@/lib/aspectoDelTipo';
import { plural, rondasQueDecir } from '@/lib/plural';
import { textoMeta, textoDeHecho, cargaEnSuUnidad } from '@/lib/medidas';
import {
  formatoDeMiembros, expande, resumenDeFormato, textoDeResultado, tramosDeTrabajo,
} from '@/lib/formatos';
import { LEVANTAMIENTOS, cargaPorPorcentaje } from '@/lib/cargaPorcentaje';
import { vueltasDe, ejercicioDeVuelta, vueltasAnotadas } from '@/lib/porVuelta';
import { avanceDelEjercicio } from '@/lib/fichaDeSeries';
import CapsulaDelEntreno, { ALTO_DE_LA_CAPSULA } from '@/features/training/CapsulaDelEntreno';
import { elEntrenoEnCurso } from '@/lib/entrenoEnCurso';
import { diaDeLaSesion } from '@/lib/entrenosDelPlan';
import { cierreSolo, pasosDeLaSesion } from '@/lib/entreno';
import { borraRecorrido, rutaDelTelefono } from '@/features/training/useRecorrido';
import { sesionConCardio } from '@/lib/recorrido';
import { lapsosDe, comoEjercicio, tramosDeLapsos, hayLapsos } from '@/lib/lapsos';
import RelojDelBloque from '@/features/training/RelojDelBloque';
import ResultadoDelBloque from '@/features/training/ResultadoDelBloque';
import { useAuth } from '@/contexts/AuthContext';
import { useMensajes } from '@/contexts/MensajesContext';
import { NumeroRojo } from '@/features/mensajes/piezas';
import MensajesDelAtleta from '@/features/mensajes/MensajesDelAtleta';
import { useModo } from '@/contexts/ModoContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { esArranque, guardaLugar, leeLugar } from '@/lib/lugar';
import { useLugar, useScrollLugar } from '@/lib/useLugar';
import { BarraDeLaApp } from '@/features/libre/barraDeLaApp';
import PantallaCompleta, { Fijo } from '@/components/PantallaCompleta';

/* Las pestañas de la app del atleta. Sirve para desconfiar de la que se guardó al refrescar: una pestaña que
   ya no existe (antes había también 'wellness', 'oneRM' y 'science') dejaría la pantalla en blanco.

   Andrés, 7 oct 2026: la barra de abajo pasa de cinco botones a tres (Home · Entrenar · Mensajes). Bienestar,
   1RM ya no son pestañas: son tarjetas de Home que se abren como hoja encima (`hoja`; «Ciencia» se quitó el 26 oct 2026). Los pacientes
   de un fisio no calculan 1RM: eso es de quien levanta pesas (Andrés, 29 sep 2026); sus datos de 1RM, si los
   hubiera, no se borran. */
const PESTANAS = ['home', 'plan', 'messages', 'explore'];

// Texto fijo que cambia con el oficio de quien atiende (ver `lib/palabras.js`),
// para los componentes que se escriben sin cuerpo y no tienen dónde llamar al hook.
const Palabra = ({ children }) => {
  const { t } = usePalabras();
  return t(children);
};
// Lo que solo tiene sentido si NO atiende un fisio (el 1RM).
const Sin1RM = ({ children }) => {
  const { salud } = usePalabras();
  return salud ? null : children;
};

/* La llave con la que se guarda un día del plan. En un plan por fases, cada día
   del plan tiene la suya. En una rutina que se repite, cada semana del
   CALENDARIO es un registro nuevo: si no, marcar el lunes lo dejaba marcado
   todos los lunes, y los pesos de una semana pisaban los de la anterior.
   `fecha`: un día de la semana que se mira, si no es esta (la tira de «Entrenar» con equipo). */
const useIdDeSesion = (fecha) => {
  const { kind } = usePlan();
  return useCallback((phaseId, weekNum, dayIdx) => sessionIdFor(kind, phaseId, weekNum, dayIdx, fecha), [kind, fecha]);
};

// Global timeline shown across all internal views
function TarjetaProgreso({ nombre, historial, unidad, onCerrar }) {
  const u = etiquetaUnidad(unidad);
  const valores = historial.map((h) => desdeKilos(h.kilos, unidad));
  const max = valores.length ? Math.max(...valores) : 0;
  const min = valores.length ? Math.min(...valores) : 0;
  const primero = valores[0];
  const ultimo = valores[valores.length - 1];
  const cambio = valores.length > 1 ? Math.round((ultimo - primero) * 10) / 10 : null;

  return (
    <PantallaCompleta capa="ventana" enPortal
      onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}
      /* Tarjeta FLOTANTE, no hoja pegada abajo. Andrés, 18 sep 2026: "no me
         gusta cómo la ventanita de mi progreso sale así como de abajo, me
         gustaría más como card flotante". Subirla al centro también la separa
         de las hojas que sí son hojas (opciones, programa), que salen de abajo
         a propósito: ahí el gesto es "asomarse", aquí es "mira este dato". */
      style={{
        background: 'rgba(9,11,16,.5)',
        display: 'grid', placeItems: 'center', padding: 18, fontFamily: FONT,
      }}
    >
      <div
        className="animate-fade-in"
        style={{
          width: '100%', maxWidth: 420, background: LT.surface,
          borderRadius: 24, padding: 18,
          maxHeight: 'min(78svh, 640px)', overflowY: 'auto',
          boxShadow: '0 24px 60px rgba(9,11,16,0.28), 0 2px 8px rgba(9,11,16,0.10)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: LT.text2 }}>
              Tu progreso
            </div>
            <div style={{ fontSize: 17, fontWeight: 800, color: LT.text, lineHeight: 1.25, marginTop: 3, overflowWrap: 'anywhere' }}>
              {nombre}
            </div>
          </div>
          <button
            type="button" onClick={onCerrar} aria-label="Cerrar"
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: LT.text3, padding: 4, flexShrink: 0 }}
          >
            <X size={20} />
          </button>
        </div>

        {historial.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '26px 12px' }}>
            <Scale size={30} color={LT.text3} style={{ opacity: 0.45 }} />
            <div style={{ marginTop: 10, fontSize: 13.5, color: LT.text2, fontWeight: 600, lineHeight: 1.5 }}>
              Todavía no has anotado ningún peso aquí.<br />
              En cuanto anotes el primero, empiezas a ver tu progreso.
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 9, marginBottom: 15 }}>
              <div style={{ flex: 1, background: LT.bg, borderRadius: 13, padding: '11px 13px' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: LT.text2 }}>Último</div>
                <div style={{ fontSize: 19, fontWeight: 800, color: LT.text, marginTop: 3, ...NUM_STYLE }}>{ultimo} <span style={{ fontSize: 12, color: LT.text3 }}>{u}</span></div>
              </div>
              <div style={{ flex: 1, background: LT.bg, borderRadius: 13, padding: '11px 13px' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: LT.text2 }}>Tu máximo</div>
                <div style={{ fontSize: 19, fontWeight: 800, color: LT.text, marginTop: 3, ...NUM_STYLE }}>{max} <span style={{ fontSize: 12, color: LT.text3 }}>{u}</span></div>
              </div>
            </div>

            {cambio !== null && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 8, marginBottom: 15,
                background: cambio > 0 ? LT.mint + '14' : LT.bg, borderRadius: 12, padding: '10px 13px',
                fontSize: 13, fontWeight: 700, color: cambio > 0 ? LT.mint : LT.text2,
              }}>
                <TrendingUp size={15} />
                {cambio > 0
                  ? `Has subido ${cambio} ${u} desde la primera vez`
                  : cambio < 0
                    ? `${Math.abs(cambio)} ${u} menos que la primera vez`
                    : 'Mismo peso que la primera vez'}
              </div>
            )}

            {valores.length > 1 && (
              <div style={{ height: 120, marginBottom: 14 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historial.map((h, i) => ({ i: i + 1, peso: valores[i] }))}>
                    <XAxis dataKey="i" hide />
                    <YAxis domain={[Math.floor(min * 0.92), Math.ceil(max * 1.08)]} hide />
                    <Tooltip
                      formatter={(v) => [`${v} ${u}`, 'Peso']}
                      labelFormatter={(i) => `Vez ${i}`}
                      contentStyle={{ borderRadius: 10, border: 'none', fontSize: 12, fontFamily: FONT }}
                    />
                    <Line type="monotone" dataKey="peso" stroke={LT.blue} strokeWidth={2.5} dot={{ r: 3, fill: LT.blue }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            <div style={{ fontSize: 13, fontWeight: 700, color: LT.text2, marginBottom: 7 }}>
              Cada vez que lo hiciste
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {[...historial].reverse().map((h, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '9px 2px',
                  borderTop: i === 0 ? 'none' : `1px solid ${LT.border}`,
                }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: LT.text2, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {h.donde}
                  </span>
                  <span style={{ fontSize: 14.5, fontWeight: 800, color: LT.text, flexShrink: 0, ...NUM_STYLE }}>
                    {desdeKilos(h.kilos, unidad)} <span style={{ fontSize: 11, color: LT.text3, fontWeight: 700 }}>{u}</span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </PantallaCompleta>
  );
}

/**
 * Control de − y + para anotar en el gimnasio.
 *
 * Por qué no un campo de texto: entre serie y serie, con las manos ocupadas y
 * el teléfono a medio metro, abrir el teclado numérico para subir de 70 a 75
 * son cuatro acciones. Aquí es un toque. El campo del centro sigue siendo
 * escribible para el que quiera poner un número raro de un jalón.
 *
 * `paso` va en la unidad que ve el atleta, no en kilos: 2,5 kg o 5 lb, que es
 * como suben de verdad los discos.
 */
/** Dato suelto del ejercicio. Solo se pinta si el coach lo puso. */
function Chip({ children, fuerte }) {
  return (
    <span style={{
      fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 7,
      background: fuerte ? LT.blueSoft : LT.surface2,
      color: fuerte ? LT.blue : LT.text2, whiteSpace: 'nowrap', ...NUM_STYLE,
    }}>{children}</span>
  );
}

const ExerciseRow = ({ ex, idx, num, sessionData, sessionKey, sessionsData, phaseColor, onAbrirFicha, oneRMs, sinDescanso = false, momento = null, avance = null }) => {
  const { phases: PLAN, resolveExercise, medias, kind } = usePlan();
  const { perfil: profile } = usePerfilDeLaVista();
  const { salud } = usePalabras();
  const unidad = profile?.unidad_peso || 'kg';
  const u = etiquetaUnidad(unidad);
  // Cuando el plan dice «75%», los kilos que son (de SU 1RM). Los pacientes de un fisio no tienen 1RM.
  const kilosDe = (e) => { const c = salud ? null : cargaPorPorcentaje(e, oneRMs, unidad); return c && !c.falta ? c.texto : null; };
  const [progresoAbierto, setProgresoAbierto] = useState(false);
  const exData = sessionData?.exercises?.[idx] || {};
  const pc = phaseColor || LT.blue;
  const repertoire = resolveExercise(ex);
  // La foto y el video que le tocan a ESTA persona: puede haber una puesta solo
  // para ella, una de su género, o la general. Nunca se lee el campo del
  // ejercicio a pelo, porque entonces el trabajo del coach no se vería.
  const portada = portadaParaAtleta(repertoire, medias, profile);
  const misVideos = videosParaAtleta(repertoire, medias, profile);


  const previous = useMemo(() => {
    if (ex.isNote || !ex.name) return null;
    // El de la vez pasada: el que acaba de anotar hoy no es "antes".
    return findPreviousWeight(PLAN, sessionsData, ex.name, { kind, actual: sessionKey });
  }, [PLAN, ex.name, ex.isNote, sessionsData, kind, sessionKey]);

  const historial = useMemo(() => {
    if (ex.isNote || !ex.name) return [];
    return historialDePeso(PLAN, sessionsData, ex.name, kind);
  }, [PLAN, ex.name, ex.isNote, sessionsData, kind]);

  if (ex.isNote) {
    // Una nota que el coach dejó en blanco no se enseña: era un recuadro azul sin texto (auditoría p73).
    if (!String(ex.text ?? '').trim()) return null;
    return (
      <div style={{
        margin: '8px 0', padding: '10px 14px',
        background: LT.blueSoft, borderRadius: 10,
        fontSize: 13, fontWeight: 700,
        color: LT.blue,
      }}>{ex.text}</div>
    );
  }

  const showWeightInput = isLoadedExercise(ex);
  // Un peso fijo («20 kg») se ve en la unidad de quien entrena; lo demás, como lo escribió el coach.
  const cargaQueDecir = (e) => cargaEnSuUnidad(e, unidad) ?? formatIntensity(e.intensity);
  /* CUANDO CAMBIA DE UNA VUELTA A OTRA (10 al 60 %, 8 al 70 %…), cada vuelta va en SU renglón, con su
     número delante. Nunca en una sola línea «10-8-6-4»: así se escribe un drop set (Andrés, 5 oct 2026). */
  const vueltas = vueltasDe(ex);
  /* LOS LAPSOS (Andrés, 8 oct 2026): un ejercicio con varios lapsos seguidos —Correr: 800 m a 4:34, luego 2 min a 6:39—
     los enseña en orden, uno por renglón y con su número, igual que las vueltas. Con un solo lapso se lee como una línea
     de siempre. Cada lapso trae su propio descanso, así que no hay chip de descanso del ejercicio. */
  const lapsosDelEj = lapsosDe(ex);
  const lapsos = lapsosDelEj && lapsosDelEj.length > 1 ? lapsosDelEj : null;
  // El descanso lo escribe el coach en el editor de sesión. Antes lo adivinaba
  // `inferRest` leyendo el nombre del ejercicio, y el atleta lo leía como si
  // fuera una indicación de su entrenador. Si el coach no lo puso, no se
  // muestra nada: inventarle un descanso es peor que no darle ninguno.
  // En un Set con reloj (AMRAP, Tabata…) el descanso lo marca el reloj: el del ejercicio, si quedó guardado, no se enseña.
  const rest = sinDescanso ? null : ((ex.descanso || '').trim() || null);

  /* Los datos se pintan SOLO si el coach los puso. Nada de "—" ni de campos
     vacíos esperando: si no configuró la intensidad o el descanso, esa línea
     no existe. Petición de Andrés, y es lo correcto — un hueco vacío se lee
     como un fallo de la app. */
  // «descanso 150 seg», no «150 seg» suelto: junto a «5 reps» una cifra sin nombre se lee como lo que dura el ejercicio.
  // Y a qué momento se refiere: «27 seg · entre ejercicios», «1 min · entre vueltas» (23 oct 2026: antes decía solo «descanso 1 min» y no se sabía de cuál).
  const descansoChip = rest ? `descanso ${rest}${momento ? ` · ${momento}` : ''}` : null;
  const chips = (vueltas ? [descansoChip] : lapsos ? [] : [textoMeta(ex), cargaQueDecir(ex) || null, descansoChip]).filter(Boolean);
  const kilos = vueltas || lapsos ? null : kilosDe(ex);
  // Lo que se enseña renglón por renglón: las vueltas distintas o los lapsos, cada uno con lo suyo.
  const renglones = vueltas
    ? vueltas.map((f) => ({ ej: ejercicioDeVuelta(ex, f), despues: null }))
    : lapsos ? lapsos.map((l) => ({ ej: comoEjercicio(ex, l), despues: l.descanso ? `descanso ${l.descanso}` : null })) : null;

  const pesoAnterior = showWeightInput && previous
    ? `${desdeKilos(previous.weight, unidad)} ${u}` : null;

  // Lo que ya quedó anotado hoy, en una línea. Vacío = todavía no hay nada. Con vueltas distintas: cuántas
  // lleva y la más pesada (que es el resumen que guarda el ejercicio).
  const hechas = vueltas ? vueltasAnotadas(exData, vueltas.length) : 0;
  const anotado = (vueltas
    ? [hechas ? `${hechas} de ${vueltas.length} vueltas` : null, exData.weight ? `${desdeKilos(exData.weight, unidad)} ${u}` : null]
    : [
      textoDeHecho(exData.repsHechas, exData.unidadHecha),
      exData.weight ? `${desdeKilos(exData.weight, unidad)} ${u}` : null,
    ]).filter(Boolean).join(' · ');

  return (
    <div style={{ padding: '11px 12px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11 }}>
        {/* La miniatura y el nombre abren la ficha con el video en grande. */}
        <button
          type="button"
          onClick={onAbrirFicha}
          style={{
            flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-start', gap: 11,
            background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
            fontFamily: FONT, textAlign: 'left',
          }}
        >
          <span style={{
            width: 52, height: 52, borderRadius: 11, flexShrink: 0, position: 'relative',
            overflow: 'hidden', display: 'grid', placeItems: 'center',
            background: (portada || misVideos.length) ? '#0E1015' : pc + '14',
          }}>
            {(portada || misVideos.length > 0) ? (
              <>
                {/* Sin foto de portada vale el primer fotograma de su video: el
                    recuadro deja de estar vacío y enseña el ejercicio de verdad. */}
                <Portada
                  foto={portada}
                  video={misVideos[0]?.url}
                  desde={misVideos[0]?.inicio}
                  hasta={misVideos[0]?.fin}
                  style={{ position: 'absolute', inset: 0 }}
                />
                {misVideos.length > 0 && (
                  <span style={{
                    position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
                    background: 'rgba(0,0,0,0.25)', color: '#fff',
                  }}>
                    <Play size={16} fill="#fff" />
                  </span>
                )}
              </>
            ) : (
              <span style={{ fontSize: 15, fontWeight: 800, color: LT.text3, ...NUM_STYLE }}>{num}</span>
            )}
          </span>

          <span style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
            <span style={{
              display: 'block', fontSize: 15.5, fontWeight: 700, color: LT.text,
              lineHeight: 1.25, overflowWrap: 'anywhere',
            }}>
              {ex.name}
            </span>
            {renglones && (
              <span style={{ display: 'block', marginTop: 5 }}>
                {renglones.map(({ ej: deLaVuelta, despues }, j) => {
                  const queHacer = [textoMeta(deLaVuelta), cargaQueDecir(deLaVuelta)].filter(Boolean).join(' · ');
                  const susKilos = kilosDe(deLaVuelta);
                  return (
                    <span key={j} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '2.5px 0', fontSize: 13, lineHeight: 1.35, ...NUM_STYLE }}>
                      <span style={{ width: 12, flexShrink: 0, textAlign: 'center', fontSize: 11.5, fontWeight: 800, color: LT.text3 }}>{j + 1}</span>
                      <span style={{ fontWeight: 600, color: LT.text2 }}>
                        {queHacer || (susKilos || despues ? '' : '—')}
                        {susKilos && queHacer ? ' · ' : ''}
                        {/* Sin partirse: «≈ 105» en un renglón y «kg» en el siguiente no se lee. */}
                        {susKilos && <b style={{ fontWeight: 800, color: LT.blue, whiteSpace: 'nowrap' }}>{susKilos}</b>}
                        {/* En lapsos, lo que descansa tras ese lapso va al final del renglón. */}
                        {despues ? `${queHacer || susKilos ? ' · ' : ''}${despues}` : ''}
                      </span>
                    </span>
                  );
                })}
              </span>
            )}
            {(chips.length > 0 || kilos || avance?.hechas > 0) && (
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                {/* Lo marcado con ✓ en la ficha o en la guía (16 dic 2026, `avanceDelEjercicio`): azul mientras falta, verde completo. */}
                {avance?.hechas > 0 && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 9px', borderRadius: 999, fontSize: 12.5, fontWeight: 800, ...NUM_STYLE,
                    background: avance.hechas >= avance.total ? KP.mintSoft : LT.blueSoft, color: avance.hechas >= avance.total ? '#047857' : LT.blue,
                  }}
                  >
                    {avance.hechas >= avance.total && <Check size={12} strokeWidth={3} />}{avance.hechas} de {avance.total} {avance.palabra}
                  </span>
                )}
                {chips.map((c) => <Chip key={c}>{c}</Chip>)}
                {kilos && <Chip fuerte>{kilos}</Chip>}
              </span>
            )}
          </span>

          <ChevronRight size={18} color={LT.text3} style={{ flexShrink: 0, marginTop: 17 }} />
        </button>
      </div>

      {/* Pie de la fila: lo anotado y la puerta al historial.

          ANTES iban aquí dos ruedas de + y − dentro de la lista. Andrés, 17 sep
          2026: "mira lo saturada que se ve" comparada con la app que usa de
          referencia, donde la fila es miniatura, nombre y dos etiquetas, y lo
          que se anota se anota al abrir el ejercicio. La fila vuelve a tener la
          altura de una fila; anotar es tocarla. */}
      {/* Sin «Sin anotar» en gris (Andrés, 29 sep 2026, sobre otras letras grises
          que no servían de nada): se repetía en CADA ejercicio, entre 4 y 10
          veces por pantalla, para decir lo que ya dice la ausencia de la pastilla
          azul de «Hoy: …». Sin nada anotado, el pie solo lleva el enlace. */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: anotado ? 'space-between' : 'flex-end',
        // Con vueltas la pastilla es más larga («Hoy: 2 de 2 vueltas · 120 kg»): en un teléfono angosto
        // baja el enlace a su propio renglón en vez de partirse la pastilla en dos.
        flexWrap: 'wrap', gap: '6px 10px', marginTop: 9, paddingTop: 9, borderTop: `1px solid ${LT.border}`,
      }}>
        {anotado && (
          <span style={{
            fontSize: 12, fontWeight: 800, color: LT.blue, background: LT.blueSoft,
            padding: '4px 9px', borderRadius: 7, whiteSpace: 'nowrap', ...NUM_STYLE,
          }}>
            Hoy: {anotado}
          </span>
        )}

        <button
          type="button"
          onClick={() => setProgresoAbierto(true)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0, flexShrink: 0, marginLeft: 'auto',
            border: 'none', background: 'transparent', padding: 0, cursor: 'pointer',
            // Al dedo (p90): 44 px de alto sin mover nada (el margen negativo devuelve el espacio).
            minHeight: 44, marginBlock: -14,
            fontFamily: FONT, fontSize: 12, fontWeight: 700, color: LT.blue, ...NUM_STYLE,
          }}
        >
          <LineChartIcon size={13} style={{ flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {pesoAnterior ? `Antes: ${pesoAnterior}` : 'Mi progreso'}
          </span>
        </button>
      </div>

      {progresoAbierto && (
        <TarjetaProgreso
          nombre={ex.name}
          historial={historial}
          unidad={unidad}
          onCerrar={() => setProgresoAbierto(false)}
        />
      )}

    </div>
  );
};

const SetGroup = ({
  group, setNum, phaseColor, sessionData, sessionKey, onUpdate, oneRMs, sessionsData,
  // Solo la sesión normal de un día los pasa: es donde el coach puede ponerle formato a un Set.
  formatos = null, onFormato = null,
  // Si después de este Set viene otro: solo entonces se enseña el descanso entre Sets (en el último no hay a qué esperar).
  conDescansoDespues = false,
  // «Iniciar entreno» está arriba de la lista: el reloj de este Set vive ADENTRO del entreno, así que aquí no hay otro botón de inicio.
  conEntreno = false,
  // El color y el fondo de la sesión, para que el reloj se vea como el del entreno guiado (23 nov 2026).
  aspecto = null,
  /* LA FICHA ANOTA CADA SERIE CON ✓ (16 dic 2026, `lib/fichaDeSeries.js`): `entreno` = `{ plan, registro, onRegistro, editable }` de la sesión. `fichaPedida`: el
     ejercicio (su `idx`) cuya ficha pidió abrir el «Sigue: …» de otra ficha, quizá de otro Set; `alPedirFicha(idx)` la pide. */
  entreno = null, fichaPedida = null, alPedirFicha = null,
}) => {
  /* La ficha del ejercicio vive AQUI y no en cada fila, porque para decir
     "Guardar y siguiente" hay que saber cual es el siguiente — y una fila solo
     se conoce a si misma. La serie si conoce a todos sus miembros. */
  const [fichaEn, setFichaEn] = useState(null);
  // Otra ficha pidió abrir un ejercicio de este Set («Sigue: …»): se abre aquí.
  const pedidaAqui = fichaPedida ? group.exercises?.findIndex?.((e) => e.idx === fichaPedida.idx) ?? -1 : -1;
  useEffect(() => {
    if (pedidaAqui >= 0) { setFichaEn(pedidaAqui); alPedirFicha?.(null); }
  }, [fichaPedida]); // eslint-disable-line react-hooks/exhaustive-deps -- solo cuando llega un pedido nuevo
  const [reloj, setReloj] = useState(false);
  const [anotando, setAnotando] = useState(false);
  const { phases: planCompleto, resolveExercise, medias, kind } = usePlan();
  const { perfil: profile, soloLectura, userId } = usePerfilDeLaVista();
  if (group.isNote) {
    if (!String(group.ex?.text ?? '').trim()) return null;
    return (
      <div style={{
        margin: '4px 0 12px', padding: '10px 14px', background: LT.blueSoft, borderRadius: 10,
        fontSize: 13, fontWeight: 700, color: LT.blue,
      }}>{group.ex.text}</div>
    );
  }
  const count = group.exercises.length;
  // El descanso entre este Set y el siguiente vive en su último ejercicio (`descansoSet`).
  const descansoSet = conDescansoDespues ? String(group.exercises[count - 1]?.ex?.descansoSet ?? '').trim() : '';
  // La misma palabra que el editor: Bi-serie (2), Tri-serie (3), Circuito (4 o más).
  const typeLabel = setTag(count);
  const rondas = group.exercises[0].ex.sets;
  // A qué momento corresponde el descanso de cada ejercicio de este Set: entre ejercicios, o entre vueltas (el último, o el único). Los mismos nombres del editor.
  const seRepite = Math.max(1, ...(String(rondas ?? '').match(/\d+/g) ?? []).map(Number)) > 1;
  const momentoDelDescanso = (i) => (count > 1 ? (i < count - 1 ? 'entre ejercicios' : (seRepite ? 'entre vueltas' : null)) : (seRepite ? 'entre vueltas' : null));

  /* UN SET CON FORMATO (AMRAP, EMOM, Tabata…): el formato reemplaza el «Se repite N veces». Lo que
     anota el atleta de todo el Set va en `formatos[<llave del Set>]`, y la llave es la del primer
     ejercicio, que es como ya se anota cada ejercicio. */
  const losEjercicios = group.exercises.map(({ ex }) => ex);
  const formato = onFormato ? formatoDeMiembros(losEjercicios) : null;
  /* UN SET EN «LAPSOS PERSONALIZADOS» (Andrés, 8 oct 2026) no lleva un formato guardado, pero también tiene su reloj: los
     tramos salen de los lapsos de cada ejercicio (ver `tramosDeLapsos`). Para el reloj y el resultado se comporta como un
     formato que anota «tramos completados»; el encabezado del Set no cambia (sigue diciendo «Se repite N veces»). */
  const planDeLapsos = onFormato && !formato && hayLapsos(losEjercicios) ? tramosDeLapsos(losEjercicios, rondas) : null;
  const formatoDeLapsos = planDeLapsos && planDeLapsos.length > 0
    ? { id: 'lapsos', pasos: [], vueltas: 1, tope: null, turnan: false, anota: 'cumplido' }
    : null;
  const conReloj = formato ?? formatoDeLapsos;
  const claveFormato = String(group.exercises[0].idx);
  const resultado = conReloj ? (formatos?.[claveFormato] ?? null) : null;
  /* UNA SOLA PUERTA DE INICIO (Andrés, 9 oct 2026: «está raro que hay un botón que dice "iniciar reloj" y otro que dice "iniciar entreno"»).
     Con «Iniciar entreno» arriba, el reloj de un AMRAP o de unos lapsos es un paso del entreno y aquí no hay otro botón. Lo que SÍ queda es
     lo anotado (el resultado, que se puede corregir). Sin el botón de arriba (la sesión ya está terminada), los botones de siempre siguen. */
  const unaPuerta = conEntreno && !soloLectura;
  const resumen = formato ? resumenDeFormato(formato, count) : (formatoDeLapsos ? 'Lapsos personalizados' : '');
  const hayReloj = formato ? expande(formato, count).length > 0 : !!formatoDeLapsos;
  const tramosDeTrabajoDelSet = formato ? tramosDeTrabajo(formato, count) : (planDeLapsos ?? []).filter((t) => t.tipo === 'trabajo').length;

  /* Una sola tarjeta por SERIE, con los ejercicios dentro separados por una
     línea. Antes era una tarjeta por ejercicio, y una bi-serie —dos ejercicios
     que se alternan— se veía igual que dos ejercicios sueltos: la tarjeta
     decía "van juntos" y el corte entre tarjetas decía lo contrario. */
  return (
    <div style={{ marginBottom: 20 }}>
      {/* Con el resultado anotado o la etiqueta de un formato largo, el encabezado no cabe en un renglón en un teléfono angosto: lo de la
          derecha pasa DEBAJO, a la derecha, en vez de apretar el título hasta partirlo. */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
        gap: '6px 10px', marginBottom: 8, padding: '0 3px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 800, color: LT.text, whiteSpace: 'nowrap' }}>Set {setNum}</span>
          {formato && (
            <span style={{
              fontSize: 11.5, fontWeight: 800, color: LT.blue, background: LT.blueSoft,
              padding: '3px 9px', borderRadius: 7, letterSpacing: 0.2, minWidth: 0, ...NUM_STYLE,
            }}>
              {resumen}
            </span>
          )}
          {!formato && typeLabel && (
            <span style={{
              fontSize: 11.5, fontWeight: 800, color: LT.blue, background: LT.blueSoft,
              padding: '2px 8px', borderRadius: 6, letterSpacing: 0.3, flexShrink: 0,
            }}>
              {typeLabel}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '4px 8px', marginLeft: 'auto' }}>
          {unaPuerta && conReloj && resultado && (
            <button
              type="button" onClick={() => setAnotando(true)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 12, fontWeight: 800,
                color: LT.mint, background: KP.mintSoft, padding: '4px 9px', borderRadius: 7, touchAction: 'manipulation', ...NUM_STYLE,
              }}
            >
              <Check size={12} strokeWidth={3.5} /> {textoDeResultado(resultado, planDeLapsos ? 'lapso' : undefined)}
            </button>
          )}
          {!formato && rondasQueDecir(rondas) && (
            <span style={{ fontSize: 12.5, color: LT.text2, fontWeight: 600, ...NUM_STYLE }}>
              Se repite {rondasQueDecir(rondas)} veces
            </span>
          )}
        </div>
      </div>

      {conReloj && !unaPuerta && (hayReloj || resultado || !soloLectura) && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 12px', margin: '0 3px 10px' }}>
          {hayReloj && !soloLectura && (
            <button
              type="button" onClick={() => setReloj(true)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 42, padding: '0 17px', borderRadius: 13, border: 'none',
                cursor: 'pointer', background: LT.blue, color: '#fff', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, touchAction: 'manipulation',
              }}
            >
              <Play size={16} fill="#fff" /> {relojAMedias(`${userId}:${sessionKey}:${claveFormato}`) ? 'Seguir reloj' : 'Iniciar reloj'}
            </button>
          )}
          {resultado ? (
            <button
              type="button" onClick={soloLectura ? undefined : () => setAnotando(true)} disabled={soloLectura}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', cursor: soloLectura ? 'default' : 'pointer',
                fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: LT.blue, background: LT.blueSoft,
                padding: '6px 11px', borderRadius: 8, ...NUM_STYLE,
              }}
            >
              <Check size={13} strokeWidth={3} /> {textoDeResultado(resultado, planDeLapsos ? 'lapso' : undefined)}
            </button>
          ) : !soloLectura && (
            /* Un botón de los suyos —blanco, borde sólido, azul— junto al «Iniciar reloj». Antes era solo texto
               azul y (Andrés, 5 oct 2026) «el botón casi no se ve». */
            <button
              type="button" onClick={() => setAnotando(true)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 42, padding: '0 15px', borderRadius: 13,
                cursor: 'pointer', background: KP.blueSoft, border: 'none', color: LT.blue, fontFamily: FONT,
                fontSize: 14.5, fontWeight: 800, touchAction: 'manipulation',
              }}
            >
              {conReloj.anota === 'nada' ? <Check size={15} strokeWidth={3} /> : <Edit3 size={15} />}
              {conReloj.anota === 'nada' ? 'Marcar como hecho' : 'Anotar resultado'}
            </button>
          )}
        </div>
      )}

      <div style={{
        background: LT.surface, border: 'none',
        borderRadius: 16, overflow: 'hidden',
      }}>
        {group.exercises.map(({ ex, idx }, i) => (
          <div key={idx} style={{ borderTop: i > 0 ? `1px solid ${LT.border}` : 'none' }}>
            <ExerciseRow
              ex={ex} idx={idx} num={i + 1} phaseColor={phaseColor}
              sessionData={sessionData} sessionKey={sessionKey} sessionsData={sessionsData}
              onAbrirFicha={() => setFichaEn(i)} oneRMs={oneRMs} sinDescanso={!!formato}
              momento={momentoDelDescanso(i)}
              avance={entreno?.plan ? avanceDelEjercicio(entreno.plan, entreno.registro?.entreno, idx) : null}
            />
          </div>
        ))}
      </div>

      {fichaEn !== null && group.exercises[fichaEn] && (() => {
        const { ex, idx } = group.exercises[fichaEn];
        const rep = resolveExercise(ex);
        return (
          <FichaEjercicio
            ex={ex}
            exData={sessionData?.exercises?.[idx] || {}}
            onUpdate={(d) => onUpdate(idx, d)}
            sessionsData={sessionsData}
            sessionKey={sessionKey}
            kind={kind}
            oneRMs={oneRMs}
            plan={planCompleto}
            repertoire={rep || { name: ex.name }}
            medias={medias}
            perfil={profile}
            sinDescanso={!!formato}
            momento={momentoDelDescanso(fichaEn)}
            posicion={fichaEn + 1}
            total={group.exercises.length}
            onCerrar={() => setFichaEn(null)}
            entreno={entreno?.plan ? { ...entreno, idx } : null}
            onIrA={(otro) => {
              const aqui = group.exercises.findIndex((e) => e.idx === otro);
              if (aqui >= 0) setFichaEn(aqui);
              else { setFichaEn(null); alPedirFicha?.({ idx: otro, n: Date.now() }); }
            }}
            onSiguiente={() => setFichaEn(fichaEn + 1)}
          />
        );
      })()}

      {/* EL MISMO RELOJ QUE EL DEL ENTRENO GUIADO (23 nov 2026, «¿aplica en todos los modos?»): antes, desde aquí arrancaba al instante, sin videos y en
          azul. Ahora: «Antes de empezar» con los videos en grande, «Empezar», sin «+ Ronda» y con el color de la sesión. */}
      {reloj && conReloj && (
        <RelojDelBloque
          formato={conReloj} plan={planDeLapsos} ejercicios={group.exercises} serie={setNum} resumen={resumen}
          clave={`${userId}:${sessionKey}:${claveFormato}`} empezarYa
          colorDelTipo={aspecto?.fuerte ?? null} fondo={aspecto?.fondo ? `${aspecto.fondo}, ${LT.bg}` : LT.bg}
          videoDe={(ex) => { const r = resolveExercise(ex) || { name: ex.name }; const videos = videosParaAtleta(r, medias, profile); const portada = portadaParaAtleta(r, medias, profile); return videos.length || portada ? <TarjetaDeVideo key={ex.name} videos={videos} portada={portada} nombre={ex.name} altoMaximo="30vh" solo /> : null; }}
          miniaturaDe={(ex) => { const r = resolveExercise(ex) || { name: ex.name }; const v = videosParaAtleta(r, medias, profile)[0]; const portada = portadaParaAtleta(r, medias, profile); return portada || v ? <Portada foto={portada} video={v?.url} desde={v?.inicio} hasta={v?.fin} style={{ position: 'absolute', inset: 0 }} /> : null; }}
          onGuardar={(r) => onFormato(claveFormato, r)} onCerrar={() => setReloj(false)}
        />
      )}
      {anotando && conReloj && (
        <ResultadoDelBloque
          formato={conReloj} resumen={resumen} inicial={resultado}
          sugerido={{ seg: null, rondas: 0, tramos: [], completados: tramosDeTrabajoDelSet, de: tramosDeTrabajoDelSet }}
          onGuardar={(r) => { onFormato(claveFormato, r); setAnotando(false); }}
          onBorrar={resultado ? () => { onFormato(claveFormato, null); setAnotando(false); } : undefined}
          onCerrar={() => setAnotando(false)}
        />
      )}
      {/* Lo que se descansa al terminar este Set, antes del siguiente: una línea entre las dos tarjetas. */}
      {descansoSet && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 3px -6px', color: LT.text2 }}>
          <span aria-hidden="true" style={{ flex: 1, height: 1, background: LT.border }} />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, ...NUM_STYLE }}>
            <Timer size={14} /> Descansa {descansoSet} antes del siguiente Set
          </span>
          <span aria-hidden="true" style={{ flex: 1, height: 1, background: LT.border }} />
        </div>
      )}
    </div>
  );
};


/**
 * Cuántas tarjetas de sesión dibuja una entrada en «Plan» con equipo: una si trae ejercicios
 * o notas de sesión, ninguna si es un descanso.
 */
const tarjetasDelDia = (day) => {
  const filas = day.exercises || [];
  // Una clase sola (sin ejercicios) también es una tarjeta: es lo que hay que hacer ese día.
  if (claseDe(day)) return 1;
  return filas.length > 0 && !(esDescanso(day) && !filas.some((e) => !e.isNote)) ? 1 : 0;
};

/**
 * El CUERPO de un día: las sesiones que trae (ejercicios agrupados en sets, los
 * pesos que anota el atleta, el botón de terminar cada una), sus notas y el
 * porqué de cada cosa. Es la parte de «Plan» que no depende de en qué programa
 * se esté: recibe la semana y el día y los registros de SU programa.
 *
 * Existe aparte para poder armar, en el mismo día, lo de varios profesionales
 * (cada uno dentro de su `ComoPrograma`) sin copiar nada.
 *
 * `partes` (solo «Plan» con equipo, y un día con dos entradas) dice cuáles piezas se dibujan:
 * 'sesiones' y 'notasDelDia' («Tus notas» del día se quitó el 30 oct 2026: la nota es de cada workout, ver `BotonDelEntreno`; los «Por qué este día / workout / semana» se quitaron con «Ciencia», 26 oct 2026;
 * los textos siguen guardados en el plan). Sin ella salen todas, como siempre. Con
 * equipo las sesiones de todos van juntas arriba, cada una como una tarjeta
 * (`entarjetas`), y lo demás —las notas y el porqué científico— sale UNA sola vez,
 * hasta abajo, que es lo menos importante (Andrés, 2 oct 2026). `autor`: el
 * programa de quien puso las sesiones, para su etiqueta en cada tarjeta. `diaQueSeVe` (`AAAA-MM-DD`): la fecha del día abierto (para «Cambiar de día»).
 */
const CuerpoDelDia = ({
  phase, week, dayIdx: selectedIdx, sessionsData, updateSession, oneRMs,
  partes, entarjetas = false, abiertasPorDefecto, autor = null, fecha, diaQueSeVe = null, era = null,
}) => {
  // Reprogramada (`era`: el día que le tocaba): la tarjeta lo dice arriba, y tocarlo abre su hoja de «Cambiar de día».
  const { programaActivo } = usePlan();
  const cambiarDeDia = useCambiarDeDia();
  const { t } = usePalabras();
  const idDeSesion = useIdDeSesion(fecha);
  const phaseColor = phase.color || LT.blue;
  const quiere = (parte) => !partes || partes.includes(parte);
  /* Qué sesiones del día están desplegadas. Solo se guarda lo que la persona
     toca; lo demás lo decide `abiertaSola`: un día de UNA sesión la trae
     abierta, y uno de DOS (mañana y tarde) las trae CERRADAS. Antes la primera
     salía siempre abierta y empujaba a la segunda fuera de la pantalla: quien
     abría un doble no se enteraba de que había otra sesión más abajo
     (Andrés, 29 sep 2026). */
  const [openBlocks, setOpenBlocks] = useState({});
  useEffect(() => { setOpenBlocks({}); }, [selectedIdx]);

  // Un Híbrido se enseña con sus Sets, igual que Gym (ver `lib/hibridoAlAtleta.js`): la página del día y el entreno ven los mismos ejercicios.
  const selectedDay = conHibrido(week.days[selectedIdx]);
  const selectedId = idDeSesion(phase.id, week.num, selectedIdx);
  const sessionData = sessionsData[selectedId] || {};
  const selectedCompleted = !!sessionData.completed;
  /* Con `entarjetas` la sesión es una tarjeta, aunque este programa traiga una sola: se termina cada una por su lado y
     salen cerradas si hay más de una en el día (lo decide quien arma la pantalla con `abiertasPorDefecto`). Sin
     `entarjetas`, un día de una sola sesión sigue como siempre, con su botón de terminar al final. */
  const porTarjeta = entarjetas;
  // Las sesiones de este día que se pueden terminar, en estado, botones y «···»: ver `useBotonesDeLaSesion`. Solo la pieza de las sesiones los lleva (`quiere('sesiones')`).
  const abiertaSola = abiertasPorDefecto ?? true;
  // «Empezar» de Home en un día con varias sesiones: la tarjeta de esa sesión sale cerrada y su botón del entreno no existiría para recoger el aviso. Se abre sola.
  useEffect(() => {
    if (hayEntrenoPendiente(selectedId)) setOpenBlocks((p) => (p.dia === undefined ? { ...p, dia: true } : p));
  }, [selectedId]);
  /* Sesiones que no son de gimnasio. Probado armando una semana como coach:
     una sesión de velocidad, de recovery o de cancha se escribe con NOTAS
     ("Sprint 6 x 30 yd", "Foam roller 10 min"), porque no son ejercicios del
     repertorio. Esas notas se pintaban como separadores de serie —en
     mayúsculas, azules, 11 px—, así que la sesión entera se leía como una pila
     de títulos sin contenido. Y un día OFF enseñaba "Marcar sesión como
     terminada" sobre una pantalla vacía. */
  // La clase de la sesión (un video largo; ver `lib/clases.js`): va arriba de todo lo demás.
  const claseDelDia = claseDe(selectedDay);
  const tarjetaDeClase = claseDelDia ? <TarjetaDeClase clase={claseDelDia} nombre={sinDuracion(selectedDay.name || '')} /> : null;
  const notasDelDia = (selectedDay.exercises || []).filter((e) => e.isNote && e.text);
  const soloNotas = (selectedDay.exercises || []).length > 0 && (selectedDay.exercises || []).every((e) => e.isNote);
  const descansoPuro = esDescanso(selectedDay) && !(selectedDay.exercises || []).some((e) => !e.isNote);

  const setExerciseData = (exIdx, data) => {
    updateSession(selectedId, prev => ({ ...prev, exercises: { ...(prev?.exercises || {}), [`${exIdx}`]: data } }));
  };
  // Lo que anotó el atleta de un Set entero con formato (rondas, tiempo…); `null` lo borra.
  const setFormato = (clave, resultado) => updateSession(selectedId, (prev) => {
    const resto = { ...(prev?.formatos || {}) };
    if (resultado) resto[clave] = resultado; else delete resto[clave];
    return { ...prev, formatos: resto };
  });
  /* LOS BOTONES DE LA SESIÓN (29 oct 2026): un botón grande por estado, arriba de la lista de ejercicios, y lo que borra o reinicia en el «···» (ver `useBotonesDeLaSesion`).
     Antes eran cuatro cosas que se podían tocar por error a la vista: un bloque verde «Sesión terminada», «Stickers», «Deshacer» y un azul «Marcar sesión como terminada». Una sesión que dice
     «repite el martes» se entrena con los ejercicios del martes (`ejercicios`), pero lo que se anota queda en SU lugar. */
  const control = useBotonesDeLaSesion({
    dia: selectedDay, ejercicios: soloNotas ? sesionQueRepite(week, selectedIdx)?.day.exercises : undefined, aspecto: aspectoDelTipo(selectedDay),
    registro: sessionData, onRegistro: (cambio) => updateSession(selectedId, cambio), onFormato: setFormato, sesionId: selectedId, oneRMs, autor,
    activo: quiere('sesiones'), menuEnLaFila: !porTarjeta, diaQueSeVe,
  });
  const botonDelEntreno = () => control.boton;
  /* La ficha de cada ejercicio marca sus series con ✓ en el mismo avance que la guía (16 dic 2026, `lib/fichaDeSeries.js`): el plan de la sesión, lo guardado y cómo
     escribirlo. Se puede marcar sin empezar (el primer ✓ empieza el entreno) y en curso; hecha o vista por su coach, solo se ve. */
  const [fichaPedida, setFichaPedida] = useState(null);
  const entrenoDeLaFicha = control.plan
    ? { plan: control.plan, registro: sessionData, onRegistro: (cambio) => updateSession(selectedId, cambio), editable: control.conBotones && control.estado !== 'hecha' }
    : null;
  /* Con equipo, la sesión de un día de UNA sola sesión también es una tarjeta, igual
     a las de un doble: así la del fisio no queda como un bloque distinto al lado de
     las del coach. Sus datos se guardan igual que siempre (por ejercicio y un solo
     «terminada» para la sesión). */
  const tarjetaDelDia = (cuerpo) => {
    const nombre = sinDuracion(selectedDay.name || '') || textoDeSesiones(sesionesDelTitulo(selectedDay)) || selectedDay.day;
    const n = ((sesionQueRepite(week, selectedIdx)?.day ?? selectedDay).exercises || []).filter((e) => !e.isNote).length;
    // La duración de una clase NO va aquí: ya la dice «Clase · 45 min» justo debajo, dentro de la tarjeta.
    const detalle = [n ? plural(n, 'ejercicio', 'ejercicios') : null, minutosDelNombre(selectedDay.name || '')].filter(Boolean).join(' · ');
    return (
      <TarjetaDeSesion
        aspecto={aspectoDelTipo(selectedDay)} hecha={selectedCompleted} abierta={openBlocks.dia ?? abiertaSola}
        onAlternar={() => setOpenBlocks((p) => ({ ...p, dia: !(p.dia ?? abiertaSola) }))}
        onMenu={control.conMenu ? control.abreMenu : null}
        nombre={nombre} detalle={detalle} autor={autor}
        reprogramado={era ? { texto: textoReprogramado(era), onTocar: cambiarDeDia && programaActivo ? () => cambiarDeDia.abre({ programa: programaActivo, id: selectedId }) : null } : null}
      >
        {cuerpo}
        {control.puedeMarcarHecha && <MarcarComoHecha alMarcar={control.marcarComoHecha} />}
      </TarjetaDeSesion>
    );
  };

  // Lo que el atleta anotó de cada ejercicio de la sesión, por su lugar en la lista.
  const ejerciciosAnotados = { exercises: Object.fromEntries(Object.entries(sessionData.exercises || {}).map(([k, v]) => [parseInt(k, 10), v])) };

  // Una semana que la ventana del plan comprado todavía no abre (`lib/ventana.js`): se llega a ella deslizando la tira. No trae nada que entrenar ni que marcar.
  if (week.bloqueada) {
    return quiere('sesiones') ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: LT.surface, borderRadius: 16, padding: 18, marginBottom: 14, fontSize: 16, fontWeight: 800, color: LT.text }}>
        <Lock size={18} style={{ color: LT.text3, flexShrink: 0 }} /> Aún no disponible
      </div>
    ) : null;
  }

  return (
    <>
      {control.hojas}
      {/* SIN LÍNEA GRIS DE DATOS bajo la tira de días.
          Aquí iba «Gym · 7 ejercicios · 70 min · 75%» (y en un doble, «AM y PM
          abajo»). Andrés, 29 sep 2026: «solo saturan la página, no sirven de
          nada y no se ven bien». Y tenía razón: cuántos ejercicios y cuánto dura
          ya lo dice la tarjeta de la sesión justo debajo, la intensidad va en
          cada ejercicio, y el tipo lo dice el color de la tira. Ya se había
          encogido una vez, de un bloque de 150 px a una línea (18 sep); ahora
          desaparece. (Tampoco queda la palomita verde «Terminada» de arriba: desde el 29 oct 2026 el
          estado lo dice la pastilla «Hecha · 8:55 a. m.» de la tarjeta.) */}
      {/* Las notas de un descanso pueden venir de dos sitios: renglones de nota
          dentro de `exercises` (lo que escribe el editor de hoy) o la lista
          `notes` del plan original. El plan de Andrés tiene dos días OFF y los
          dos usan la segunda: "Descanso activo" con "Caminata Z1 30 min".

          Si el coach escribió algo, SE ENSEÑA LO SUYO y no el texto genérico.
          "Hoy no toca entrenar" encima de "Caminata Z1 30 min" se contradice. */}
      {quiere('sesiones') && descansoPuro && (() => {
        const lineas = [...(selectedDay.notes || []), ...notasDelDia.map((n) => n.text)];
        return (
          <div style={{ background: LT.surface, border: 'none', borderRadius: 16, padding: 18, marginBottom: 14 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: LT.text }}>Día de descanso</div>
            {lineas.length > 0 ? (
              <ul style={{ listStyleType: 'disc', margin: '10px 0 0', paddingLeft: 18, color: LT.text, fontSize: 14, lineHeight: 1.65 }}>
                {lineas.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            ) : (
              <div style={{ fontSize: 13.5, color: LT.text2, marginTop: 4, lineHeight: 1.5 }}>
                {t('Hoy no toca entrenar. Recuperar también es parte del plan.')}
              </div>
            )}
          </div>
        );
      })()}

      {/* Una sesión hecha solo de notas se lee como lista de instrucciones, igual
          que las sesiones de velocidad del plan original. */}
      {quiere('sesiones') && !descansoPuro && soloNotas && (() => {
        /* «Repite la sesión del lunes»: se enseñan AQUÍ los ejercicios de esa sesión, para verlos y anotar
           los pesos de hoy. Se guardan con la llave de este día, así que no pisan lo que anotó el lunes. */
        const repite = sesionQueRepite(week, selectedIdx);
        if (repite) {
          const groups = groupIntoSets(repite.day.exercises);
          let setNum = 0;
          const repetida = (
            <>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, margin: '2px 0 14px', fontSize: 13, color: LT.text2, lineHeight: 1.5 }}>
                <Repeat size={15} style={{ color: phaseColor, flexShrink: 0, marginTop: 2 }} />
                <span>
                  <b style={{ color: LT.text }}>Igual que el {weekdayLabel(repite.day.day).toLowerCase()}.</b>{' '}
                  {notasDelDia.map((n) => n.text).join(' ')}
                </span>
              </div>
              {botonDelEntreno(repite.day.exercises)}
              {groups.map((g, gi) => {
                if (!g.isNote) setNum += 1;
                return (
                  <SetGroup key={`${selectedIdx}-${gi}`} group={g} setNum={setNum} phaseColor={phaseColor}
                    conDescansoDespues={groups.slice(gi + 1).some((x) => !x.isNote)}
                    sessionData={ejerciciosAnotados} sessionKey={selectedId}
                    onUpdate={(idx, data) => setExerciseData(idx, data)}
                    oneRMs={oneRMs} sessionsData={sessionsData}
                    formatos={sessionData.formatos} onFormato={setFormato} conEntreno={!selectedCompleted} aspecto={aspectoDelTipo(selectedDay)}
                    entreno={entrenoDeLaFicha} fichaPedida={fichaPedida} alPedirFicha={setFichaPedida} />
                );
              })}
            </>
          );
          return entarjetas ? tarjetaDelDia(repetida) : repetida;
        }
        const lista = (
          <ul style={{ listStyleType: 'disc', margin: 0, paddingLeft: 18, color: LT.text, fontSize: 14.5, lineHeight: 1.7 }}>
            {notasDelDia.map((n, i) => <li key={i}>{n.text}</li>)}
          </ul>
        );
        // Un día de puras notas también se puede entrenar: cada nota es un paso (ver `lib/entreno.js`).
        return entarjetas ? tarjetaDelDia(<>{tarjetaDeClase}{botonDelEntreno()}{lista}</>) : (
          <>
            {tarjetaDeClase}
            {botonDelEntreno()}
            <div style={{ background: LT.surface, border: 'none', borderRadius: 16, padding: '14px 16px', marginBottom: 14 }}>
              {lista}
            </div>
          </>
        );
      })()}

      {/* Ejercicios agrupados en sets */}
      {quiere('sesiones') && selectedDay.exercises && !soloNotas && !descansoPuro && (() => {
        const groups = groupIntoSets(selectedDay.exercises);
        let setNum = 0;
        const sets = groups.map((g, gi) => {
          if (!g.isNote) setNum += 1;
          return (
            <SetGroup key={`${selectedIdx}-${gi}`} group={g} setNum={setNum} phaseColor={phaseColor}
              conDescansoDespues={groups.slice(gi + 1).some((x) => !x.isNote)}
              sessionData={ejerciciosAnotados} sessionKey={selectedId}
              onUpdate={(idx, data) => setExerciseData(idx, data)}
              oneRMs={oneRMs} sessionsData={sessionsData}
              formatos={sessionData.formatos} onFormato={setFormato} conEntreno={!selectedCompleted} aspecto={aspectoDelTipo(selectedDay)}
              entreno={entrenoDeLaFicha} fichaPedida={fichaPedida} alPedirFicha={setFichaPedida} />
          );
        });
        // Running, Cycling, Swimming, Triatlón (22 nov 2026): la sesión vive en `day.tramos`; antes aquí no salía nada, solo el botón.
        const deLaLista = !sets.length && ((Array.isArray(selectedDay.tramos) && selectedDay.tramos.length > 0) || (selectedDay.deporte?.items ?? []).length > 0)
          ? <ListaDeLaSesion dia={selectedDay} color={aspectoDelTipo(selectedDay)?.fuerte ?? undefined} /> : null;
        const lista = <>{tarjetaDeClase}{botonDelEntreno()}{sets}{deLaLista}</>;
        return entarjetas ? tarjetaDelDia(lista) : lista;
      })()}

      {quiere('sesiones') && selectedDay.notes && !selectedDay.exercises && !descansoPuro && (
        <div style={{ background: LT.surface, border: 'none', borderRadius: 16, padding: 16, marginBottom: 14 }}>
          <ul style={{ listStyleType: 'disc', margin: 0, paddingLeft: 18, color: LT.text2, fontSize: 14, lineHeight: 1.7 }}>
            {selectedDay.notes.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        </div>
      )}

      {/* «Marcar como hecha» va justo DEBAJO DEL ÚLTIMO EJERCICIO, gris y solo con la sesión sin empezar (Andrés, 29 oct 2026: nada que se pueda tocar por error a la vista; quien entrena
          sin la app lo tiene donde acaba la lista). Es la misma pieza que dentro de una tarjeta (`tarjetaDelDia`). */}
      {quiere('sesiones') && selectedDay.exercises && !descansoPuro && !porTarjeta && control.puedeMarcarHecha && <MarcarComoHecha alMarcar={control.marcarComoHecha} />}

      {/* En un descanso las notas ya van dentro de su tarjeta: aquí se repetían.
          Pasaba en los dos días OFF del plan de Andrés, porque el plan llega con
          `exercises: []` y un arreglo vacío cuenta como "tiene ejercicios". */}
      {quiere('notasDelDia') && selectedDay.notes && selectedDay.exercises && !descansoPuro && (
        // Reestructura visual (15 oct 2026): título en negro (ya no la etiqueta gris en mayúsculas), tarjeta sin borde y letra más grande.
        <div style={{ background: LT.surface, borderRadius: 18, padding: 16, marginBottom: 14, boxShadow: UI.sombraGrupo }}>
          <div style={{ fontSize: 16, color: LT.text, fontWeight: 700, marginBottom: 8 }}>Notas del día</div>
          <ul style={{ listStyleType: 'disc', margin: 0, paddingLeft: 18, color: LT.text2, fontSize: 15, lineHeight: 1.6 }}>
            {selectedDay.notes.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        </div>
      )}



    </>
  );
};

/** Qué día se ve en «Entrenar», arriba del título (12 dic 2026): en azul si es hoy, gris si es otro. Es lo único que lo dice. Ver `textoDelDia`. */
const FechaQueSeVe = ({ fecha, esHoy, semana }) => {
  const texto = textoDelDia({ fecha, esHoy, semana });
  return texto ? <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3, color: esHoy ? KP.blue : KP.ink2, marginTop: 4, paddingRight: 52 }}>{texto}</div> : null;
};

/** Un día sin nada que hacer. Lo que el atleta pasó de ese día a otro no se dice aquí: solo en «Tu calendario» (14 dic 2026, segunda vuelta). */
const SinSesion = ({ texto = 'Sin sesión este día' }) => (
  <div style={{ background: LT.surface, border: 'none', borderRadius: 16, padding: 18, marginBottom: 14 }}>
    <div style={{ fontSize: 16, fontWeight: 800, color: LT.text }}>{texto}</div>
  </div>
);

const WeekDetail = ({
  programa, store, phase, week, dayIdx, dia: diaPedido, onVerPrograma, sessionsData, updateSession, oneRMs, activeSessionId,
  aHoy, numeroDeSemana, onVolverAHoy, onDiaVisto, hoy, semanas, pagina, salto, alCambiarSemana,
}) => {
  /* LOS DÍAS SALEN DE `semanaUnificada`, como con equipo (14 dic 2026, «Cambiar de día»): una sesión puede estar en un día que no es el suyo, o venir de otra semana del plan. Antes
     cada día se buscaba por su lugar en `week.days`. Cada sesión (`fuente`) trae su propia fase, semana y lugar. */
  const semanaDe = useCallback((n, s) => semanaUnificada([programa], store, { vista: s && { faseId: s.phase.id, semana: s.week.num }, hoy: fechaDePagina(n, hoy) })
    .map((d) => ({ ...d, esHoy: n === 0 && d.esHoy })), [programa, store, hoy]);
  const dias = useMemo(() => semanaDe(pagina, { phase, week }), [semanaDe, pagina, phase, week]);

  /* Abre en el día de hoy; si hoy no entrena, en el primero de la semana. Otra semana abre en su primer día con sesión.
     `dia` (o `dayIdx`, el lugar en la semana) gana cuando se llega desde la hoja del programa: ahí la persona dijo explícitamente qué día quiere ver.
     El día abierto vale para UNA semana (`llave`): esta pantalla ya no se vuelve a montar al cambiar de semana, porque la tira tiene que seguir bajo el dedo (12 dic 2026).
     UN DÍA SIN SESIÓN TAMBIÉN SE ABRE (7 dic 2026), y hoy se queda en hoy si lo que tocaba se pasó a otro día (14 dic 2026).
     `aHoy`: se tocó «Hoy» (12 dic 2026). Queda en el día de hoy aunque no tenga sesión.
     UNA SEMANA SIN DÍAS ES VÁLIDA (6 dic 2026, la «Semana inicial» de Mariane): `clave` queda en `null` y sale un aviso con el botón al programa; si se llegó deslizando,
     con su tira para poder seguir. */
  const llave = `${phase.id}-${week.num}-${salto ?? 0}`;
  const claveDeHoy = weekdayToday(hoy);
  const abre = () => {
    const quiere = diaPedido ?? (dayIdx != null ? normalizaDia(week.days?.[dayIdx]?.day) : null) ?? (pagina && !aHoy ? null : claveDeHoy);
    const suyo = dias.find((d) => d.clave === quiere);
    if (suyo && (aHoy || diaPedido || suyo.fuentes.length)) return { llave, clave: quiere };
    const primero = dias.find((d) => d.fuentes.some((f) => !f.descanso)) ?? dias.find((d) => d.fuentes.length);
    return { llave, clave: primero?.clave ?? null };
  };
  const [abierto, setAbierto] = useState(abre);
  const actual = abierto.llave === llave ? abierto : abre();
  if (actual !== abierto) setAbierto(actual);
  const { clave } = actual;
  const dia = dias.find((d) => d.clave === clave) ?? null;
  const fuentes = dia?.fuentes ?? [];
  // Lo que se tiene abierto (su lugar en la semana), para volver ahí al refrescar.
  const vistoIdx = Math.max(0, diasDeLaSemana(week).findIndex((d) => normalizaDia(d.day) === clave));
  useEffect(() => { onDiaVisto?.(vistoIdx); }, [vistoIdx, llave, onDiaVisto]);
  const sinNada = !dia && dias.every((d) => !d.fuentes.length);
  const seDesliza = semanas.hasta > 0 || pagina !== 0;

  /* Los siete días de una semana de la tira, con los números de SUS fechas. La que se mira usa `phase` y `week`; las de al lado salen del plan. */
  const diasDeLaTira = (n) => (n === pagina ? dias : semanaDe(n, semanas.semanaDe(n))).map((d) => {
    const hay = d.fuentes.length > 0;
    const descanso = hay && d.fuentes.every((f) => f.descanso);
    const hecho = hay && d.fuentes.every((f) => f.hecha);
    return {
      corto: d.clave, numero: d.numero, esHoy: d.esHoy, apagado: !hay, hecho, puesto: n === pagina && d.clave === clave,
      // La que dejó a medias: el punto lleva un anillo, como antes.
      empezada: d.fuentes.some((f) => activeSessionId === f.id),
      puntos: hay && !descanso ? [tipoDeSesion(d.fuentes[0].day).c] : [],
      onClick: () => { if (n !== pagina) alCambiarSemana(n, { dia: d.clave }); else setAbierto({ llave, clave: d.clave }); },
      etiqueta: `${d.clave} ${d.numero}${d.esHoy ? ', hoy' : ''}${!hay ? ': sin sesión' : hecho ? ': hecha' : ''}`,
    };
  });
  const vacio = dia && !fuentes.length ? clave : null;
  // El título nunca junta las sesiones con «+» ni arrastra «· ~70 min»: ver `lib/sesiones.js`.
  const selectedDay = fuentes[0]?.day ?? null;
  const selectedDayName = selectedDay ? (sinDuracion(selectedDay.name || '')
    || textoDeSesiones(sesionesDelTitulo(selectedDay))
    || selectedDay.day) : 'Esta semana no tiene sesiones';
  /* Dos entradas el mismo día de la semana (mañana y tarde) son UN día con dos tarjetas, igual que
     un doble de antes: una por sesión, cada una con el color de su tipo y su botón de terminar. */
  const agrupadas = fuentes.length > 1;

  const nombreDelVacio = vacio ? weekdayLabel(vacio) : '';
  // El día que se ve (con su fecha de verdad) y si es hoy. Una semana sin días, abierta en esta semana, no es «otro día».
  const claveVista = clave ?? (pagina ? null : claveDeHoy);
  const esHoyVisto = pagina === 0 && claveVista === claveDeHoy;
  const posicionVista = diasDeEstaSemana(hoy).findIndex((d) => d.clave === claveVista);

  return (
    <div style={{ padding: '14px 18px 110px', background: LT.bg, minHeight: '100svh', fontFamily: FONT }}>
      {/* CABECERA, en cuatro escalones de tamaño.
          Andres: "es justo la cantidad de info, pero el como lo colocas se ve
          sucio, saturado, sin jerarquia, todo revuelto". Tenia razon y el
          motivo era medible: habia tres lineas seguidas de metadatos —volver,
          semana, dia— todas entre 11 y 15 px. Sin diferencia de tamaño no hay
          jerarquia, solo tres rayas de texto que se estorban.

          Ahora cada escalon tiene un tamaño distinto y un solo trabajo:
            11 px gris  -> donde estas (fase, semana, avance)
            21 px negro -> que semana es
            15 px       -> los dias, que es lo unico que se toca
            12 px gris  -> que sesion es la abierta

          UN SOLO ACENTO. Antes convivian el morado de la fase, el verde menta
          y el azul en 200 px de alto. El color de fase se queda arriba, en la
          barra de fases, que es donde identifica algo; aqui manda el azul de
          la app. Los puntos de categoria se quedan porque SI son informacion,
          pero pequeños y sin competir. */}
      {/* Una RUTINA QUE SE REPITE no tiene fases ni semanas que recorrer: su
          "fase" no tiene nombre y siempre es la semana 1 de 1. Antes salía
          "‹ · Semana 1 de 1 · 0/4 días" sin título, y la flecha llevaba a una
          ficha de fase vacía. Ahora dice lo que es: esta semana, y su nombre. */}
      {/* Sin la barra de fases arriba, el botón de la cuenta (fijo, 42 px a la
          derecha) queda a la altura de estas dos líneas: se les deja su hueco. */}
      {/* CABECERA, reordenada el 18 sep 2026 con la maqueta que eligió Andrés.

          ANTES lo primero y más arriba era "‹ Fuerza · Semana 7 de 8", y el
          nombre de la sesión venía después. Él: "lo pusiste hasta arriba como
          si fuera lo más importante". No lo es: lo importante es qué te toca
          hoy. Dónde estás dentro del programa es contexto.

          AHORA el título es la sesión, debajo va una línea gris que dice dónde
          estás y que ya NO se toca, y para moverte por el programa está la
          hoja que se abre desde el final de la pantalla. */}
      {/* SIN LA LÍNEA GRIS bajo el título. Aquí iba «Esta semana · 1/5 días» (y «Semana 3 de 8 · …»). Andrés, 9 oct 2026: «letritas grises que no
          sirven de nada»; dónde va en el programa lo dice la hoja del programa y los días hechos, la tira de abajo. */}
      <FechaQueSeVe fecha={posicionVista < 0 ? null : fechaDeLaSemana(posicionVista, fechaDePagina(pagina, hoy))} esHoy={esHoyVisto} semana={numeroDeSemana} />
      <h1 style={{
        fontSize: 26, fontWeight: 800, color: LT.text, margin: '2px 0 14px',
        lineHeight: 1.15, letterSpacing: -0.4, paddingRight: 52,
      }}>
        {vacio
          ? nombreDelVacio.charAt(0).toUpperCase() + nombreDelVacio.slice(1)
          : (fuentes.length > 2 ? `${fuentes.length} sesiones` : (agrupadas ? 'Doble sesión' : selectedDayName))}
      </h1>

      {/* LA TIRA DE DÍAS, con la fecha de verdad.

          Antes eran pestañas con el nombre del día y un subrayado. Andrés pidió
          la de la app que usa de referencia: fina, sin tarjetas, el día arriba,
          el número abajo, y el de hoy con un círculo relleno. El número importa
          porque el atleta piensa en "el 17", no en "el miércoles".

          Salen los SIETE días, no solo los que entrena: así se ve de un vistazo
          cuántos descansos hay. Los días sin sesión se ven tenues, pero se tocan: abajo sale «Sin sesión este día» (7 dic 2026).
          Reestructura visual (15 oct 2026): es la misma pieza que la tira de Home (`BotonDeDia`), y desde el 12 dic 2026 se desliza como ella (`TiraDeEntrenar`). */}
      {(!sinNada || seDesliza) && <TiraDeEntrenar pagina={pagina} hasta={semanas.hasta} alCambiar={alCambiarSemana} dias={diasDeLaTira} />}

      {/* La nota de la semana va DEBAJO de la tira (12 dic 2026): cambia con cada semana, y arriba empujaba la tira mientras se desliza. */}
      {week.emph && (
        <div style={{
          marginBottom: 12, borderLeft: `3px solid ${LT.warning}`, fontSize: 13,
          color: LT.text, lineHeight: 1.55, padding: '8px 13px',
          background: LT.warning + '0D', borderRadius: '0 8px 8px 0',
        }}>
          {week.emph}
        </div>
      )}

      {vacio ? (
        // Ni el cuerpo del día ni «Iniciar entreno».
        <SinSesion />
      ) : !selectedDay ? null : agrupadas ? (
        <Fragment key={llave}>
          {/* Una tarjeta por sesión, cerradas (se ve de un vistazo todo lo que toca), y lo demás —notas del
              día, «Tus notas» y el porqué científico— UNA sola vez y hasta abajo: igual que `PlanUnificado`. */}
          {fuentes.map((f) => (
            <CuerpoDelDia
              key={`s-${f.id}`} phase={f.phase} week={f.week} dayIdx={f.idx} diaQueSeVe={dia.fecha} era={f.era}
              sessionsData={sessionsData} updateSession={updateSession} oneRMs={oneRMs}
              partes={['sesiones']} entarjetas abiertasPorDefecto={false}
            />
          ))}
          {fuentes.map((f) => (
            <CuerpoDelDia
              key={`n-${f.id}`} phase={f.phase} week={f.week} dayIdx={f.idx}
              sessionsData={sessionsData} updateSession={updateSession} oneRMs={oneRMs}
              partes={['notasDelDia']}
            />
          ))}
        </Fragment>
      ) : (
        /* UNA sola sesión también va en tarjeta (3 dic 2026, «Despliegue de rutinas»): el mismo look que con dos, pero ABIERTA para que
           «Iniciar entreno» siga a un toque. Las notas del día salen una vez, fuera y abajo (ver `CuerpoDelDia`). */
        <CuerpoDelDia
          key={`${llave}-${fuentes[0].id}`} phase={fuentes[0].phase} week={fuentes[0].week} dayIdx={fuentes[0].idx} diaQueSeVe={dia.fecha} era={fuentes[0].era}
          sessionsData={sessionsData} updateSession={updateSession} oneRMs={oneRMs}
          entarjetas abiertasPorDefecto
        />
      )}

      {/* La puerta al programa completo, al final y en voz baja. Antes era lo
          primero de la pantalla y encima era el camino de vuelta obligatorio;
          ahora abre una hoja encima y no se sale de aquí. */}
      {onVerPrograma && sinNada && (
        <button
          type="button" onClick={onVerPrograma} className="kp-press"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 48, padding: '0 18px', borderRadius: 14,
            border: 'none', background: LT.blue, color: '#fff', cursor: 'pointer', fontFamily: FONT, fontSize: 15, fontWeight: 800,
          }}
        >
          Ver todo el programa
          <ChevronRight size={16} />
        </button>
      )}
      {onVerPrograma && !sinNada && (
        <button
          type="button"
          onClick={onVerPrograma}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: -10, marginBottom: -12,
            border: 'none', background: 'transparent', cursor: 'pointer', padding: '6px 2px', minHeight: 44, // al dedo (p90)
            fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: LT.blue,
          }}
        >
          Ver todo el programa
          <ChevronRight size={14} />
        </button>
      )}
      <BotonHoy visible={!esHoyVisto} onClick={onVolverAHoy} />
    </div>
  );
};

/**
 * Una pieza del día dentro de «Plan» con equipo, de UN programa. Va envuelta en SU
 * programa (`ComoPrograma`): el ejercicio que puso el fisio se ve con el video del fisio
 * y lo que anota el atleta se guarda en el lugar de esa sesión, no en el del coach.
 *
 * `partes` dice cuál pieza dibuja (ver `CuerpoDelDia`). No hay un bloque por persona: las
 * sesiones de todos van juntas, y lo demás sale una sola vez, hasta abajo.
 */
const FuenteDelDia = ({ fuente, store, setStore, oneRMs, partes, autor, abiertas, fecha, diaQueSeVe }) => {
  // `fuente.era`: el atleta la cambió de día (ver `CuerpoDelDia`).
  const { programa, phase, week, idx } = fuente;
  const sessionsData = useMemo(() => registrosDe(programa, store), [programa, store]);
  const updateSession = useCallback(
    (id, cambio) => escribeRegistro(setStore, programa, id, cambio),
    [setStore, programa],
  );
  const cuerpo = (
    <CuerpoDelDia
      phase={phase} week={week} dayIdx={idx}
      sessionsData={sessionsData} updateSession={updateSession} oneRMs={oneRMs}
      partes={partes} entarjetas abiertasPorDefecto={abiertas} autor={autor} fecha={fecha} diaQueSeVe={diaQueSeVe} era={fuente.era}
    />
  );
  return (
    <ComoPrograma programa={programa}>
      {partes.includes('sesiones')
        ? <div id={`fuente-${programa.id}-${fuente.id}`} style={{ scrollMarginTop: 12 }}>{cuerpo}</div>
        : cuerpo}
    </ComoPrograma>
  );
};

/**
 * «Plan» de un atleta con EQUIPO: UN solo día con las sesiones de todos.
 *
 * Andrés, 1 oct 2026: «dia a dia al atleta le aparezca todas las sesiones de
 * todos, y en el plan también, pero que si lo quiere filtrar o separar, igual
 * puede». Antes había una pestaña por profesional; ahora hay una sola semana
 * (la del coach, con lo que otros le pegaron, y los programas aparte que van
 * por su cuenta), y el filtro «Ver» de arriba solo ESCONDE lo de los demás.
 *
 * Cada sesión es una TARJETA y dice de quién viene con una etiqueta chica. Se abren,
 * se anotan y se terminan como siempre (`CuerpoDelDia`), cada una en su programa.
 *
 * El día es UN todo (Andrés, 2 oct 2026: «el programa es un "todo"… no que la app se
 * la pase separándolo»): las tarjetas de todos van seguidas, sin un bloque por
 * persona, y después, UNA sola vez y hasta abajo —es lo menos importante—, las notas
 * y el porqué científico.
 */
const PlanUnificado = ({
  programas, store, setStore, oneRMs, vista, filtro, onFiltro, autores, onVerPrograma, onClaveVista, foco,
  hoy, semanas, pagina, llave, alCambiarSemana, numeroDeSemana, onVolverAHoy,
}) => {
  const visibles = useCallback(
    (d) => d.fuentes.filter((f) => !filtro || autorDe(f.programa) === filtro),
    [filtro],
  );
  /* Una semana de la tira (`n`: 0 = esta): la del coach en esa página y, desde esta semana en adelante, los programas aparte en SUS semanas de esas mismas fechas. */
  const cuenta = useCallback((n, queVista) => semanaUnificada(programas, store, { vista: queVista, hoy: fechaDePagina(n, hoy), conAparte: n >= 0 })
    .map((d) => ({ ...d, esHoy: n === 0 && d.esHoy })), [programas, store, hoy]);
  const dias = useMemo(() => cuenta(pagina, vista), [cuenta, pagina, vista]);
  const semanaDe = (n) => {
    if (n === pagina) return dias;
    const s = semanas.semanaDe(n);
    return cuenta(n, s && { faseId: s.phase.id, semana: s.week.num });
  };
  const fechaVista = useMemo(() => (pagina ? fechaDePagina(pagina, hoy) : undefined), [pagina, hoy]); // esta semana, la del reloj: como siempre
  // Abre en el día que se pidió, o en hoy; si ese día no tiene nada (o es otra semana), en el primero que sí. Vale para UNA semana (`llave`): ver `WeekDetail`.
  const abre = () => {
    if (vista?.aHoy) return { llave, clave: weekdayToday(hoy) }; // se tocó «Hoy»: el día de hoy, tenga o no sesión
    const quiere = vista?.dia ?? (pagina ? null : weekdayToday());
    const conSesion = dias.filter((d) => visibles(d).length > 0);
    const primero = conSesion.find((d) => visibles(d).some((f) => !f.descanso)) ?? conSesion[0];
    return { llave, clave: conSesion.some((d) => d.clave === quiere) ? quiere : (primero?.clave ?? quiere ?? 'Lun') };
  };
  const [abierto, setAbierto] = useState(abre);
  const actual = abierto.llave === llave ? abierto : abre();
  if (actual !== abierto) setAbierto(actual);
  const { clave } = actual;
  useEffect(() => { onClaveVista?.(clave); }, [clave, llave, onClaveVista]);

  const dia = dias.find((d) => d.clave === clave) ?? dias[0];
  const fuentes = visibles(dia);
  const conAutor = autores.length > 1;
  /* Dos programas de la MISMA persona el mismo día (uno asignado y otro comprado a su fisio) se veían idénticos y con dos «Por qué esta semana» sin decir de cuál (auditoría p111):
     cuando eso pasa, la etiqueta de cada sesión y cada explicación llevan además el nombre del programa. */
  const dePrograma = (f) => fuentes.filter((g) => g.programa.id !== f.programa.id && autorDe(g.programa) === autorDe(f.programa)).length > 0;
  const autorDeLaTarjeta = (f) => (conAutor || dePrograma(f) ? (dePrograma(f) ? { ...f.programa, mostrarTitulo: true } : f.programa) : null);
  /* Cuántas tarjetas trae el día: un doble trae una por turno; un descanso, ninguna.
     Con UNA sola se abre sola; con varias salen cerradas, como en un doble, para que
     se vea de un vistazo todo lo que toca. */
  const totalTarjetas = fuentes.reduce((n, f) => n + tarjetasDelDia(f.day), 0);
  /* Si se llegó tocando UNA sesión de «Hoy» (`foco`), la pantalla baja hasta ella: la
     del fisio puede quedar debajo de una sesión larga del coach, y sin esto parecería
     que el toque no abrió lo que se tocó. La primera ya queda arriba. */
  const primera = fuentes[0] ? `${fuentes[0].programa.id}-${fuentes[0].id}` : null;
  useEffect(() => {
    if (!foco || foco === primera) return undefined;
    const cuadro = requestAnimationFrame(() => {
      document.getElementById(`fuente-${foco}`)?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(cuadro);
  }, [foco, primera]);
  const nombreDia = weekdayLabel(dia.clave);
  const esHoyVisto = pagina === 0 && dia.clave === weekdayToday(hoy);

  return (
    <div style={{ padding: '14px 18px 110px', background: LT.bg, minHeight: '100svh', fontFamily: FONT }}>
      <FechaQueSeVe fecha={fechaDeLaSemana(dias.indexOf(dia), fechaDePagina(pagina, hoy))} esHoy={esHoyVisto} semana={numeroDeSemana} />
      <h1 style={{
        fontSize: 26, fontWeight: 800, color: LT.text, margin: '2px 0 14px',
        lineHeight: 1.15, letterSpacing: -0.4, paddingRight: 52,
      }}>
        {nombreDia.charAt(0).toUpperCase() + nombreDia.slice(1)}
      </h1>

      <FiltroDeAutor autores={autores} filtro={filtro} onFiltro={onFiltro} style={{ marginBottom: 12 }} />

      {/* La tira de la semana: cada punto es de un color, el de quien puso esa sesión. */}
      <TiraDeEntrenar
        pagina={pagina} hasta={semanas.hasta} alCambiar={alCambiarSemana}
        dias={(n) => semanaDe(n).map((d) => {
          const fs = visibles(d);
          const hay = fs.length > 0;
          const hecho = hay && fs.every((f) => f.hecha);
          const descanso = hay && fs.every((f) => f.descanso);
          return {
            corto: d.clave, numero: d.numero, puesto: n === pagina && d.clave === clave, esHoy: d.esHoy, apagado: !hay, hecho,
            puntos: hay && !descanso ? [...new Set(fs.filter((f) => !f.descanso).map((f) => f.programa.color ?? LT.blue))].slice(0, 3) : [],
            onClick: () => { if (n !== pagina) alCambiarSemana(n, { dia: d.clave }); else setAbierto({ llave, clave: d.clave }); },
            etiqueta: `${d.clave} ${d.numero}${d.esHoy ? ', hoy' : ''}${!hay ? ': sin sesión' : hecho ? ': hecha' : ''}`,
          };
        })}
      />

      {fuentes.length === 0 ? (
        <SinSesion texto={filtro ? 'Ese día no hay nada de esta persona' : undefined} />
      ) : (
        <>
          {fuentes.map((f) => (
            <FuenteDelDia
              key={`s-${f.programa.id}-${f.id}-${llave}`}
              fuente={f} fecha={fechaVista} store={store} setStore={setStore} oneRMs={oneRMs}
              partes={['sesiones']} autor={autorDeLaTarjeta(f)}
              abiertas={totalTarjetas <= 1 || foco === `${f.programa.id}-${f.id}`} diaQueSeVe={dia.fecha}
            />
          ))}
          {fuentes.map((f) => (
            <FuenteDelDia
              key={`n-${f.programa.id}-${f.id}-${llave}`}
              fuente={f} fecha={fechaVista} store={store} setStore={setStore} oneRMs={oneRMs} partes={['notasDelDia']}
            />
          ))}
        </>
      )}

      {onVerPrograma && (
        <button
          type="button"
          onClick={onVerPrograma}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: -10, marginBottom: -12,
            border: 'none', background: 'transparent', cursor: 'pointer', padding: '6px 2px', minHeight: 44, // al dedo (p90)
            fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: LT.blue,
          }}
        >
          Ver todo el programa
          <ChevronRight size={14} />
        </button>
      )}
      <BotonHoy visible={!esHoyVisto} onClick={onVolverAHoy} />
    </div>
  );
};

/* «Cambiar día» (la hoja «¿Qué sesión haces hoy?») se quitó el 16 oct 2026: mezclaba «hoy hago otra» con «me muevo de semana». Mover el plan vive en «Ajustar» (`programa/AjustarPlan.jsx`) y pasar un entreno a otro día, en «Cambiar de día» (`CambiarDeDia.jsx`). */

const HomeView = ({
  sessionsData, wellness, reloj, oneRMs = {}, fechasRM = {}, onGoTab, onAbrirHoja, onVerPrograma, cursor,
  onReanudar, semanasDelEquipo = 0, pausadosAparte = [], onReanudarPrograma, avisosDelCoach = [], onAceptarAviso, textoDeDonde = '',
  hayEquipo = false, conAutor = false, entradas = [], autores = [], filtro = null, onFiltro, onAbrirEntrada, onVerEntrada, resumen,
  altasDeEquipo = [], entradasDe, resumenDe,
}) => {
  // Tablet o más: la tarjeta de hoy a la izquierda y los cuadros a la derecha (reestructura visual, 15 oct 2026).
  const esAncha = useIsWide();
  const { t, coach, salud } = usePalabras();
  const { phases: PLAN, planMeta, kind, estructura, bibliotecas, demoActiva, comprasPorAtender, comprasFallo, reintentaCompras, programaActivo } = usePlan();
  const cambiarDeDia = useCambiarDeDia();
  // "Varias semanas": las tarjetas dicen la semana de corrido, no la fase.
  const deCorrido = estructura === 'semanas';
  const { perfil: profile, soloLectura, userId: atletaId } = usePerfilDeLaVista();
  /* Los avisos que ya aceptó con su «Entendido» (uno por aviso; se guardan con el resto de
     lo suyo). Hasta que cargue lo guardado no se enseña ninguno: uno ya aceptado saldría
     un instante y se iría. Un coach que mira la app del atleta no acepta nada por él. */
  const { loaded: estadoListo } = useAppState();
  useEsperaDeArranque('Cargando…', { activa: !estadoListo, tope: 6000 }); // sin lo guardado, la tarjeta de hoy todavía puede cambiar
  const [avisosVistos, setAvisosVistos] = useStorage('ui:avisos-vistos', {});
  const aceptaAviso = (clave) => setAvisosVistos((prev) => ({ ...prev, [clave]: new Date().toISOString() }));
  const displayName = profile?.full_name || profile?.username || 'Atleta';
  /* EL DÍA QUE SE MIRA (15 oct 2026). Andrés: «si pusimos los días de la semana en home, que cuando el atleta le pique vea su
     home de ese día». Tocar un día de la tira cambia lo que dice la tarjeta azul; `null` = hoy. Solo cambia lo que se ENSEÑA:
     la fase y la semana siguen siendo de hoy. Y la tira se DESLIZA (16 oct 2026): hacia la izquierda enseña las semanas que vienen del
     plan, día por día; hacia la derecha regresa. Entrenar un día de otra semana es darle play ahí: no mueve el plan. */
  const hoy = useDiaDeHoy();
  const posHoy = (hoy.getDay() + 6) % 7;
  const [posVista, setPosVista] = useState(null);
  const [semanaVista, setSemanaVista] = useState(0);   // 0 = esta semana, 1 = la que viene…
  const pos = posVista ?? posHoy;
  const esHoyVista = semanaVista === 0 && pos === posHoy;
  // Hasta dónde se puede mirar: las semanas que le quedan al plan. Una rutina que se repite es siempre la misma semana.
  const semanasPorVer = Math.max(kind === 'weekly' || !cursor ? 0 : semanasPorDelante(PLAN, cursor), hayEquipo ? semanasDelEquipo : 0);
  const fechaBase = useMemo(() => { const d = new Date(hoy); d.setDate(d.getDate() + semanaVista * 7); return d; }, [semanaVista, hoy]);
  const fechaVista = useMemo(() => (esHoyVista ? new Date() : fechaDeLaSemana(pos, fechaBase)), [pos, esHoyVista, fechaBase]);
  const cuando = { hoy: esHoyVista, fecha: fechaVista };
  const volverAHoy = () => { setSemanaVista(0); setPosVista(null); };
  /* Lo que toca ese día según el calendario del dispositivo (no según lo marcado), con lo que el atleta haya cambiado de día (14 dic 2026). Con equipo y sin él sale de la misma
     función (`entradasDeHoy`, `semanaUnificada`): antes un solo programa llevaba su propia cuenta. */
  const entradasVista = useMemo(() => (esHoyVista ? entradas : entradasDe(fechaVista)), [esHoyVista, entradasDe, entradas, fechaVista]);
  // Las del programa que abre Home, una por sesión del día; `next` es la primera.
  const entradasDelDia = useMemo(() => entradasVista.filter((e) => e.programa.id === programaActivo?.id), [entradasVista, programaActivo?.id]);
  const next = entradasDelDia[0] ?? null;
  // «Tu semana» (la tira): cuenta lo de todos y respeta el filtro.
  const week = useMemo(() => {
    const r = semanaVista ? resumenDe(fechaBase) : resumen;
    return semanaVista ? { ...r, days: r.days.map((d) => ({ ...d, isToday: false })) } : r;
  }, [semanaVista, resumen, resumenDe, fechaBase]);
  /* Las páginas del carrusel de la tira: esta semana y las que le quedan al plan, cada una con sus siete días (el plan contado hasta
     esa fecha). La que se mira usa los datos de arriba; las demás se calculan aquí, porque al deslizar se ven antes de soltar el dedo. */
  const semanasDeLaTira = useMemo(() => Array.from({ length: semanasPorVer + 1 }, (_, n) => {
    const fecha = new Date(hoy); fecha.setDate(fecha.getDate() + n * 7);
    if (n === semanaVista) return { fecha, dias: week.days };
    const dias = resumenDe(fecha).days;
    return { fecha, dias: n ? dias.map((d) => ({ ...d, isToday: false })) : dias };
  }), [semanasPorVer, semanaVista, week, resumenDe, hoy]);
  // Un día con dos entradas se dice «2 sesiones», no «Fuerza + Movilidad»: así no
  // se lee como una sola (Andrés, 29 sep 2026).
  const nombreDeSemana = (d) => (d.sesiones > 1 ? `${d.sesiones} sesiones` : sinDuracion(d.name || ''));
  /* Un día con dos entradas (mañana y tarde) es UN día: «Completada» solo cuando lo están las dos, y la
     tarjeta dice sus dos sesiones, igual que un doble de antes. */
  const cursorCompleted = next ? entradasDelDia.every((h) => h.hecha) : false;

  // Tiempo estimado y conteo de ejercicios del workout
  /* Las NOTAS no son ejercicios. Antes una sesión de velocidad hecha solo de
     tres renglones de nota decía "3 ejercicios · ~55 min": ni tenía ejercicios
     ni nadie había dicho que durara 55 minutos. Sin ejercicios reales no se
     inventa duración; se dice qué tipo de sesión es. */
  const sessionMeta = useMemo(() => {
    if (!next) return { exercises: 0, duration: null };
    const d = next.day;
    const reales = (lista) => (lista || []).filter((e) => !e.isNote).length;
    const tipo = tipoDeSesion(d).label;
    // Dos entradas el mismo día: sus ejercicios se suman y no se inventa una duración (cada tarjeta trae la suya).
    if (entradasDelDia.length > 1) {
      return { exercises: entradasDelDia.reduce((n, h) => n + reales(h.day.exercises), 0), duration: null, agrupadas: true };
    }
    const n = reales((sesionQueRepite(next.week, next.dayIdx)?.day ?? d).exercises);
    // La duración que trae escrita el propio plan en el nombre («· ~70 min»), si la trae.
    return { exercises: n, duration: n ? (minutosDelNombre(d.name || '') || '~55 min') : tipo };
  }, [next, entradasDelDia]);

  /* LA FOTO DE LA TARJETA: la de la fase de hoy; si no tiene, la del plan; si tampoco, la tarjeta oscura. Con equipo puede
     no tocar sesión del coach principal hoy (`next` vacío) y aun así hay una fase en la que va: se usa esa. */
  const faseDeHoy = next?.phase ?? PLAN.find((f) => f.id === cursor?.phaseId) ?? PLAN[0] ?? null;
  const tituloFoto = kind === 'weekly' ? (planMeta?.title || 'Rutina semanal')
    : deCorrido ? (planMeta?.title || 'Tu programa') : (faseDeHoy?.name ?? '');
  // Lo de 1RM: el máximo que guardó más recientemente (los de antes no tienen fecha: el más pesado), en su unidad.
  const unidadPeso = profile?.unidad_peso || 'kg';
  const mejorRM = useMemo(() => maximoParaHome(oneRMs, fechasRM, LEVANTAMIENTOS), [oneRMs, fechasRM]);
  const con1RM = !salud;

  /* El título de hoy. Una sesión: su nombre, sin «· ~70 min» pegado. Dos
     (mañana y tarde): una etiqueta por cada una, no «Velocidad + Lower
     Strength» (Andrés, 29 sep 2026). Ver `lib/sesiones.js`. */
  const sesionesDeHoy = next ? sesionesDelTitulo(entradasDelDia.length > 1 ? entradasDelDia.map((h) => h.day) : next.day) : [];
  const sessionTitle = next ? (sinDuracion(next.day.name || '') || textoDeSesiones(sesionesDeHoy) || next.day.day) : '';

  /* Las sesiones de la tarjeta de hoy, una por una, cada una con el aspecto de su tipo (ícono y color). Un día con dos entradas
     (mañana y tarde) es UN día con dos sesiones. */
  const sesionesDelCartel = next
    ? (entradasDelDia.length > 1 ? entradasDelDia : [{ day: next.day }]).map((h, i) => ({
      nombre: entradasDelDia.length > 1 ? (sesionesDeHoy[i]?.nombre || `Sesión ${i + 1}`) : sessionTitle,
      aspecto: aspectoDelTipo(h.day),
    }))
    : [];
  const diaDeLaRutina = next && kind === 'weekly' ? weekdayLabel(next.day.day) : null;
  const metaDelCartel = [
    // Solo una rutina que se repite dice aquí el día de la semana, que en ninguna otra parte se menciona.
    diaDeLaRutina ? { Icono: CalendarDays, texto: diaDeLaRutina.charAt(0).toUpperCase() + diaDeLaRutina.slice(1) } : null,
    // Cuántos ejercicios ya no va en la tarjeta (30 oct 2026, ejemplo de Andrés: menos datos); se ven al abrirla.
    // Sin ejercicios reales la «duración» es el tipo de sesión, no un tiempo: sin reloj.
    sessionMeta.duration ? { Icono: sessionMeta.exercises ? Clock : null, texto: sessionMeta.duration } : null,
    // Una clase dice cuánto dura (si se sabe).
    next && !sessionMeta.duration && claseDe(next.day) && duracionTexto(claseDe(next.day).duracion) ? { Icono: Clock, texto: duracionTexto(claseDe(next.day).duracion) } : null,
  ].filter(Boolean);

  /* REESTRUCTURA VISUAL (15 oct 2026): Home con la forma de las capturas de Andrés. Arriba el saludo y la tira de la semana;
     la tarjeta azul «Hoy te toca»; cuatro cuadros (Salud, la fase, Entrenar libre, Stickers); 1RM abajo.
     En tablet o compu, la tarjeta de hoy a la izquierda y los cuadros a la derecha. Lo que hacía cada cosa no cambió:
     solo su forma. «Plan · Ver» y la foto de la fase son ahora el cuadro de la fase (con la foto de fondo si la tiene). */
  const tipoHoy = next ? tipoDeSesion(next.day).label : '';
  // Dar play a una sesión de otro día (o de otra semana) la abre ahí mismo: se hace y se marca en SU día; el plan no se mueve.
  // «Empezar» abre el ENTRENO de esa sesión (si hoy toca otro día, ese día): el botón de la sesión lo recoge al aparecer.
  const abreEntrada = (e) => onAbrirEntrada(e, esHoyVista ? null : fechaVista);
  // «Ver el entreno» (16 dic 2026): abre el día en Entrenar SIN empezar (no pone `inicio`); «Empezar» sigue abriendo la guía.
  const verEntrada = (e) => (onVerEntrada ?? onAbrirEntrada)(e, esHoyVista ? null : fechaVista);
  const cuantosEjercicios = (day) => (day?.exercises ?? []).filter((x) => !x.isNote).length;
  // «Cambiar de día» debajo de los botones de cada sesión: qué hace, o `null` si no se puede (empezada, hecha, solo lectura o sin a dónde moverla).
  const cambioDe = (e) => (cambiarDeDia?.puede(e.programa, e.id, claveDeDia(fechaVista)) ? () => cambiarDeDia.abre({ programa: e.programa, id: e.id }) : null);
  // La marca de una que el atleta cambió de día: «Reprogramado – sáb 19». Tocarla abre su hoja.
  const reprogramadoDe = (e) => (e.era ? { texto: textoReprogramado(e.era), onClick: cambiarDeDia ? () => cambiarDeDia.abre({ programa: e.programa, id: e.id }) : null } : null);
  const sesionesDeLaTarjeta = next
    ? (entradasDelDia.length > 1
      ? entradasDelDia.map((h, i) => {
        // Cada sesión del día es suya: su propio estado (sin empezar, en curso o terminada) y su propio botón.
        const reg = sessionsData[h.id];
        return {
          id: h.id, day: h.day, nombre: sesionesDelCartel[i]?.nombre,
          meta: [tipoDeSesion(h.day).label, minutosDelNombre(h.day.name || '') || null].filter(Boolean),
          hecha: h.hecha,
          enMarcha: !h.hecha && Object.keys(reg?.entreno?.hechos ?? {}).length > 0,
          onAbrir: () => abreEntrada(h), onVer: () => verEntrada(h), ejercicios: cuantosEjercicios(h.day), onCambiarDeDia: cambioDe(h), reprogramado: reprogramadoDe(h),
        };
      })
      : [{ id: next.id, day: next.day, nombre: sessionTitle, meta: [tipoHoy, ...metaDelCartel.map((m) => m.texto).filter((x) => x !== tipoHoy)], onVer: () => verEntrada(next), ejercicios: cuantosEjercicios(next.day), onCambiarDeDia: cambioDe(next), reprogramado: reprogramadoDe(next) }])
    : [];
  const abrirLaDeHoy = next ? () => abreEntrada(next) : undefined;
  // Un entreno guiado a medias (tiene pasos hechos y la sesión no está terminada): la tarjeta dice «Seguir», no «Empezar».
  const entrenoEnMarcha = !!next && !cursorCompleted && Object.keys(sessionsData[next.id]?.entreno?.hechos ?? {}).length > 0;
  const enPausa = !!cursor?.pausa;
  const etiquetaDeFase = kind === 'weekly' ? 'Tu rutina' : deCorrido ? 'Tu programa' : `Fase ${faseDeHoy?.num ?? ''}`;
  const conLibre = !soloLectura && atletaId && !demoActiva;

  const laDelDiaEsPrimera = !enPausa && pausadosAparte.length === 0;
  const descanso = (
    <HoyDescansas
      cargaDestino={laDelDiaEsPrimera}
      /* Si el coach puso descanso, se dice descanso: "no tienes rutina asignada" suena a que algo falta, y no falta nada. */
      titulo={esHoyVista
        ? (week.days[pos]?.descanso ? 'Hoy descansas' : 'Hoy no te toca entrenar')
        : `${weekdayLabel(week.days[pos]?.key).replace(/^./, (c) => c.toUpperCase())}: ${week.days[pos]?.descanso ? 'descanso' : 'sin sesión'}`}
      siguiente={esHoyVista && week.next ? `Sigue: ${weekdayLabel(week.next.key)}${nombreDeSemana(week.next) ? ` · ${nombreDeSemana(week.next)}` : ''}` : null}
      vacia={esHoyVista ? t('Aún no hay entrenamientos en tu semana.') : null}
      cuando={cuando}
      boton={t('Ver mi plan')}
      onVerPlan={() => onGoTab('plan')}
    />
  );

  return (
    <div style={{ paddingBottom: 110, background: UI.fondo, minHeight: '100svh', fontFamily: FONT }}>
      <Saludo nombre={displayName} />

      {/* Alguien quiere atenderlo: se lo pregunta la portada (solo si hay una pendiente). */}
      <AvisoDeInvitacion />

      {/* Un profesional de su equipo le dio de alta: se lo dice la portada durante 7 días. */}
      {estadoListo && altasDeEquipo.filter((p) => !avisosVistos[`alta:${p.id}`]).map((p) => (
        <div key={p.id} style={{
          margin: '12px 18px 0', background: KP.mintSoft, borderRadius: 16, padding: '13px 15px',
          display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
        }}>
          <Check size={18} color={KP.mint} strokeWidth={3} style={{ flexShrink: 0 }} />
          <div style={{ flex: '1 1 160px', fontSize: 14, fontWeight: 700, color: LT.text, lineHeight: 1.35 }}>
            {nombreCorto(p.profesional?.full_name) || 'Tu fisio'} te dio de alta el {new Date(p.altaEn).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}
          </div>
          {!soloLectura && <BotonEntendido color="#00805A" style={{ marginLeft: 'auto' }} onClick={() => aceptaAviso(`alta:${p.id}`)} />}
        </div>
      ))}

      {/* Su fisio le dio de alta: se lo dice la portada durante 7 días. El programa
          sigue en «Programa», solo para consultar: no se bloquea nada. */}
      {estadoListo && altaReciente(profile?.alta_en) && !avisosVistos[`alta:perfil:${profile.alta_en}`] && (
        <div style={{
          margin: '12px 18px 0', background: KP.mintSoft, borderRadius: 16, padding: '13px 15px',
          display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
        }}>
          <Check size={18} color={KP.mint} strokeWidth={3} style={{ flexShrink: 0 }} />
          <div style={{ flex: '1 1 160px', fontSize: 14, fontWeight: 700, color: LT.text, lineHeight: 1.35 }}>
            {coach?.full_name || 'Tu fisio'} te dio de alta el {new Date(profile.alta_en).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}
          </div>
          {!soloLectura && <BotonEntendido color="#00805A" style={{ marginLeft: 'auto' }} onClick={() => aceptaAviso(`alta:perfil:${profile.alta_en}`)} />}
        </div>
      )}

      {/* Su coach le movió o pausó el plan: se lo dice la portada hasta que lo acepte con «Entendido». */}
      {avisosDelCoach.map(({ programa, aviso }) => (
        <AvisoDelCoach
          key={programa.id} aviso={aviso} etiqueta={conAutor ? etiquetaDePrograma(programa) : undefined}
          onEntendido={soloLectura ? undefined : () => onAceptarAviso(programa)}
        />
      ))}

      <div style={{
        display: 'grid', gridTemplateColumns: esAncha ? 'minmax(0, 1.08fr) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: esAncha ? 20 : 16,
        padding: '16px 18px 0', maxWidth: 1180, margin: '0 auto', alignItems: 'start',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <TiraDeSemana
            dias={week.days} elegido={pos} onElegir={(i) => setPosVista(i === posHoy ? null : i)}
            semanas={semanasDeLaTira} semana={semanaVista} onSemana={setSemanaVista}
          />
          {/* CON EQUIPO la sesión de hoy es UNA tarjeta con lo de todos, cada cosa con el nombre de quien la puso
              (Andrés, 1 oct 2026). Sin equipo, la de un programa. */}
          {hayEquipo && <FiltroDeAutor autores={autores} filtro={filtro} onFiltro={onFiltro} />}
          {/* `cargaDestino`: hacia la PRIMERA tarjeta azul se encoge la pantalla de carga al abrir la app (`lib/cargaDeArranque.js`). */}
          <div data-recorrido="plan" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {enPausa && <HoyEnPausa cargaDestino texto={textoDeDonde} onReanudar={soloLectura ? undefined : onReanudar} cuando={cuando} />}
          {pausadosAparte.map(({ programa, texto }, i) => (
            <HoyEnPausa
              key={programa.id} cargaDestino={!enPausa && i === 0} texto={texto} etiqueta={etiquetaDePrograma(programa)} cuando={cuando}
              onReanudar={soloLectura ? undefined : () => onReanudarPrograma(programa)}
            />
          ))}
          {hayEquipo ? (
            entradasVista.length > 0 ? (
              <HoyTeTocaEquipo
                cargaDestino={laDelDiaEsPrimera} onVer={verEntrada}
                entradas={entradasVista} onAbrir={abreEntrada} conAutor={conAutor} cuando={cuando} cambiarDeDia={cambioDe} reprogramadoDe={reprogramadoDe}
              />
            ) : (enPausa ? null : descanso)
          ) : enPausa ? null : sesionesDeLaTarjeta.length > 0 ? (
            <HoyTeToca
              cargaDestino={laDelDiaEsPrimera}
              sesiones={sesionesDeLaTarjeta}
              completada={cursorCompleted} enMarcha={entrenoEnMarcha}
              onAbrir={abrirLaDeHoy}
              cuando={cuando}
            />
          ) : descanso}
          </div>
          {/* El Apple Watch (fase 5): volver a conectarlo en este iPhone, o la invitación de la primera semana. Quien mira la app de otra persona no la ve.
              Y si empezó un entreno en el reloj sin el iPhone (parte 3.6), que sigue ahí: «Entreno en curso en tu reloj». */}
          {!soloLectura && <EntrenoEnElReloj />}
          {!soloLectura && <RelojEnHome />}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          {/* LOS ATAJOS (30 oct 2026, la «C» que eligió Andrés): Salud en una franja y los demás en cuadritos con la palabra adentro, sin datos.
              Cada uno abre lo mismo que su cuadro de antes. */}
          <div data-recorrido="atajos" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Salud (ahí también se conecta el reloj): dolor del día o lo que midió el reloj. */}
            <FranjaDeSalud dolor={wellness[today()]?.soreness ?? null} reloj={reloj} salud={salud} onAbrir={() => onAbrirHoja('wellness')} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
              {/* La puerta al programa completo. */}
              {faseDeHoy && (
                <Cuadrito
                  tono="cielo" Icono={Layers} texto="Programa" recorrido="programa" onClick={onVerPrograma}
                  etiquetaAccesible={`${etiquetaDeFase}: ${tituloFoto || planMeta?.title || t('Mi plan')}. Ver el programa`}
                />
              )}
              {/* 1RM no sale a un paciente de fisio. */}
              {con1RM && (
                <Cuadrito
                  tono="violeta" Icono={Calculator} texto="1RM" onClick={() => onAbrirHoja('oneRM')}
                  etiquetaAccesible={mejorRM ? `1RM: ${mejorRM.nombre} ${desdeKilos(mejorRM.kg, unidadPeso)} ${etiquetaUnidad(unidadPeso)}` : '1RM: anotar'}
                />
              )}
              {/* Entrenar por su cuenta y sus stickers. Quien mira la app de otra persona no los ve. */}
              {conLibre && <EntrenoLibre userId={atletaId} unidadPeso={unidadPeso} variante="atajos" />}
            </div>
          </div>

          {/* Lo que registró por su cuenta (correr, pádel…): con plan solo vivía en Mi perfil → Mis métricas (auditoría p29). Sin nada registrado no sale. */}
          {conLibre && <EntrenoLibre userId={atletaId} unidadPeso={unidadPeso} variante="historial" />}
          {/* Las bibliotecas de clases que compró («todas mis clases»): una tarjeta por biblioteca. */}
          {bibliotecas.map((b) => <TarjetaDeBiblioteca key={b.id} biblioteca={b} onAbrir={() => onAbrirHoja(`biblioteca:${b.id}`)} />)}
          {/* Un plan comprado que venció, que no se pudo cobrar o que no cargó: se dice, no desaparece (p9, p10). */}
          <AvisosDeCompra porAtender={comprasPorAtender} fallo={comprasFallo} reintenta={reintentaCompras} />
        </div>
      </div>
      <BotonHoy visible={!esHoyVista} onClick={volverAHoy} />
    </div>
  );
};

const COLOR_DEL_TONO = { verde: LT.mint, ambar: T.warning, rojo: T.danger, neutro: T.text3 };

/* Cómo se dice el estado de UNA medida del reloj frente a lo normal del atleta (ver `resumenDeRecuperacion`). */
const ESTADO_DE_MEDIDA = {
  bien: ['Esta semana, normal', LT.mint],
  atencion: ['Esta semana, fuera de lo normal', T.warning],
  'sin-base': ['Aprendiendo qué es normal en ti', T.text3],
  'sin-datos': ['Sin datos esta semana', T.text3],
};

/** Una medida que dejó el reloj: el valor más reciente, cómo va la semana y lo normal del atleta. Solo se lee: no se escribe. */
const FilaDelReloj = ({ nombre, icono: Icono, medida, reciente }) => {
  const [texto] = ESTADO_DE_MEDIDA[medida.estado] ?? ESTADO_DE_MEDIDA['sin-datos'];
  return (
    <Fila
      izquierda={<IconoDeFila color={KP.ink2} fondo={UI.relleno}><Icono size={18} /></IconoDeFila>}
      texto={nombre}
      detalle={`${texto}${medida.base !== null ? ` · normal: ${medida.base} ${medida.unidad}` : ''}`}
      valor={reciente ? `${reciente.valor} ${medida.unidad}` : '—'} valorTono="neutro"
    />
  );
};

/* SALUD DIARIA. Andrés, 10 oct 2026: «si el atleta tiene reloj, las dos casillas se llenan con eso; si no tiene, que la app no las pida». El pulso en reposo,
   la variabilidad cardiaca (HRV) y el sueño se leen de lo que importó el reloj (`useRecuperacionReciente`). Lo ÚNICO que el atleta anota es el dolor muscular
   (con pacientes de un fisio: «dolor o molestia», porque puede venir de cualquier parte). Motivación, fatiga y el sueño anotado se quitaron: al coach no le
   servían. Lo viejo que ya estaba guardado en `wr:wellness` se queda en la cuenta, sin usarse.
   Reestructura visual (15 oct 2026): tarjeta azul arriba con el veredicto, el reloj y el dolor como listas agrupadas, el dolor con el deslizador nuevo. */
const WellnessView = ({ wellness, setWellness, reloj, enHoja = false }) => {
  const { salud } = usePalabras();
  const { perfil, userId, soloLectura } = usePerfilDeLaVista();
  const [date, setDate] = useState(today());
  const [metricas, setMetricas] = useState(null); // null | 'importar' | 'recuperacion'
  const dayData = wellness[date] || {};
  const updateDay = (field, value) => setWellness(prev => ({ ...prev, [date]: { ...prev[date], [field]: value } }));
  const nombreDelDolor = salud ? 'Dolor o molestia' : 'Dolor muscular';

  const chartData = useMemo(() => Object.keys(wellness).sort()
    .filter(d => wellness[d].soreness != null)
    .slice(-14)
    .map(d => ({ date: d.slice(5), dolor: wellness[d].soreness })), [wellness]);

  const { lectura, hayReloj, resumen, recientes } = reloj;
  const atleta = { id: userId, full_name: perfil?.full_name, username: perfil?.username, unidad_peso: perfil?.unidad_peso };

  return (
    <div style={{ paddingBottom: enHoja ? 0 : 100, display: 'flex', flexDirection: 'column', gap: 18, fontFamily: FONT, ...(enHoja ? null : { padding: '20px 18px 100px' }) }}>
      <TarjetaHeroe
        etiqueta={lectura ? 'Tu recuperación' : 'Salud de hoy'}
        titulo={lectura ? lectura.titulo : '¿Cómo estás hoy?'}
        detalle={lectura ? lectura.detalle : null}
        accion={lectura ? <span aria-hidden="true" style={{ display: 'block', width: 14, height: 14, borderRadius: '50%', background: COLOR_DEL_TONO[lectura.tono] ?? '#fff', boxShadow: '0 0 0 3px rgba(255,255,255,0.3)' }} /> : null}
      />

      <Grupo titulo={nombreDelDolor} pie={salud ? 'De cualquier parte del cuerpo.' : 'Qué tan adolorido estás de los músculos.'}>
        <Fila
          texto="Día"
          derecha={(
            <input
              type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Día que anotas" disabled={soloLectura}
              style={{ border: 'none', background: 'transparent', color: KP.blue, fontFamily: FONT, fontSize: letraDeCampo(15.5), fontWeight: 600, textAlign: 'right', outline: 'none' }}
            />
          )}
        />
        <div className="ui-fila" style={{ padding: '14px 16px 16px' }}>
          <Deslizador
            etiqueta={dayData.soreness == null ? 'Sin anotar' : dayData.soreness === 0 ? (salud ? 'Sin molestia' : 'Sin dolor') : 'Hoy'}
            valor={dayData.soreness ?? null} onCambio={v => !soloLectura && updateDay('soreness', v)} color={T.danger} extremos={['0 nada', '10 muy fuerte']}
          />
          {dayData.soreness == null && !soloLectura && (
            <Boton tipo="secundario" chico onClick={() => updateDay('soreness', 0)} estilo={{ marginTop: 12 }}>{salud ? 'Sin molestia' : 'Sin dolor'}</Boton>
          )}
        </div>
      </Grupo>

      {hayReloj && (
        <Grupo titulo="Lo que midió tu reloj">
          <FilaDelReloj nombre="Pulso en reposo" icono={HeartPulse} medida={resumen.reposo} reciente={recientes.reposo} />
          <FilaDelReloj nombre="Variabilidad cardiaca" icono={Activity} medida={resumen.hrv} reciente={recientes.hrv} />
          <FilaDelReloj nombre="Sueño" icono={Moon} medida={resumen.sueno} reciente={recientes.sueno} />
          {!soloLectura && <Fila texto="Ver mi recuperación" tono="enlace" onClick={() => setMetricas('salud')} />}
        </Grupo>
      )}

      {!hayReloj && !soloLectura && (
        <Grupo titulo="Tu reloj" pie="Con tu reloj, tu pulso en reposo, tu variabilidad cardiaca y tu sueño se llenan solos.">
          <Fila izquierda={<IconoDeFila><Upload size={18} /></IconoDeFila>} texto="Importar entrenos del reloj" tono="enlace" onClick={() => setMetricas('importar')} />
        </Grupo>
      )}

      {chartData.length >= 2 && (
        <Grupo titulo="Últimos 14 días">
          <div style={{ padding: '14px 10px 8px 0' }}>
            <ResponsiveContainer width="100%" height={170}>
              <LineChart data={chartData}>
                <XAxis dataKey="date" tick={{ fill: KP.ink3, fontSize: 11 }} axisLine={{ stroke: UI.hilo }} tickLine={false} />
                <YAxis domain={[0, 10]} tick={{ fill: KP.ink3, fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip contentStyle={{ background: '#fff', border: 'none', borderRadius: 12, fontSize: 13, boxShadow: KP.shPop }} />
                <Line type="monotone" dataKey="dolor" stroke={T.danger} strokeWidth={3} dot={{ fill: T.danger, r: 3.5 }} name={nombreDelDolor} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Grupo>
      )}

      {metricas && <AbreMetricas atleta={atleta} esAtleta abrirEn={metricas} onCerrar={() => setMetricas(null)} />}
    </div>
  );
};

// Los mismos 9 levantamientos que usa el cálculo de kilos por porcentaje (ver `lib/cargaPorcentaje.js`).
const ONE_RM_LIFTS = LEVANTAMIENTOS;

/* 1RM. Reestructura visual (15 oct 2026): la calculadora como dos filas con su número, el resultado en la tarjeta azul y los
   máximos guardados en una lista agrupada, cada uno con su casilla a la derecha. */
const OneRMView = ({ oneRMs, ponRM, enHoja = false }) => {
  const { perfil: profile } = usePerfilDeLaVista();
  const unidad = profile?.unidad_peso || 'kg';
  const u = etiquetaUnidad(unidad);
  const [calc, setCalc] = useState({ weight: '', reps: '' });
  // La calculadora no necesita convertir: entra un peso y sale un 1RM en esa
  // misma unidad. Solo cambia la etiqueta. Los 1RM GUARDADOS sí se convierten,
  // porque de ellos salen los pesos recomendados de todo el plan.
  const result = useMemo(() => calc1RM(calc.weight, calc.reps), [calc]);
  const recorrido = useRecorridoDePantalla(['rm'], { enVentana: true });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, fontFamily: FONT, ...(enHoja ? null : { padding: '20px 18px 100px' }) }}>
      {/* En la hoja, el título «1RM» ya lo dice la cabecera: no se repite. */}
      {!enHoja && <h1 style={{ fontSize: 32, fontWeight: 800, color: T.text, margin: 0, letterSpacing: -0.8 }}>1RM</h1>}

      <div data-recorrido="calculadora">
      <Grupo titulo="Calculadora" pie="Peso que usaste y repeticiones cerca del fallo.">
        <Fila texto="Peso" derecha={<EntradaNumero etiqueta="Peso usado" unidad={u} valor={calc.weight} onCambio={v => setCalc(c => ({ ...c, weight: v }))} ancho={110} />} />
        <Fila texto="Repeticiones" derecha={<EntradaNumero etiqueta="Repeticiones" unidad="reps" valor={calc.reps} onCambio={v => setCalc(c => ({ ...c, reps: v }))} ancho={110} />} />
      </Grupo>
      </div>
      {result && (
        <TarjetaHeroe etiqueta="1RM estimado" titulo={`${result.avg} ${u}`} detalle={`Brzycki ${result.brzycki} ${u} · Epley ${result.epley} ${u}`} />
      )}

      <div data-recorrido="guardados">
      <Grupo titulo="Tus 1RM guardados" pie="El plan usa estos para calcular tus cargas. Recalíbralos al empezar cada fase.">
        {ONE_RM_LIFTS.map(lift => (
          <Fila
            key={lift.key} texto={lift.nombre}
            derecha={(
              <EntradaNumero
                etiqueta={`1RM de ${lift.nombre}`} unidad={u} ancho={110}
                valor={oneRMs[lift.key] == null ? '' : desdeKilos(oneRMs[lift.key], unidad)}
                onCambio={v => ponRM(lift.key, v ? aKilos(v, unidad) : null)}
              />
            )}
          />
        ))}
      </Grupo>
      </div>
      {recorrido.elemento}
    </div>
  );
};

/**
 * Navegacion del atleta.
 *
 * En el telefono va pegada abajo de pared a pared: es donde llega el pulgar.
 *
 * En la computadora esa misma franja se estiraba a 1430px con cinco botoncitos
 * perdidos en el centro, y el cursor no tiene el problema del pulgar. Ahi se
 * convierte en una barra flotante centrada, del ancho de su contenido.
 */
/* En la computadora la navegación es la barra lateral azul (reestructura visual, 15 oct 2026, como «Home · Computadora» de las capturas de Andrés):
   aquí no se dibuja nada y `BarraLateralDelAtleta` usa los mismos botones. */
// EL PUNTO ● DEL CENTRO (23 oct 2026, Activity Tracker): registrar una actividad por su cuenta, tenga o no plan («Entrenar» es su plan; el punto, lo que hace aparte).
// Es el punto azul de T•LAB: grande, al centro, un poco más arriba que los demás.
function BotonDelPunto({ onClick, esCompu = false }) {
  return (
    <button
      type="button" onClick={onClick} aria-label="Registrar una actividad" className="kp-press"
      style={{ flex: esCompu ? undefined : 1, minWidth: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, background: 'transparent', border: 'none', cursor: 'pointer', fontFamily: FONT, color: KP.blue, touchAction: 'manipulation', padding: esCompu ? 0 : '4px 8px' }}
    >
      {/* AL RAS (17 dic 2026, opción A de https://claude.ai/artifact/SC5uU8LYwk9ubHjRnY33GT): el mismo punto azul, chico y dentro de la barra, del alto de los íconos
          de las otras pestañas. Antes medía 54 px y sobresalía 18 px de la barra, y la cápsula del entreno en curso tenía que subir para no taparlo. */}
      <span aria-hidden="true" data-recorrido="registrar" style={{ width: 28, height: 28, borderRadius: '50%', background: KP.blue, display: 'grid', placeItems: 'center', boxShadow: '0 4px 10px rgba(30,64,224,0.28)' }}>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#fff' }} />
      </span>
      <span style={{ fontSize: 11.5, fontWeight: 700 }}>Registrar</span>
    </button>
  );
}

const BottomNav = ({ active, onChange, conExplorar = true, onRegistrar = null }) => {
  const esCompu = useIsDesktop();
  const { salud } = usePalabras();
  const { sinLeer } = useMensajes();
  /* Tres botones (Andrés, 7 oct 2026). «Home» es lo que antes se llamaba «Hoy». «Entrenar» es lo que antes se
     llamaba «Plan»: abre la sesión de hoy (lo que tocaba ya lo decía la tarjeta azul de Home, y «Plan» sonaba a
     otra cosa); a un paciente de un fisio le dice «Sesión». Bienestar y 1RM viven dentro de Home. */
  if (esCompu) return null;
  /* Y «Explorar» (12 oct 2026): los coaches con planes a la venta. El punto ● va en medio (Activity Tracker, maqueta v4).
     Desde el 30 oct 2026 son los mismos cinco para todos, con o sin plan: Home · Entrenar · ● · Mensajes · Explorar. */
  const items = [
    { id: 'home', label: 'Home', icon: HomeIcon },
    { id: 'plan', label: salud ? 'Sesión' : 'Entrenar', icon: Dumbbell },
    ...(onRegistrar ? [{ id: 'punto' }] : []),
    { id: 'messages', label: 'Mensajes', icon: MessageCircle },
    ...(conExplorar ? [{ id: 'explore', label: 'Explorar', icon: Compass }] : []),
  ];
  return (
    <Fijo capa="barra" data-barra-de-la-app data-barra-inferior style={{
      background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
      display: 'flex',
      ...(esCompu ? {
        bottom: 22, left: '50%', transform: 'translateX(-50%)',
        border: 'none', borderRadius: 999,
        padding: '8px 10px', gap: 4, boxShadow: KP.shPop,
      } : {
        bottom: 0, left: 0, right: 0,
        borderTop: `1px solid ${KP.line}`,
        padding: '8px 4px max(10px, var(--zona-abajo))',
        justifyContent: 'space-around',
      }),
    }}>
      {items.map(item => {
        if (item.id === 'punto') return <BotonDelPunto key="punto" onClick={onRegistrar} />;
        const Icon = item.icon;
        const isActive = active === item.id;
        return (
          /* Reestructura visual (15 oct 2026), como la barra de las capturas de Andrés: ícono y nombre, la elegida en azul, sin píldora detrás. */
          <button key={item.id} type="button" onClick={() => onChange(item.id)} aria-current={isActive ? 'page' : undefined} data-recorrido={`nav-${item.id}`} className="kp-press" style={{
            background: 'transparent', border: 'none', cursor: 'pointer',
            padding: esCompu ? '4px 14px' : '4px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
            color: isActive ? KP.blue : KP.ink3, fontFamily: FONT,
            transition: 'color 0.15s', minWidth: 60, flex: esCompu ? undefined : 1, touchAction: 'manipulation',
          }}>
            <span style={{ position: 'relative', display: 'grid', placeItems: 'center', height: 28 }}>
              <Icon size={24} strokeWidth={isActive ? 2.3 : 1.8} />
              {item.id === 'messages' && <NumeroRojo n={sinLeer} tam={17} style={{ /* estilo-ok: aro blanco del globito de avisos */ position: 'absolute', top: -5, right: -11, border: '2px solid #fff', minWidth: 21, height: 21 }} />}
            </span>
            <span style={{ fontSize: 11.5, fontWeight: isActive ? 700 : 600 }}>{item.label}</span>
          </button>
        );
      })}
    </Fijo>
  );
};

/** La barra lateral azul del atleta en la computadora: los mismos botones que la barra de abajo del teléfono. */
const BarraLateralDelAtleta = ({ active, onChange, conExplorar = true, onRegistrar = null }) => {
  const { salud } = usePalabras();
  // Mi perfil se abre dentro del marco y deja ver esta barra (ver ProfileScreen).
  useEffect(() => {
    const raiz = document.documentElement.style;
    raiz.setProperty('--ancho-barra-lateral', '236px');
    return () => raiz.removeProperty('--ancho-barra-lateral');
  }, []);
  const { sinLeer } = useMensajes();
  const { profile } = useAuth();
  const secciones = [
    { id: 'home', texto: 'Home', Icono: HomeIcon },
    { id: 'plan', texto: salud ? 'Sesión' : 'Entrenar', Icono: Dumbbell },
    ...(onRegistrar ? [{ id: 'punto', texto: 'Registrar', Icono: CircleDot, recorrido: 'registrar' }] : []),
    { id: 'messages', texto: 'Mensajes', Icono: MessageCircle, aviso: sinLeer },
    ...(conExplorar ? [{ id: 'explore', texto: 'Explorar', Icono: Compass }] : []),
  ];
  return (
    <div style={{ position: 'sticky', top: 0, height: 'calc(100svh - var(--aviso-vista, 0px))', flexShrink: 0, display: 'flex' }}>
      <BarraLateral
        subtitulo="Training Lab" marca={profile?.full_name || profile?.username || 'Tu cuenta'}
        secciones={secciones} activa={active} onCambio={(id) => (id === 'punto' ? onRegistrar?.() : onChange(id))} ancho={236}
      />
    </div>
  );
};

// Cargando el plan: skeleton dentro del mismo shell
const PlanLoadingState = () => {
  // Al abrir la app, la pantalla azul espera al plan para salir hacia la tarjeta de hoy; si tarda, deja ver esto.
  useEsperaDeArranque('Cargando…', { tope: 6000 });
  return (
  <div style={{ padding: '28px 20px 120px', maxWidth: 560, margin: '0 auto' }}>
    {[0, 1, 2].map((i) => (
      <div key={i} style={{
        background: T.bg2, border: 'none', borderRadius: 18,
        padding: 18, marginBottom: 14,
      }}>
        <div className="kp-skeleton" style={{ width: '45%', height: 16, marginBottom: 12, borderRadius: 6 }} />
        <div className="kp-skeleton" style={{ width: '80%', height: 12, marginBottom: 8, borderRadius: 6 }} />
        <div className="kp-skeleton" style={{ width: '60%', height: 12, borderRadius: 6 }} />
      </div>
    ))}
  </div>
  );
};

// Sin plan asignado: misma interfaz, mensaje claro; wellness y 1RM siguen disponibles.
// Si ya tiene entrenador, se le dice por su nombre (Andrés, 8 oct 2026, maqueta del inicio); si no, dónde ponerle el código.
/* LO QUE VE QUIEN NO TIENE UN PLAN. Desde el 2 nov 2026 es EL MISMO ESQUELETO que el Home con plan (`HomeView`): las mismas piezas, en el mismo orden; solo cambia lo que dice
   cada una (maqueta https://claude.ai/artifact/6uAsYxiGLPzfVdWNw5SSxC). Así, cuando recibe un plan, su Home no cambia de forma. De arriba a abajo:
     1. el saludo;  2. la tira de la semana (cada día con entreno libre lleva su palomita; hoy va marcado; los días no se tocan: no hay nada que abrir);
     3. la tarjeta azul «Tu plan» (`TarjetaTuPlan`): sin entrenador «Todavía no tienes plan» + «Buscar un plan» + «¿Ya tienes coach? Pon su código ›»; con entrenador y sin plan
        todavía, «Carlos te está armando tu plan». No tiene botón para entrenar: entrenar es el punto ● de la barra y el cuadrito «Libre»;
     4. los atajos de siempre: la franja de Salud y los cuadritos Libre · 1RM · Demos (solo si hay) · Stickers;
     5. «Tus entrenos», solo cuando ya hay alguno;  6. lo que ya existía y queda abajo: las bibliotecas de clases compradas y los avisos de compra.
   Se quitaron «Empieza aquí», la tarjeta azul «Entrena hoy, aunque no tengas plan», la tarjeta de Explorar (ahora es «Buscar un plan») y los cuadros de Salud, Demo workout y 1RM.
   Quien compró una biblioteca de clases no espera un plan: a ellos «Tu plan» no se les enseña. El recorrido del Inicio lo pone `TrainingApp`, con plan o sin él.
   Lo que ve un coach al mirar la app de su atleta (`soloLectura`) no cambia: `NoPlanSoloLectura`. */
const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const HomeSinPlan = ({ onAbrirHoja, alIrAExplorar, recargaEntrenos = 0, wellness = {}, reloj = null, oneRMs = {}, fechasRM = {} }) => {
  const { coach, salud } = usePalabras();
  const { bibliotecas, programas, comprasPorAtender, comprasFallo, reintentaCompras } = usePlan();
  const { perfil, userId } = usePerfilDeLaVista();
  const unidadPeso = perfil?.unidad_peso || 'kg';
  const sinEntrenador = !coach && programas.length === 0; // sin entrenador y sin ningún plan: a ellos se les empuja hacia Explorar
  const { conModos } = useModo(); // un profesional en modo atleta (27 dic 2026): el plan se lo elige él
  const conCoach = !conModos && (!!coach || !!perfil?.coach_id);
  const [eligiendo, setEligiendo] = useState(false);
  useDiaDeHoy(); // con la app abierta pasa la medianoche: la tira se vuelve a contar
  const diaDeHoy = hoyLocal();
  // La tira de la semana: cada día con un entreno libre lleva su palomita. Hoy va marcado; los días no se tocan.
  const { filas, recarga } = useEntrenosRecientes(userId, 40);
  useEffect(() => { if (recargaEntrenos) recarga(); }, [recargaEntrenos, recarga]); // al cerrar el punto ●, vuelve a leer lo que registró
  const semana = useMemo(() => semanaDeEntrenosLibres(filas ?? [], diaDeHoy), [filas, diaDeHoy]);
  const dias = useMemo(() => DIAS_CORTOS.map((key, i) => ({ key, isToday: semana.dias[i].esHoy, hasSession: false, sesiones: 0, hecho: semana.dias[i].entreno, inerte: true })), [semana]);
  const mejorRM = useMemo(() => maximoParaHome(oneRMs, fechasRM, LEVANTAMIENTOS), [oneRMs, fechasRM]);

  return (
    <div style={{ background: UI.fondo, minHeight: '100svh' }}>
      <Saludo nombre={perfil?.full_name || perfil?.username} />
      <div style={{ padding: '16px 18px 120px', maxWidth: 560, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <TiraDeSemana dias={dias} elegido={dias.findIndex((d) => d.isToday)} />
        {bibliotecas.length === 0 && (
          <div data-recorrido="plan">
            <TarjetaTuPlan conCoach={conCoach} coach={coach} alBuscar={alIrAExplorar} alPonerCodigo={() => abrePerfil('equipo')} alElegir={conModos ? () => setEligiendo(true) : null} />
          </div>
        )}
        {/* Los atajos, los mismos del Home con plan: Salud en una franja y los demás en cuadritos con la palabra adentro. */}
        <div data-recorrido="atajos" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <FranjaDeSalud dolor={wellness[today()]?.soreness ?? null} reloj={reloj} salud={salud} onAbrir={() => onAbrirHoja('wellness')} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
            <EntrenoLibre
              userId={userId} unidadPeso={unidadPeso} variante="atajos" sinPlan conEmpujon={sinEntrenador} alIrAExplorar={alIrAExplorar}
              medio={(
                <Sin1RM>
                  <Cuadrito
                    tono="violeta" Icono={Calculator} texto="1RM" onClick={() => onAbrirHoja('oneRM')}
                    etiquetaAccesible={mejorRM ? `1RM: ${mejorRM.nombre} ${desdeKilos(mejorRM.kg, unidadPeso)} ${etiquetaUnidad(unidadPeso)}` : '1RM: anotar'}
                  />
                </Sin1RM>
              )}
            />
          </div>
        </div>
        {/* «Tus entrenos», solo cuando ya hay alguno (sin ninguno, la tarjeta «Aquí van a vivir tus entrenos» es del Home con plan). La `key` lo vuelve a leer al cerrar el punto ●. */}
        {filas?.length > 0 && <EntrenoLibre key={recargaEntrenos} userId={userId} unidadPeso={unidadPeso} variante="historial" conEmpujon={sinEntrenador} alIrAExplorar={alIrAExplorar} />}
        {/* Quien compró una biblioteca de clases no espera un plan: lo que tiene son sus clases. */}
        {bibliotecas.map((b) => <TarjetaDeBiblioteca key={b.id} biblioteca={b} onAbrir={() => onAbrirHoja(`biblioteca:${b.id}`)} />)}
        <AvisosDeCompra porAtender={comprasPorAtender} fallo={comprasFallo} reintenta={reintentaCompras} />
      </div>
      {eligiendo && <Suspense fallback={null}><HojaElegirPlan alCerrar={() => setEligiendo(false)} alExplorar={alIrAExplorar} /></Suspense>}
    </div>
  );
};

/* Lo que ve un coach al mirar la app de su atleta sin plan (`soloLectura`): como era antes del 2 nov 2026. */
const NoPlanSoloLectura = ({ onAbrirHoja }) => {
  const { coach } = usePalabras();
  const { bibliotecas, comprasPorAtender, comprasFallo, reintentaCompras } = usePlan();
  const { perfil } = usePerfilDeLaVista();
  return (
    <div style={{ background: UI.fondo, minHeight: '100svh' }}>
      <Saludo nombre={perfil?.full_name || perfil?.username} />
      <div style={{ padding: '16px 18px 120px', maxWidth: 560, margin: '0 auto' }}>
        {(comprasPorAtender.length > 0 || comprasFallo) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, paddingBottom: comprasFallo ? 18 : 0 }}><AvisosDeCompra porAtender={comprasPorAtender} fallo={comprasFallo} reintenta={reintentaCompras} /></div>
        )}
        {bibliotecas.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
            {bibliotecas.map((b) => <TarjetaDeBiblioteca key={b.id} biblioteca={b} onAbrir={() => onAbrirHoja(`biblioteca:${b.id}`)} />)}
          </div>
        )}
        {coach && bibliotecas.length === 0 && <div style={{ marginBottom: 12 }}><TeEstaArmando coach={coach} /></div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => onAbrirHoja('wellness')} className="kp-press"
            style={{
              padding: '12px 18px', borderRadius: 13, border: 'none', cursor: 'pointer',
              background: UI.relleno, fontFamily: FONT, fontSize: 14, fontWeight: 700, color: T.text,
              display: 'inline-flex', alignItems: 'center', gap: 8,
            }}>
            <Heart size={16} color={T.accent} /> Registrar salud
          </button>
          <Sin1RM>
            <button type="button" onClick={() => onAbrirHoja('oneRM')} className="kp-press"
              style={{
                padding: '12px 18px', borderRadius: 13, border: 'none', cursor: 'pointer',
                background: UI.relleno, fontFamily: FONT, fontSize: 14, fontWeight: 700, color: T.text,
                display: 'inline-flex', alignItems: 'center', gap: 8,
              }}>
              <Calculator size={16} color={T.accent} /> Calcular 1RM
            </button>
          </Sin1RM>
        </div>
      </div>
    </div>
  );
};

const NoPlanState = (props) => {
  const { soloLectura, userId } = usePerfilDeLaVista();
  return !soloLectura && userId ? <HomeSinPlan {...props} /> : <NoPlanSoloLectura {...props} />;
};

/* La pestaña «Entrenar» de quien no tiene plan: las opciones directo, sin pasar por la hoja (12 oct 2026). */
const EntrenarSinPlan = ({ alIrAHome, alIrAExplorar }) => {
  const { coach } = usePalabras();
  const { perfil, soloLectura, userId } = usePerfilDeLaVista();
  return (
    <div style={{ padding: '84px 20px 120px', maxWidth: 560, margin: '0 auto' }}>
      <div style={{ fontSize: 24, fontWeight: 800, color: T.text, letterSpacing: -0.4, marginBottom: 16 }}>Entrenar</div>
      {!soloLectura && userId && <EntrenoLibre userId={userId} unidadPeso={perfil?.unidad_peso || 'kg'} alIrAHome={alIrAHome} conEmpujon={!coach} alIrAExplorar={alIrAExplorar} volverA="Atrás" />}
    </div>
  );
};

/** Lo que tapan el saludo con la foto y la barra de abajo, para acomodar entre ellos lo que señala el recorrido. */
const FRANJA_DEL_HOME = { arriba: 84, abajo: 76 };

/** `destino` (un profesional que entra a modo atleta desde su panel o desde una notificación): `{ tab, vez }`, la pestaña a la que llega. */
export default function TrainingApp({ destino = null } = {}) {
  const {
    phases: PLAN, hasPlan, planLoading, planDeLaBase, kind, estructura, programas, bibliotecas, demoActiva, cierraDemo, programaActivo, elegirPrograma, claveDe,
  } = usePlan();
  const { soloLectura } = usePerfilDeLaVista();
  const { store, setStore } = useAppState();
  /* EQUIPO = hay más de un programa con sesiones (el del coach y, además, lo que
     otra persona le pegó o armó aparte). Quien ya dio de alta no cuenta. Sin
     equipo, todo es la app de siempre. El filtro «Ver» y las etiquetas de «quién
     lo puso» salen solo si son al menos dos PERSONAS: si es la misma, no dicen nada. */
  const autores = useMemo(() => autoresDe(programas), [programas]);
  /* Programas con sesiones (uno aparte vacío no cuenta). Con dos o más hay equipo; con uno solo
     también si NO es el del coach (el coach no puso nada todavía, pero otra persona sí): si no, esa
     sesión no se vería en ninguna parte. */
  const hayEquipo = useMemo(() => {
    const con = programas.filter((p) => p.conSesiones && !p.altaEn);
    return con.length > 1 || (con.length === 1 && !con[0].esPrincipal && programas.some((p) => p.esPrincipal));
  }, [programas]);
  // El que abren Home y Entrenar, con lo de los demás adentro: el del coach o, sin coach, el primero con sesiones. `enBase`: no se está viendo uno aparte.
  const base = useMemo(() => programaBase(programas), [programas]);
  const enBase = programaActivo?.id === base?.id;
  /* De quién son los días de Home y Entrenar: con equipo, los de todos; sin él, los del único programa (aunque quien lo armó ya haya dado de alta al atleta: se sigue viendo). */
  const solo = useMemo(() => (programaActivo ? { ...programaActivo, altaEn: null } : null), [programaActivo]);
  const enPantalla = useMemo(() => (hayEquipo ? programas : solo ? [solo] : []), [hayEquipo, programas, solo]);
  // El filtro «Ver: Todo · Andrés · Ana». Solo esconde; vale mientras esa persona tenga algo.
  const [filtro, setFiltro] = useState(null);
  const filtroVigente = filtro && autores.some((a) => a.id === filtro) ? filtro : null;
  const esCompu = useIsDesktop();
  const { user } = useAuth();
  // De quién es esta app: de quien entró, o del atleta que su coach está viendo.
  // Cada uno tiene su propio lugar guardado (ver `lugar.js`).
  const { userId: quien, soloLectura: miraAjeno } = usePerfilDeLaVista();
  /* LAS SESIONES ABANDONADAS SE CIERRAN SOLAS (17 dic 2026, `cierreSolo` en `lib/entreno.js`): al abrir la app, una vez con lo guardado ya confirmado, cada sesión
     con 12 h sin actividad. Con avance queda hecha en la hora de su última actividad, con `cerradaSola` y la línea que haya en este teléfono; sin avance, solo
     se le quita `inicio`. Sin celebración ni página. Solo la app del propio atleta escribe (nunca la que mira su coach). */
  const { confirmado: estadoConfirmado } = useAppState();
  const yaCerroSolas = useRef(false);
  useEffect(() => {
    if (yaCerroSolas.current || !estadoConfirmado || miraAjeno || soloLectura || planLoading) return;
    yaCerroSolas.current = true;
    const t = Date.now();
    programas.forEach((programa) => {
      Object.entries(registrosDe(programa, store) ?? {}).forEach(([id, registro]) => {
        if (!cierreSolo(registro, t)) return;
        const conCardio = (() => { try { const lugar = diaDeLaSesion(programa, id); return lugar ? sesionConCardio(pasosDeLaSesion(lugar.dia)) : false; } catch { return false; } })();
        const ruta = rutaDelTelefono(id, { conCardio });
        escribeRegistro(setStore, programa, id, (prev) => cierreSolo(prev, t, { ruta })?.registro ?? prev);
        borraRecorrido(id);
      });
    });
  }, [estadoConfirmado, miraAjeno, soloLectura, planLoading, programas, store, setStore]);
  const { salud } = usePalabras();
  const [tab, setTab] = useLugar(`app.${quien}.tab`, 'home', (t) => PESTANAS.includes(t));
  const { profile: miPerfil } = useAuth();
  /* La barra es la MISMA para todos (Andrés, 30 oct 2026): Home · Entrenar · ● · Mensajes · Explorar, tenga o no plan o coach;
     lo que cambia es lo que hay adentro (sin plan, «Entrenar» ofrece empezar; sin coach, «Mensajes» explica para qué es).
     Así el punto ● siempre cae en medio. Solo «Explorar» no se enseña al coach que mira la app de un atleta. */
  const conExplorar = !miraAjeno;
  // El punto ● (registrar algo por su cuenta) es de quien entró: no del coach que mira la app de un atleta.
  const puedeRegistrar = !miraAjeno && !!user?.id;
  const [registrando, setRegistrando] = useState(false);
  const [vecesRegistrado, setVecesRegistrado] = useState(0); // al cerrar el punto, Home sin plan vuelve a leer sus entrenos
  useEffect(() => {
    if (tab === 'explore' && !conExplorar) setTab('home');
  }, [tab, conExplorar, setTab]);
  // La hoja que está abierta encima de Home: 'wellness' | 'oneRM' | null.
  const [hoja, setHoja] = useState(null);
  const [view, setView] = useState({ level: 'week' });
  // Los registros de un programa de EQUIPO van en claves aparte (`wr:sessions@<profesional>`);
  // los del coach principal siguen donde estaban. El bienestar y el 1RM son del atleta.
  const [sessionsData, setSessionsData] = useStorage(claveDe('wr:sessions'), {});
  const { oneRMs, fechas: fechasRM, ponRM } = useUnRM();
  const [wellness, setWellness] = useStorage('wr:wellness', {});
  // Lo que dejó el reloj (reposo, HRV, sueño): se lee una vez y lo usan la tarjeta de Home y la hoja de Salud.
  const reloj = useRecuperacionReciente();
  const [programaAbierto, setProgramaAbierto] = useState(false);
  const cierraPrograma = useCallback(() => setProgramaAbierto(false), []);
  // Hoy (con la app abierta pasa la medianoche: lo que se cuenta con la fecha de hoy se vuelve a contar).
  const hoy = useDiaDeHoy();
  /* El marcador del plan: dónde va, al día con el calendario, y guardado cuando la app lo mueve sola (ver `useMarcadorAlDia`). Un plan comprado empieza
     donde lo dejó la compra (`cursorBase`). */
  const { cursor } = useMarcadorAlDia({
    PLAN, planLoading, kind, estructura, clave: claveDe('wr:cursor'), base: programaActivo?.cursorBase ?? null, hoy, soloLectura,
  });
  // Los otros (el del fisio, uno comprado) empiezan a contar sus semanas en cuanto el atleta los ve, los abra aparte o no.
  useArranqueDeProgramas({ programas, listo: !planLoading && planDeLaBase && !soloLectura });

  const cursorSession = useMemo(() => resolveCursor(PLAN, cursor), [PLAN, cursor]);
  /* SI EL PLAN CAMBIA CON «ENTRENAR» ABIERTO (13 dic 2026; p. ej. en Mi perfil guardó un plan o lo volvió a empezar): la semana que se miraba ya no es la suya.
     · El programa base es otro → la vista queda en blanco y cae en la semana de ese programa (ver el efecto de abajo).
     · Es el mismo, pero va en otra semana → si se miraba la de antes, se va con él. Quien miraba otra semana se queda donde estaba. */
  const marca = { base: base?.id ?? null, programa: programaActivo?.id ?? null, donde: cursorSession && kind !== 'weekly' ? `${cursorSession.phase.id}|${cursorSession.week.num}` : null };
  const [marcaVista, setMarcaVista] = useState(marca);
  if (marca.base !== marcaVista.base || marca.programa !== marcaVista.programa || marca.donde !== marcaVista.donde) {
    setMarcaVista(marca);
    if (marcaVista.base && marca.base !== marcaVista.base) setView({ level: 'week' });
    else if (marca.programa === marcaVista.programa && marca.donde && marcaVista.donde && view.week && `${view.phase?.id}|${view.week.num}` === marcaVista.donde) {
      setView({ level: 'week', phase: cursorSession.phase, week: cursorSession.week, salto: (view.salto ?? 0) + 1 });
    }
  }
  // En una rutina que se repite no hay puntero que avance: la sesión activa es la de hoy.
  /* TU DÍA, UNO SOLO PARA TODA LA APP.
     Antes había dos respuestas: la portada ("hoy te toca") miraba tu semana y
     el día del calendario; la pantalla del día miraba tu semana y un día
     guardado aparte que no se movía solo. Por eso "Cambiar día" parecía no
     hacer nada: se elegía el jueves y la portada seguía con el martes.

     Ahora las dos preguntan lo mismo: `sesionesDeHoy`, que usa el calendario
     y lo que el atleta haya cambiado de día. */
  const miDia = useMemo(() => (programaActivo ? sesionesDeHoy(programaActivo, store, hoy)[0] : null), [programaActivo, store, hoy]);
  const activeSessionId = miDia?.id;

  const [diaVisto, setDiaVisto] = useState(null);
  /* Cambiar de programa: se elige el activo y la vista se pone de una vez (con
     la semana y el día a abrir, o en blanco para que caiga en la semana donde
     va). Se hace aquí y no en un efecto: un efecto le pisaría el día elegido. */
  const cambiarPrograma = useCallback((planId, vista) => {
    elegirPrograma(planId);
    setView(vista ?? { level: 'week' });
    setDiaVisto(null);
  }, [elegirPrograma]);
  // La semana y el día que tenía abiertos antes de refrescar. Se lee una sola
  // vez, al arrancar; ver el efecto de abajo.
  const [lugarPlan] = useState(() => (esArranque() ? leeLugar(user?.id, `app.${quien}.plan`) : undefined));

  // El marcado es opcional y NO mueve el puntero: qué se muestra lo decide el
  // calendario. (Antes, reabrir una sesión completada y editar un peso saltaba
  // de día, porque esta misma función se usa para guardar pesos.)
  const updateSession = useCallback((id, updater) => {
    setSessionsData(prev => ({
      ...prev,
      [id]: typeof updater === 'function' ? updater(prev[id] || {}) : updater,
    }));
  }, [setSessionsData]);

  /* Mover y pausar el plan viven en «Ajustar», dentro de cada programa (`programa/AjustarPlan.jsx`, 14 dic 2026): cada uno con su propio puntero. Al moverse el que se mira,
     «Entrenar» se va con él (ver `marcaVista`, arriba). */
  const textoDeDonde = cursor && PLAN?.length ? textoDeSemana({ phases: PLAN, kind, estructura }, cursor.phaseId, cursor.weekNum) : '';
  // Los avisos que su coach (o su fisio) dejó al mover o pausar un programa: uno por programa, cada uno en el puntero del suyo.
  const avisosDeProgramas = useMemo(() => programas
    .filter((p) => !p.sigueA && !p.sobre)
    .map((p) => ({ programa: p, aviso: store?.[claveDeCursor(p)]?.aviso }))
    .filter((x) => x.aviso?.texto), [programas, store]);
  const aceptaAvisoDelCoach = useCallback((programa) => setStore((prev) => {
    const clave = claveDeCursor(programa);
    if (!prev?.[clave]) return prev;
    const { aviso, ...resto } = prev[clave];
    void aviso;
    return { ...prev, [clave]: resto };
  }), [setStore]);
  // Los otros programas (el del fisio, uno comprado) que están en pausa mientras el que mira el atleta no lo está: Home los avisa uno por uno, cada uno con su «Reanudar».
  const pausadosAparte = useMemo(() => programas
    .filter((p) => p.hasPlan && !p.altaEn && !p.sigueA && !p.sobre && p.id !== programaActivo?.id)
    .map((p) => ({ programa: p, cursor: cursorDePrograma(p, store) }))
    .filter((x) => x.cursor?.pausa)
    .map(({ programa, cursor: c }) => ({ programa, texto: textoDeSemana({ phases: programa.phases, kind: programa.kind, estructura: programa.estructura }, c.phaseId, c.weekNum) })),
  [programas, store, programaActivo?.id]);
  // Hasta dónde se puede deslizar la tira con equipo: las semanas que le quedan al programa que más lejos llega (el del coach, el del fisio o el comprado).
  const semanasDelEquipo = useMemo(() => programas
    .filter((p) => p.hasPlan && !p.altaEn && p.kind !== 'weekly')
    .reduce((mas, p) => {
      const c = cursorDePrograma(p, store, hoy);
      return c ? Math.max(mas, semanasPorDelante(p.phases, c)) : mas;
    }, 0), [programas, store, hoy]);
  // Las semanas de la tira de «Entrenar»: las mismas que en Home. Un programa aparte abierto solo cuenta las suyas.
  const enEquipo = hayEquipo && enBase;
  const semanas = useMemo(() => semanasDeEntrenar({ plan: PLAN, kind, cursor, equipo: enEquipo ? semanasDelEquipo : 0 }), [PLAN, kind, cursor, enEquipo, semanasDelEquipo]);
  const pagina = semanas.paginaDe(view);
  const reanudaPrograma = useCallback((programa) => setStore((prev) => {
    const clave = claveDeCursor(programa);
    const actual = cursorDePrograma(programa, prev);
    return actual ? { ...prev, [clave]: { ...reanudarPlan(actual), motivo: 'atleta' } } : prev;
  }), [setStore]);

  /* Tocar "Plan" te deja en TU semana, no en la lista de las 9 fases.
     Andrés: "cuando le pico a Plan todavía tengo que escoger la fase y luego
     la semana". Eran 3 toques para llegar a un sitio que la app ya sabe cuál
     es: el puntero dice exactamente en qué fase y semana vas.

     Explorar el programa sigue estando: la flecha de arriba sube a la fase, y
     de ahí a todas. Se invierte quién paga el precio — antes lo pagaba el que
     entrena todos los días, ahora el que quiere curiosear el plan entero. */
  /* La pestaña "Plan" SIEMPRE cae en una semana concreta.

     Desde el 18 sep las fases y las semanas dejaron de ser pantallas: son una
     hoja que se abre encima. Así que esta función ya no puede devolver "la
     lista de fases" — si lo hiciera, la pestaña se quedaría en blanco.

     El orden: la semana del puntero (donde vas), y si el puntero todavía no
     existe o apunta a un plan viejo, la primera semana del plan. */
  const vistaDelPlan = useCallback(() => {
    if (cursorSession && kind !== 'weekly') {
      return { level: 'week', phase: cursorSession.phase, week: cursorSession.week };
    }
    const fase = (PLAN ?? [])[0];
    const semana = fase?.weekData?.[0];
    if (semana) return { level: 'week', phase: fase, week: semana };
    return { level: 'week' };   // sin plan asignado no hay semana a la que ir
  }, [cursorSession, kind, PLAN]);

  /* Al día de UNA sesión en Entrenar: «Ver en mi plan» de la página de un workout (fase 6), «Abrir entreno» de la hoja «Cambiar de día» y tocar un día en la hoja del programa.
     `dia`: en qué fecha está (`AAAA-MM-DD`). `sesion`: `{ phase, week, idx }`. Lo del programa base y lo pegado se abre en su semana, con lo de todos; lo de otro programa, también
     si es de esta semana en adelante; una semana suya que ya pasó no sale en la de todos, así que se abre ese programa aparte. */
  const irALaSesion = (programa, dia, sesion) => {
    cierraPrograma();
    if (!dia) { // lo que sigue de un plan en pausa no tiene fecha: se abre esa semana suya
      setFiltro(null); setTab('plan');
      cambiarPrograma(programa.id === base?.id ? null : (programa.sigueA?.id ?? programa.id), { level: 'week', phase: sesion.phase, week: sesion.week, dia: normalizaDia(sesion.day?.day) });
      return;
    }
    const clave = weekdayToday(aFecha(dia));
    const n = paginaDeFecha(aFecha(dia), hoy);
    const deLaBase = !programa || programa.id === base?.id || programa.sigueA?.id === base?.id;
    setFiltro(null); // un día del coach no se vería si el filtro dejara solo a otra persona
    setTab('plan');
    if (!deLaBase && (n < 0 || programa.altaEn)) { cambiarPrograma(programa.id, { level: 'week', phase: sesion.phase, week: sesion.week, dia: clave }); return; }
    const suya = enBase ? semanas : semanasDeEntrenar({ plan: base?.phases, kind: base?.kind, cursor: base ? cursorDePrograma(base, store, hoy) : null, equipo: hayEquipo ? semanasDelEquipo : 0 });
    if (!enBase) elegirPrograma(null);
    const s = suya.semanaDe(n);
    setView((v) => ({ level: 'week', ...(s ?? { phase: sesion.phase, week: sesion.week }), dia: clave, foco: programa && sesion.id ? `${programa.id}-${sesion.id}` : undefined, salto: (v.salto ?? 0) + 1 }));
  };
  // En qué día está de verdad una sesión del plan: el suyo, o al que el atleta la pasó. `null` si no se puede saber (el plan ya no la trae).
  const diaDe = (programa, id) => cambiosDePrograma(programa, store).get(id)?.a ?? sesionEnElPlan(lineaDelPlan(planConSuPuntero(programa, store)), id)?.dia ?? null;
  /* La cápsula del entreno en curso (16 dic 2026): tocarla abre la guía de esa sesión en su día, como «Seguir» en Home. */
  const abreLaGuia = (programa, id) => {
    preparaAudio();
    pideAbrirEntreno(id);
    const lugar = diaDeLaSesion(programa, id);
    const dia = diaDe(programa, id);
    if (lugar && dia) irALaSesion(programa, dia, { phase: lugar.fase, week: lugar.semana, idx: lugar.dayIdx, id });
    else if (lugar) verEnElPlan(programa, lugar);
  };
  useEffect(() => { ponPantalla(tab); }, [tab]);
  const conCapsula = !esCompu && !soloLectura && !!elEntrenoEnCurso(programas, store);
  const verEnElPlan = (programa, lugar) => {
    const p = programa ?? base;
    const id = sessionIdFor(p?.kind, lugar.fase.id, lugar.semana.num, lugar.dayIdx, hoy);
    const dia = p ? diaDe(p, id) : null;
    const sesion = { phase: lugar.fase, week: lugar.semana, idx: lugar.dayIdx, id };
    if (dia) { irALaSesion(p, dia, sesion); return; }
    setFiltro(null);
    setTab('plan');
    cambiarPrograma(p && p.id !== base?.id ? p.id : null, { level: 'week', phase: lugar.fase, week: lugar.semana, dayIdx: lugar.dayIdx });
  };
  // La semana del plan (la del coach) que cae en una fecha futura: para abrir ahí una sesión que se vio en la tira de Home.
  const vistaEnPagina = (n) => {
    const s = semanas.semanaDe(n);
    return s ? { level: 'week', ...s } : vistaDelPlan();
  };
  const vistaEnFecha = (fecha) => vistaEnPagina(paginaDeFecha(fecha, hoy));
  // La tira de «Entrenar» llegó a otra semana (`dia`: el que se tocó, si se tocó uno de la semana de al lado a medio deslizar).
  // El botón «Hoy»: esta semana, en el día de hoy aunque no tenga sesión (`aHoy`).
  const volverAHoy = () => setView((v) => ({ ...vistaDelPlan(), aHoy: true, salto: (v.salto ?? 0) + 1 }));
  // Qué semana del plan es la que se mira, si no es esta, contada de corrido. Si el plan del coach ya acabó y sigue el de otra persona (`mas`), no tiene número.
  const numeroDeSemana = pagina !== 0 && kind !== 'weekly' && view.week && !view.mas ? semanaGlobal(PLAN, view.phase?.id, view.week.num) : null;
  const irASemana = (n, dia = null) => setView((v) => ({ ...vistaEnPagina(n), ...dia, salto: v.salto }));
  /* Cambiar de pestaña desde el tablero. La pestaña "Plan" además coloca la
     vista: sin esto, "Ver mi plan" te dejaba donde estuviera `view`, que recién
     abierta la app es la lista de fases. El atleta pedía su plan y le salía un
     índice. */
  const vasA = (t) => {
    setTab(t);
    // «Hoy» y «Plan» son del programa del coach, con lo de todos adentro. Si se andaba
    // viendo un programa aparte, se vuelve; la vista queda en blanco para que caiga
    // en la semana del coach (ver el efecto de abajo).
    if (t === 'home') elegirPrograma(null);
    if (t === 'plan') {
      if (enBase) setView(vistaDelPlan());
      else { elegirPrograma(null); setView({ level: 'week' }); }
    }
  };
  // Entró a modo atleta con un lugar al que ir (Inicio, al tocar la notificación de un plan o «Ir a modo atleta»).
  const llegoA = useRef(null);
  useEffect(() => {
    if (!destino?.tab || llegoA.current === destino.vez) return;
    llegoA.current = destino.vez;
    vasA(destino.tab);
  });

  // Lo que toca HOY, de todos juntos (el programa del coach, lo que otros le pegaron
  // y los programas aparte), ya con el filtro puesto.
  const entradasDe = useCallback((fecha) => entradasDeHoy(enPantalla, store, fecha).filter((e) => !filtroVigente || autorDe(e.programa) === filtroVigente), [enPantalla, store, filtroVigente]);
  const entradasHoy = useMemo(() => entradasDe(hoy), [entradasDe, hoy]);
  // «Tu semana» de la portada, con lo de todos, y la misma tarjeta para otra semana (al deslizar la tira de Home): cada programa se ubica por su puntero contado hasta esa fecha.
  const resumenDe = useCallback((fecha) => resumenDeLaSemana(semanaUnificada(enPantalla, store, { hoy: fecha }), filtroVigente), [enPantalla, store, filtroVigente]);
  const resumen = useMemo(() => resumenDe(hoy), [resumenDe, hoy]);
  const altasDeEquipo = useMemo(() => programas.filter((p) => altaReciente(p.altaEn)), [programas]);

  /* La semana que se mira en «Plan» con equipo, en el idioma de `semanaUnificada`:
     la fase y la semana del coach, y el día de la semana (por nombre, no por
     posición: lo pegado no tiene la posición de los días del coach). */
  const vistaUnificada = useMemo(() => (view.week ? {
    faseId: view.phase?.id,
    semana: view.week.num,
    aHoy: !!view.aHoy,
    dia: normalizaDia(view.dia ?? (view.dayIdx != null ? view.week.days?.[view.dayIdx]?.day : undefined)),
  } : null), [view]);
  const alVerClave = useCallback((clave) => {
    const idx = (view.week?.days ?? []).findIndex((d) => normalizaDia(d.day) === clave);
    setDiaVisto(idx >= 0 ? idx : null);
  }, [view.week]);

  /* AL REFRESCAR, VUELVE A DONDE ESTABAS (ver `lugar.js`). La pestaña ya vuelve
     sola; la de "Plan" además necesita una semana, y `view` arranca sin ella:
     sin esto, la pantalla se quedaría cargando para siempre. Si se guardó una
     semana y sigue en el plan, se abre esa, en el día que se estaba viendo; si
     no, la de siempre: la semana donde va el atleta. */
  useEffect(() => {
    if (tab !== 'plan' || view.week || !hasPlan) return;
    const fase = PLAN.find((f) => f.id === lugarPlan?.faseId);
    const semana = fase?.weekData?.find((w) => w.num === lugarPlan?.semana);
    setView(fase && semana
      ? { level: 'week', phase: fase, week: semana, dayIdx: Number.isInteger(lugarPlan.dia) ? lugarPlan.dia : undefined }
      : vistaDelPlan());
  }, [tab, view.week, hasPlan, PLAN, lugarPlan, vistaDelPlan]);

  // Y se anota la semana y el día que se están viendo.
  useEffect(() => {
    if (tab !== 'plan' || !view.week) return;
    guardaLugar(user?.id, claveDe(`app.${quien}.plan`), {
      faseId: view.phase?.id, semana: view.week.num, dia: diaVisto,
    });
  }, [tab, view.phase, view.week, diaVisto, user?.id, quien, claveDe]);

  // La altura de la pantalla, para volver a donde estaba. En "Plan" cada día
  // tiene la suya; se espera a saber cuál es antes de intentar bajar.
  useScrollLugar(
    tab === 'plan' ? `app.${quien}.plan.${view.phase?.id}.${view.week?.num}.${diaVisto}` : `app.${quien}.${tab}`,
    !planLoading && (tab !== 'plan' || (!!view.week && diaVisto != null)),
  );

  /* LOS RECORRIDOS DEL ATLETA (27 dic 2026, docs/recorridos.md). El Inicio lleva dos: «Inicio», con plan o sin él, y «Tu primer plan», que espera a la siguiente vez que se abra.
     Los demás viven en su pantalla; aquí solo se llega a ella cuando se piden en Mi perfil → Recorridos. */
  const sinPlanEnHome = !hasPlan && !hayEquipo;
  const inicioListo = tab === 'home' && !planLoading && planDeLaBase && !soloLectura && !!user?.id && !demoActiva;
  const recorrido = useRecorridoDePantalla(sinPlanEnHome ? ['inicio-atleta'] : ['inicio-atleta', 'primer-plan'], {
    activo: inicioListo, contexto: { conPlan: !sinPlanEnHome }, franja: FRANJA_DEL_HOME,
  });
  const porEmpezar = entradasHoy.find((e) => !e.hecha) ?? null;
  const abreEntrada = (e, fecha) => {
    preparaAudio();
    pideAbrirEntreno(e.id); // «Empezar» de esa sesión abre su entreno (si la llave coincide; si no, solo queda el día abierto)
    setTab('plan');
    // El día en que está, no el que le tocaba según el plan: pudo cambiarla de día.
    setView((v) => ({ ...(fecha ? vistaEnFecha(fecha) : vistaDelPlan()), dia: weekdayToday(fecha ?? hoy), foco: `${e.programa.id}-${e.id}`, salto: (v.salto ?? 0) + 1 }));
  };
  const nadaHoy = !porEmpezar;
  useEffect(() => { ponFaltas({ 'primer-plan': nadaHoy, 'primer-entreno': nadaHoy }); }, [nadaHoy]);
  const entrenando = !!elEntrenoEnCurso(programas, store);
  useEffect(() => { if (!soloLectura) ponCorriendo('plan', entrenando); }, [entrenando, soloLectura]);
  const pedido = usePedido();
  const pedidoVisto = useRef(null);
  useEffect(() => {
    if (!pedido || pedidoVisto.current === pedido.vez) return;
    pedidoVisto.current = pedido.vez;
    if (pedido.id === 'inicio-atleta' || pedido.id === 'primer-plan') { setHoja(null); vasA('home'); }
    else if (pedido.id === 'rm') { vasA('home'); setHoja('oneRM'); }
    else if (pedido.id === 'primera-carrera' && puedeRegistrar) setRegistrando(true);
    else if (pedido.id === 'primer-entreno' && porEmpezar) abreEntrada(porEmpezar);
  });

  let content;
  if (planLoading && (tab === 'home' || tab === 'plan')) {
    content = <PlanLoadingState />;
  } else if (!hasPlan && !hayEquipo && tab === 'plan') {
    content = <EntrenarSinPlan alIrAHome={() => vasA('home')} alIrAExplorar={() => vasA('explore')} />;
  } else if (!hasPlan && !hayEquipo && tab === 'home') {
    content = <NoPlanState onAbrirHoja={setHoja} alIrAExplorar={() => vasA('explore')} recargaEntrenos={vecesRegistrado} wellness={wellness} reloj={reloj} oneRMs={oneRMs} fechasRM={fechasRM} />;
  } else if (tab === 'home') {
    content = <HomeView sessionsData={sessionsData} wellness={wellness} reloj={reloj}
      oneRMs={oneRMs} fechasRM={fechasRM}
      onGoTab={vasA}
      onAbrirHoja={setHoja}
      onVerPrograma={() => setProgramaAbierto(true)}
      cursor={cursor}
      onReanudar={() => reanudaPrograma(programaActivo)}
      pausadosAparte={pausadosAparte} onReanudarPrograma={reanudaPrograma} semanasDelEquipo={semanasDelEquipo}
      avisosDelCoach={avisosDeProgramas}
      onAceptarAviso={aceptaAvisoDelCoach}
      textoDeDonde={textoDeDonde}
      hayEquipo={hayEquipo}
      conAutor={autores.length > 1}
      entradas={entradasHoy}
      entradasDe={entradasDe}
      autores={autores}
      filtro={filtroVigente}
      onFiltro={setFiltro}
      resumen={resumen}
      resumenDe={resumenDe}
      altasDeEquipo={altasDeEquipo}
      // Tocar una sesión de hoy abre «Plan» en ese día, con lo de todos. De otra semana (la tira se desliza): en ESA semana.
      onVerEntrada={(e, fecha) => {
        setTab('plan');
        setView((v) => ({ ...(fecha ? vistaEnFecha(fecha) : vistaDelPlan()), dia: weekdayToday(fecha ?? hoy), foco: `${e.programa.id}-${e.id}`, salto: (v.salto ?? 0) + 1 }));
      }}
      onAbrirEntrada={abreEntrada} />;
  } else if (tab === 'plan') {
    // «Tus entrenos» ya NO va aquí (3 dic 2026): vive en Home, con «Ver todos» y los stickers. En Entrenar salía repetido (se agregó el 29 oct, fase 7).
    /* Una sola pantalla: el DÍA. Las fases y las semanas ya no son pantallas
       por las que se navega, son una hoja que se abre encima (maqueta A, la
       que eligió Andrés el 18 sep 2026).

       CON EQUIPO, ese día trae las sesiones de todos (`PlanUnificado`). Sin
       equipo, o al abrir un programa aparte desde la hoja, es la pantalla de
       siempre, de un solo programa. */
    if (!view.week) {
      content = <PlanLoadingState />;
    } else if (enEquipo) {
      content = (
        <PlanUnificado
          llave={`${view.phase?.id}-${view.week.num}-${view.mas ?? 0}-${view.dia ?? view.dayIdx ?? ''}-${view.salto ?? 0}`}
          hoy={hoy} semanas={semanas} pagina={pagina} alCambiarSemana={irASemana}
          numeroDeSemana={numeroDeSemana} onVolverAHoy={volverAHoy}
          programas={programas} store={store} setStore={setStore} oneRMs={oneRMs}
          vista={vistaUnificada} foco={view.foco}
          filtro={filtroVigente} onFiltro={setFiltro} autores={autores}
          onVerPrograma={() => setProgramaAbierto(true)}
          onClaveVista={alVerClave}
        />
      );
    } else {
      const dia = (
        <WeekDetail
          key={programaActivo?.id} programa={solo} store={store} dia={view.dia} salto={view.salto} hoy={hoy} semanas={semanas} pagina={pagina} alCambiarSemana={irASemana}
          phase={view.phase} week={view.week} dayIdx={view.dayIdx}
          onVerPrograma={() => setProgramaAbierto(true)}
          sessionsData={sessionsData} updateSession={updateSession} oneRMs={oneRMs}
          activeSessionId={activeSessionId}
          onDiaVisto={setDiaVisto}
          aHoy={!!view.aHoy} numeroDeSemana={numeroDeSemana} onVolverAHoy={volverAHoy} />
      );
      // Un programa aparte (el de otro profesional, otro comprado) se abre solo: arriba, de quién es y cómo volver.
      // (Quien solo tiene uno ya está en el suyo: no tiene a dónde «volver».)
      content = !enBase ? (
        <>
          <div style={{ padding: '18px 68px 0 18px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => cambiarPrograma(null)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontFamily: FONT,
                background: UI.relleno, border: 'none', borderRadius: 999,
                padding: '8px 13px 8px 9px', fontSize: 13.5, fontWeight: 800, color: LT.blue, touchAction: 'manipulation',
              }}
            >
              <ChevronLeft size={16} /> Volver a todo
            </button>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: LT.text3 }}>Programa aparte</span>
            <EtiquetaDeAutor programa={programaActivo} tamano={13} />
          </div>
          {dia}
        </>
      ) : dia;
    }
  } else if (tab === 'messages') {
    content = <MensajesDelAtleta />;
  } else if (tab === 'explore') {
    content = <Suspense fallback={null}><Explorar userId={user?.id} /></Suspense>;
  }

  /* La barra de abajo DENTRO de «listo para empezar» de la carrera (pantalla de carrera, 2 nov 2026: «la barra de abajo se queda»; ver `libre/barraDeLaApp.js`).
     Tocar otra sección cierra la carrera (y el punto ●) y va a esa sección. */
  const barraDeLaApp = (cerrarCarrera) => (
    <BottomNav active={tab} onChange={(id) => { cerrarCarrera?.(); setRegistrando(false); vasA(id); }} conExplorar={conExplorar} onRegistrar={puedeRegistrar ? () => {} : null} />
  );

  return (
    <BarraDeLaApp.Provider value={barraDeLaApp}>
    <CambiarDeDiaProvider alAbrirEntreno={({ programa, dia, sesion }) => irALaSesion(programa, dia, sesion)}>
    <div style={{
      minHeight: 'calc(100svh - var(--aviso-vista, 0px))', background: T.bg, color: T.text,
      fontFamily: FONT, display: esCompu ? 'flex' : 'block',
      WebkitFontSmoothing: 'antialiased', MozOsxFontSmoothing: 'grayscale',
    }}>
      {esCompu && <BarraLateralDelAtleta active={tab} onChange={vasA} conExplorar={conExplorar} onRegistrar={puedeRegistrar ? () => setRegistrando(true) : null} />}
      <div style={esCompu ? { flex: 1, minWidth: 0 } : undefined}>
      {/* En compu el contenido se centra y deja de estirarse hasta 1272px. Una
          tarjeta de ese ancho obliga a barrer la pantalla con los ojos de una
          orilla a la otra para leer una linea. 980 es ancho de lectura. */}
      {/* En la app del iPhone la página llega hasta debajo de la hora y la isla (`viewport-fit=cover`, ver `lib/nativo.js`): Inicio, Entrenar y Mensajes dejan ese
          espacio arriba. Explorar ya lo trae en su propio relleno (`PiezasDeTienda`), así que ahí no se suma. En la web `env()` vale 0 y no cambia nada. */}
      <div style={esCompu ? { maxWidth: 980, margin: '0 auto', width: '100%' } : (tab === 'explore' ? undefined : { paddingTop: 'var(--zona-arriba)' })}>
        {content}
        {/* Con la cápsula flotando, lo último de la página no queda debajo de ella. */}
        {conCapsula && <div aria-hidden="true" style={{ height: ALTO_DE_LA_CAPSULA + 12 }} />}
      </div>
      </div>
      <BottomNav active={tab} onChange={vasA} conExplorar={conExplorar} onRegistrar={puedeRegistrar ? () => setRegistrando(true) : null} />
      {conCapsula && <CapsulaDelEntreno programas={programas} store={store} setStore={setStore} alAbrir={abreLaGuia} oneRMs={oneRMs} unidad={miPerfil?.unidad_peso || 'kg'} salud={salud} />}
      {/* El punto ●: «listo para empezar» con su última actividad (ver `EntrenoLibre`, variante «punto»). */}
      {registrando && puedeRegistrar && <EntrenoLibre userId={user.id} unidadPeso={miPerfil?.unidad_peso || 'kg'} variante="punto" alCerrar={() => { setRegistrando(false); setVecesRegistrado((n) => n + 1); }} />}
      {/* La página de un workout del plan: desde «Tus entrenos», «Ver todos» y al terminarlo (fase 6). */}
      <PaginaDeSesionGlobal alVerEnElPlan={verEnElPlan} />
      {/* El plan de hoy y de los 2 días siguientes, al Apple Watch (parte 3.1). Solo el de quien entró: nunca el de un atleta que su coach está mirando. */}
      {!miraAjeno && !soloLectura && user?.id && <PlanAlReloj oneRMs={oneRMs} unidad={miPerfil?.unidad_peso || 'kg'} />}
      {/* Compró y cerró sin elegir cuándo empieza (26 nov 2026): «¿Cuándo empiezas?» sale al abrir su plan. */}
      {!miraAjeno && !soloLectura && user?.id && miPerfil && <Suspense fallback={null}><EntradaPendiente userId={user.id} alElegir={() => window.location.reload()} /></Suspense>}
      {/* Bienestar y 1RM ya no son pestañas: se abren como hoja encima, con su flecha para volver. */}
      {/* Mientras se hace un demo workout, un aviso para salir de la demo (12 oct 2026): sin él, la app se vería como la de alguien con un solo workout y no habría cómo volver. */}
      {demoActiva && (
        <Fijo capa="barra" style={{ left: 0, right: 0, bottom: 'calc(86px + var(--zona-abajo))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
          <div style={{ pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', gap: 12, background: LT.text, color: '#fff', borderRadius: 999, padding: '8px 8px 8px 18px', fontFamily: FONT, fontSize: 14, fontWeight: 800, boxShadow: '0 6px 20px rgba(17,19,24,0.28)' }}>
            Demo workout
            <button
              type="button" onClick={() => { cierraDemo(); vasA('home'); }} className="kp-press"
              style={{ border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: LT.text, background: '#fff', borderRadius: 999, padding: '8px 16px', touchAction: 'manipulation' }}
            >Salir de la demo</button>
          </div>
        </Fijo>
      )}
      {typeof hoja === 'string' && hoja.startsWith('biblioteca:') && (() => {
        const b = bibliotecas.find((x) => x.id === hoja.slice('biblioteca:'.length));
        return b ? <HojaDeBiblioteca biblioteca={b} onCerrar={() => setHoja(null)} /> : null;
      })()}
      {hoja === 'wellness' && (
        <HojaFlotante titulo="Salud" onCerrar={() => setHoja(null)}>
          <WellnessView wellness={wellness} setWellness={setWellness} reloj={reloj} enHoja />
        </HojaFlotante>
      )}
      {hoja === 'oneRM' && !salud && (
        <HojaFlotante titulo="1RM" onCerrar={() => setHoja(null)}>
          <OneRMView oneRMs={oneRMs} ponRM={ponRM} enHoja />
        </HojaFlotante>
      )}
      {recorrido.elemento}
      {programaAbierto && <TuPrograma abierto={base?.id} hoy={hoy} alCerrar={cierraPrograma} alIr={irALaSesion} />}
    </div>
    </CambiarDeDiaProvider>
    </BarraDeLaApp.Provider>
  );
}
