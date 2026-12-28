import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, X, Plus, Trash2, Copy, ChevronRight, ChevronUp, ChevronDown,
  ChevronLeft, Loader2, Check, Layers, Dumbbell, StickyNote, Zap,
  Save, FolderOpen, Clipboard, Eraser, CalendarDays, Repeat, Video,
  Image as ImageIcon, ImagePlus, CopyPlus, Sun, Moon, RefreshCw, PlayCircle,
  Compass, Flame,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { IconBtn, Pill } from '@/features/admin/piezas';
import { EncabezadoDelSet } from '@/features/admin/FormatoDelSet';
import EditorDeCorrer from '@/features/admin/EditorDeCorrer';
import EditorHibrido from '@/features/admin/EditorHibrido';
import EditorDeClase from '@/features/admin/EditorDeClase';
import EditorDeDeporte from '@/features/admin/EditorDeDeporte';
import CalentamientoDeGym from '@/features/admin/CalentamientoDeGym';
import { pideElDelEditor } from '@/lib/recorridosEstado';
import { useRecorridoDePantalla } from '@/lib/useRecorridoDePantalla';
import LapsosDelEjercicio, { PorLadoDelEjercicio } from '@/features/admin/LapsosDelEjercicio';
import DescansoEntreSets from '@/features/admin/DescansoEntreSets';
import DestinoDelDescanso, { NumeroEnElSet } from '@/components/DestinoDelDescanso';
import { traeLapsos } from '@/lib/lapsos';
import { parseBlocks, serializeBlocks, setTag } from '@/lib/setsDeUnaSesion';
import { esProgramaFantasma } from '@/lib/programas';
import { useAviso } from '@/components/AvisoPasajero';
import { useConfirmacion } from '@/components/Confirmacion';
import { useIsDesktop } from '@/lib/useViewport';
import {
  createPlan, updatePlan, deletePlan, createExercise,
  listExerciseMedia, addExerciseMedia, deleteExerciseMedia, getAthleteState, getPlanPorId,
} from '@/lib/api';
import { ESPERA_EN_VIVO_MS, alVolverALaApp, escuchaPlanes, loEscribiYo, mismoInstante } from '@/lib/planesEnVivo';
import { haySenalAhora } from '@/lib/senal';
import {
  dondeVa, estructuraDelPlan, kindDeEstructura, semanaGlobal, semanasDelPlan,
} from '@/lib/training-utils';
import GuiaDelEditor from '@/features/admin/GuiaDelEditor';
import BloqueDelPrograma from '@/features/admin/BloqueDelPrograma';
import MenuDeAcciones from '@/features/admin/MenuDeAcciones';
import CampoDeFoto from '@/features/admin/CampoDeFoto';
import HojaFlotante from '@/components/HojaFlotante';
import { normalizaCiencia } from '@/lib/ciencia';
import { useFasesAbiertas } from '@/features/admin/useFasesAbiertas';
import EditorBarra, { BarraDelCelular, BotonesDeHistorial } from '@/features/admin/EditorBarra';
import { HistorialContext, enVentanaFlotante, useHistorial, useHistorialDelEditor } from '@/lib/useHistorial';
import { mueveEn, propsDeArrastre } from '@/lib/arrastrar';
import { PlegadasContext, usePlegadas } from '@/lib/usePlegadas';
import { useGuiaAncha } from '@/lib/useGuiaAncha';
import { T, FONT, KP, tipoDeSesion, UI, letraDeCampo } from '@/lib/theme';
import { CeldaDeReps, CeldaDeCarga, CeldaEnMenosDe, DebajoDeRepsYCarga } from '@/components/RepsYCarga';
import { SesionDelEditor, useSesionDelEditor } from '@/features/admin/sesionDelEditor';
import FilasDeLaFicha from '@/features/admin/FilasDeLaFicha';
import { ICONO_DE_DISCIPLINA } from '@/lib/disciplinas';
import ListaDesplegable from '@/components/ListaDesplegable';
import { FAMILIAS, ORDEN_DE_FAMILIAS, arranqueDeLinea, cabeEnIntervalos, familiaDelDia } from '@/lib/fichaDelEjercicio';
import { DEPORTE_DEL_EDITOR, cambioDeDisciplina, contenidoDeLaSesion, editorDeFamilia, editorQueSeVe, esDeLista, parcheDelCambio } from '@/lib/editorDeLaSesion';
import { esDistancia, esTiempo } from '@/lib/medidas';
import { formatoNuevo } from '@/lib/formatos';
import CampoDescanso from '@/components/CampoDescanso';
import { useRepsYCarga } from '@/lib/useRepsYCarga';
import { rondasDe } from '@/lib/porVuelta';
import { ligaExterna } from '@/lib/videos';
import RepertoirePicker from '@/features/admin/RepertoirePicker';
import { usePrimeroDeLaDisciplina } from '@/lib/useDisciplinasDelRepertorio';
import { VideoDelAtleta } from '@/lib/videoDelAtleta';
import MediaUpload from '@/features/admin/MediaUpload';
import ClaseDeLaSesion, { HojaDeClase } from '@/features/admin/ClaseDeLaSesion';
import { claseDe, modoDeClase } from '@/lib/clases';
import { esInstructor } from '@/lib/palabras';
import SelectorCategoria from '@/features/admin/SelectorCategoria';
import SelectorTipoSesion from '@/features/admin/SelectorTipoSesion';
import Portada from '@/components/Portada';
import { pluralS } from '@/lib/plural';
import { aspectoDelTipo } from '@/lib/aspectoDelTipo';
import { EVENTO_ETIQUETA, reetiqueta, tonosDelBoton } from '@/lib/etiquetas';
import { esArranque, guardaLugar, leeLugar } from '@/lib/lugar';
import { useScrollLugar } from '@/lib/useLugar';
import InterruptorVista from '@/components/InterruptorVista';
import { useVistaEjercicios } from '@/lib/useVistaEjercicios';
import { useRepertorioDelEditor } from '@/features/admin/useRepertorioDelEditor';
import DialogoGuardar from '@/features/misplanes/DialogoGuardar';
import { BotonAsignar, FranjaAsignar } from '@/features/misplanes/BotonAsignar';
import SelectorDeMisPlanes from '@/features/misplanes/SelectorDeMisPlanes';
import { abrirItem, guardarItem, actualizarItem, borrarItem } from '@/lib/misPlanes';
import {
  workoutDeSesiones, diasDeWorkout, rutinaDePlan, rutinaDeSemana, planDeRutina, programaDePlan, planDePrograma,
  sinNotas, tieneNotas, sesionTieneContenido, semanaTieneContenido, planTieneContenido,
} from '@/lib/misPlanesDatos';
import { conNombreDeSuFicha, fichaDeLista } from '@/lib/nombreDeLaFicha';
import PantallaCompleta, { ZonaDeLaHora } from '@/components/PantallaCompleta';
import { DENTRO } from '@/lib/capas';

// `Pill` se sigue importando desde aquí (Mis planes); vive en `piezas.jsx`.
export { Pill };

/* ------------------------------------------------------------------ */
/* Constantes y helpers de datos                                       */
/* ------------------------------------------------------------------ */

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
// Solo para mostrar. Lo que se GUARDA en el plan sigue siendo 'Lun', 'Mar'…
// Cambiar esos valores rompería los planes que ya existen.
const NOMBRE_DIA = {
  Lun: 'Lunes', Mar: 'Martes', Mié: 'Miércoles', Jue: 'Jueves',
  Vie: 'Viernes', Sáb: 'Sábado', Dom: 'Domingo',
};
const PALETTE = ['#1E40E0', '#3DD9A0', '#FFA047', '#FF7A52', '#A480FF', '#5DA0FF', '#E052A0', '#9090A0'];

const rid = () => (crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).slice(0, 8);
const clone = (o) => structuredClone(o);

const newExercise = (ex) => (ex
  ? { exercise_id: ex.id, name: ex.name, sets: '3', reps: '8-10', intensity: '', notes: '' }
  : { name: '', sets: '3', reps: '10', intensity: '', notes: '' });
/* Una línea nueva del repertorio, ya con lo que dice su ficha (8 nov 2026): su medida («Cuánto hace») y si el atleta anota kilos (por su equipo).
   Si la ficha no dice la medida, la del Enfoque de la sesión. El tipo de carga no se guarda: con la casilla vacía, el editor lo saca de la
   ficha y de la familia (ver `useRepsYCarga`). Las «8-10» de siempre solo van con repeticiones. */
/* Un Set nuevo con lo que dice la Disciplina de la sesión (9 nov 2026): Pesas, «Se repite» 3 veces; Hyrox, «Por tiempo» a una ronda; Correr, Bici
   y Nadar, «Intervalos de cardio»; Triatlón, Movilidad y Clase, «Sin series». Libre, como siempre. */
/* Solo si la Disciplina pide «Intervalos de cardio» se revisan las FICHAS de lo elegido (no se adivina: se lee lo que dicen): todas caben,
   Intervalos; ninguna, un Set normal; mezcla, «Lapsos personalizados», que acepta todo. Los demás formatos aceptan cualquier ejercicio. */
const setNuevo = (members, familia, fichas = []) => {
  const F = FAMILIAS[familia] ?? FAMILIAS.libre;
  if (F.set === 'cardio') {
    const caben = fichas.map(cabeEnIntervalos);
    if (caben.every(Boolean)) return { type: 'set', members, rounds: '1', lapsos: true, cardio: true };
    if (caben.some(Boolean)) return { type: 'set', members, rounds: '1', lapsos: true, cardio: false };
    return { type: 'set', members, rounds: '3' };
  }
  if (F.set === 'sin') return { type: 'set', members, rounds: null };
  if (F.set === 'portiempo') {
    const formato = { ...formatoNuevo('portiempo'), vueltas: F.veces ?? 1 };
    return { type: 'set', members, formato, rounds: String(formato.vueltas) };
  }
  return { type: 'set', members, rounds: String(F.veces ?? 3) };
};
/* LA LÍNEA NACE UNA VEZ (la cadena, 9 nov 2026). Unidad: la de la ficha; si no dice, la del Set de intervalos (distancia o tiempo); si no, la
   de la Disciplina; si no, reps. Tipo de carga: se GUARDA en la línea (`cargaTipo`) para que nada lo cambie después. Kilos: los decide el
   equipo de la ficha. `enIntervalos`: la línea entra a un Set de «Intervalos de cardio». */
const lineaNueva = (ex, familia, enIntervalos = false) => {
  const F = FAMILIAS[familia] ?? FAMILIAS.libre;
  const deIntervalos = enIntervalos && !ex?.medida ? (F.u && (esDistancia(F.u) || esTiempo(F.u)) ? F.u : 'km') : null;
  const { unidad, tipo, llevaPeso } = arranqueDeLinea(ex, familia, deIntervalos);
  return {
    ...newExercise(ex ?? null),
    ...(unidad && unidad !== 'reps' ? { unidad, reps: '' } : null),
    ...(tipo ? { cargaTipo: tipo } : null),
    ...(llevaPeso === null ? null : { carga: llevaPeso }),
  };
};
const newDay = (day = 'Lun') => ({ day, name: 'Sesión', cat: 'gym', exercises: [] });
const DAY_FULL_LOWER = { Lun: 'lunes', Mar: 'martes', 'Mié': 'miércoles', Jue: 'jueves', Vie: 'viernes', 'Sáb': 'sábado', Dom: 'domingo' };
const newWeek = (num) => ({ num, label: '', load: '', days: [] });

// Qué día enseñar al cambiar de fase o de semana: el mismo si en la nueva
// también tiene sesión; si no, el primero que sí tenga. Así no aterrizas en un
// día vacío mientras la semana tiene otros llenos.
const diaParaSemana = (wk, actual) => {
  const dias = wk?.days ?? [];
  if (dias.some((d) => d.day === actual)) return actual;
  return WEEKDAYS.find((k) => dias.some((d) => d.day === k)) ?? actual;
};

/* El lugar del coach en el plan, leído de lo que se guardó antes de refrescar
   (ver `lugar.js`), o `null` si no sirve. Se desconfía de todo: la fase o la
   semana pudieron borrarse desde entonces, y un índice que ya no existe
   dejaría el editor en blanco. Guarda `{ pi, wi, dia, tel }`: fase, semana,
   día y si estaba abierto el editor del día del teléfono. */
function lugarDelPlan(guardado, fases) {
  if (!guardado || typeof guardado !== 'object') return null;
  const fase = Number.isInteger(guardado.pi) ? fases[guardado.pi] : null;
  if (!fase) return null;
  const wi = Number.isInteger(guardado.wi) && fase.weekData?.[guardado.wi] ? guardado.wi : 0;
  const semana = fase.weekData?.[wi];
  const dia = diaParaSemana(semana, typeof guardado.dia === 'string' ? guardado.dia : 'Lun');
  // El editor del día solo se reabre si ese día todavía existe.
  const hayDia = (semana?.days ?? []).some((d) => d.day === dia);
  return { pi: guardado.pi, wi, dia, editandoDiaTel: guardado.tel === true && hayDia };
}

/* Abrir el editor justo en una semana y un día que el coach pidió desde afuera («Editar este día» en la ficha del atleta). Mismo molde que
   `lugarDelPlan`: `{ pi, wi, dia, editandoDiaTel }`, o `null` si esa fase o semana ya no existe. */
function lugarPedido(abrirEn, fases) {
  if (!abrirEn) return null;
  const pi = fases.findIndex((f) => f.id === abrirEn.faseId);
  if (pi < 0) return null;
  const wi = (fases[pi].weekData ?? []).findIndex((w) => w.num === abrirEn.semana);
  if (wi < 0) return null;
  const semana = fases[pi].weekData[wi];
  const dia = diaParaSemana(semana, abrirEn.dia);
  return { pi, wi, dia, editandoDiaTel: (semana.days ?? []).some((d) => d.day === dia) };
}

// El número de semana es fijo (num); `label` es solo el título opcional.
// Ignora labels heredados que sean literalmente "Semana N" para no duplicar.
const weekSubtitle = (w) => {
  const l = (w?.label || '').trim();
  if (!l || l === `Semana ${w?.num}`) return '';
  return l;
};
const weekName = (w, fallbackNum) => {
  const num = w?.num ?? fallbackNum;
  const sub = weekSubtitle(w);
  return `Semana ${num}${sub ? ` · ${sub}` : ''}`;
};
const newPhase = (num, color) => ({
  id: `p-${rid()}`, num, name: `Fase ${num}`, fullName: '', duration: '1 semana',
  weeks: 1, color: color || PALETTE[(num - 1) % PALETTE.length], focus: '', objective: '',
  weekData: [newWeek(1)],
});

const nextWeekNum = (phase) => Math.max(0, ...phase.weekData.map((w) => w.num || 0)) + 1;

/* Las fases con que arranca un plan NUEVO de Mis planes, según la forma que se eligió en el Centro de
   creación. «Varias semanas» arranca sin fases: primero se pregunta cuántas semanas y qué días. */
const fasesDeLaForma = (forma) => {
  if (forma === 'rutina') {
    const base = newPhase(1);
    base.name = 'Rutina semanal';
    base.weekData = [newWeek(1)];
    return [base];
  }
  return forma === 'fases' ? [newPhase(1)] : [];
};

/* Las tres formas de un plan (ver `estructuraDelPlan`), dichas igual al
   crearlo que al cambiarlo. */
const FORMAS = [
  { id: 'rutina', icon: Repeat, title: 'Una rutina que se repite', corto: 'Se repite todas las semanas', desc: 'Misma rutina cada semana, sin fin. Lo más común.' },
  { id: 'semanas', icon: Zap, title: 'Varias semanas que avanzan', corto: 'Varias semanas que avanzan', desc: 'Arrancas con la misma base y vas subiendo cargas semana a semana.' },
  { id: 'fases', icon: Layers, title: 'Programa por fases', corto: 'Programa por fases', desc: 'Bloques con objetivos distintos, como un plan de temporada.' },
];
const nextPhaseNum = (phases) => Math.max(0, ...phases.map((p) => p.num || 0)) + 1;

/* Las semanas de cada fase se cuentan de nuevo al guardar. Menos en un
   MICROCICLO: ahí `weekData` trae UNA semana modelo que se repite, y `weeks`
   dice cuántas veces. Contarla daría "1 semana". En el plan de Andrés, Camp
   son 4 semanas y Temporada 11; el primer guardado desde el editor las dejaba
   en 1, y la hoja del programa lo habría enseñado así. */
const normalize = (phases) => phases.map((p) => (p.mode === 'microcycle' ? p : {
  ...p,
  weeks: p.weekData.length,
  duration: `${p.weekData.length} semana${p.weekData.length !== 1 ? 's' : ''}`,
}));


/* ------------------------------------------------------------------ */
/* Piezas de UI compartidas                                            */
/* ------------------------------------------------------------------ */

const inputStyle = {
  border: 'none', borderRadius: 11, padding: '10px 12px', width: '100%',
  fontFamily: FONT, fontSize: letraDeCampo(14), fontWeight: 500, color: T.text, outline: 'none',
  background: '#EBEDF1', boxSizing: 'border-box',
};

export function Field({ label, children, grow }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: grow ? 1 : undefined, minWidth: 0 }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: T.text2 }}>{label}</span>
      {children}
    </label>
  );
}

/* El ejercicio del repertorio que le toca a uno del plan: por su id, o si no,
   por su nombre. Es LA MISMA regla que usa la app del atleta para su foto y
   su video (`resolveExercise` en PlanContext), así que un video puesto desde
   aquí es el que él ve.

   Hace falta el nombre porque los planes viejos no guardan el id: el de
   Andrés tiene 328 ejercicios y ninguno lo trae. Por eso "Su video" no salía
   en su plan (Andrés, 27 sep 2026). Con nombres repetidos gana el último,
   igual que allá. */
const normNombre = (s) => (s || '').toLowerCase().trim();
const delRepertorio = (ex, repertoire) => {
  if (!ex || ex.isNote) return null;
  const porId = ex.exercise_id && repertoire.find((r) => r.id === ex.exercise_id);
  if (porId) return porId;
  const n = normNombre(ex.name);
  if (!n) return null;
  let ultimo = null;
  repertoire.forEach((r) => { if (normNombre(r.name) === n) ultimo = r; });
  return ultimo;
};

/* El nombre que se enseña de una línea: el de su FICHA (ver `lib/nombreDeLaFicha.js`). Una línea ligada no tiene nombre propio;
   sin ficha a la mano se queda con el que trae. */
const nombreDeLaLinea = (ex, rep) => (ex.exercise_id && rep?.id === ex.exercise_id && rep.name) || ex.name;

/* UNA SOLA «DESCRIPCIÓN». Un ejercicio traía dos casillas, «Descripción» (`notes`) y «Cue técnico» (`cue`), y el atleta las
   lee igual, una tras otra (Andrés, 5 oct 2026, maqueta aprobada: una sola). La casilla enseña los dos textos juntos con « · »
   y, en cuanto se escribe en ella, todo pasa a `notes` y `cue` queda vacío: no se pierde nada y a quien no se toca no se le
   reescribe nada. */
const textoDeDescripcion = (ex) => [ex?.notes, ex?.cue].map((x) => String(x ?? '').trim()).filter(Boolean).join(' · ');
// Lo que enseña la casilla: con SOLO `notes` va tal cual (sin recortar), porque al teclear «Baja » el espacio de al final se recortaba y las palabras se pegaban («Bajacontrolado3seg», auditoría p7).
const valorDeDescripcion = (ex) => (String(ex?.cue ?? '').trim() ? textoDeDescripcion(ex) : String(ex?.notes ?? ''));
const alEscribirDescripcion = (onPatch) => (e) => onPatch({ notes: e.target.value, cue: '' });

/* ------------------------------------------------------------------ */
/* Card de ejercicio dentro de un set                                   */
/* ------------------------------------------------------------------ */

function ExerciseCard({
  ex, repertoire, atleta, onVideoAtleta, onPatch, onRemove, onMove, canLeft, canRight,
  rondas = null, soloLectura = false, arrastre = null, burbuja = false, onCerrarBurbuja, sinDescanso = false, destinoFinal, destino = null, numero = null,
}) {
  const rep = delRepertorio(ex, repertoire);
  const { familia } = useSesionDelEditor();
  // Reps, carga, «Por lado» y «Por vuelta»: ver `useRepsYCarga`. La ficha y la familia deciden con qué arranca y qué se ofrece primero.
  const rc = useRepsYCarga({ ex, onPatch, rondas, abiertoDeEntrada: soloLectura, ficha: rep, familia });
  const estiloCampo = { ...inputStyle, padding: '8px 10px', fontSize: letraDeCampo(13) };
  /* El descanso lo escribe el COACH. Antes la app lo adivinaba leyendo el
     nombre del ejercicio y se lo enseñaba al atleta como si fuera una
     indicación suya. Si aquí se deja vacío, al atleta no le aparece nada:
     mejor callar que inventarle un dato de entrenamiento. */
  const campoDescanso = <CampoDescanso ex={ex} onPatch={onPatch} estiloInput={estiloCampo} nombre="Descanso" rotulo={<DestinoDelDescanso destino={destino} />} />;
  return (
    <div {...arrastre} style={{ background: T.bg2, border: 'none', boxShadow: '0 1px 2px rgba(17,19,24,0.04)', borderRadius: 14, overflow: 'hidden', minWidth: 0 }}>
      <div style={{ position: 'relative', height: 110, width: '100%', background: '#0E1015' }}>
        <Portada
          foto={rep?.cover_image_url}
          video={rep?.video_url || rep?.video_link}
          desde={rep?.recorte_inicio}
          hasta={rep?.recorte_fin}
          style={{ position: 'absolute', inset: 0, color: '#3A3F4C' }}
        >
          <Dumbbell size={26} />
        </Portada>
        <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 6 }}>
          {/* Mover a la izquierda o a la derecha: solo donde no se deja arrastrar la tarjeta. */}
          {!arrastre && <IconBtn sobreFoto icon={ChevronLeft} onClick={() => onMove(-1)} disabled={!canLeft} title="Mover a la izquierda" />}
          {!arrastre && <IconBtn sobreFoto icon={ChevronRight} onClick={() => onMove(1)} disabled={!canRight} title="Mover a la derecha" />}
          <IconBtn sobreFoto icon={Trash2} danger onClick={onRemove} title="Quitar del set" />
        </div>
      </div>
      <div style={{ padding: 12 }}>
        {ex.exercise_id ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14, color: T.text, marginBottom: 10 }}>{numero && <NumeroEnElSet n={numero} grande />}{nombreDeLaLinea(ex, rep)}</div>
        ) : (
          <input
            value={ex.name}
            onChange={(e) => onPatch({ name: e.target.value })}
            placeholder="Nombre del ejercicio…"
            style={{ ...inputStyle, padding: '8px 10px', fontWeight: 800, marginBottom: 10 }}
          />
        )}
        {/* En «Lapsos personalizados» el ejercicio abre sus lapsos en vez de una sola línea de reps y carga. */}
        {traeLapsos(ex) ? (
          <>
            <LapsosDelEjercicio ex={ex} onPatch={onPatch} estiloInput={estiloCampo} angosta burbuja={burbuja} onCerrarBurbuja={onCerrarBurbuja} destinoFinal={destinoFinal} ficha={rep} />
            {/* En «Intervalos de cardio» no hay «Por lado» (distancia o tiempo); si ya venía marcado, se deja a la vista para poder quitarlo. */}
            {(!ex.intervalosDeCardio || ex.porLado === true) && <div style={{ marginTop: 7 }}><PorLadoDelEjercicio ex={ex} onPatch={onPatch} /></div>}
          </>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {/* El rótulo de cada campo es su lista: reps, segundos, metros… y % 1RM, RPE, RIR, kilos. Ver `RepsYCarga`. */}
            <CeldaDeReps rc={rc} estiloInput={estiloCampo} />
            <CeldaDeCarga rc={rc} estiloInput={estiloCampo} />
            {rc.verLimite && <div style={{ gridColumn: '1 / -1' }}><CeldaEnMenosDe rc={rc} estiloInput={estiloCampo} /></div>}
            <div style={{ gridColumn: '1 / -1' }}>
              <DebajoDeRepsYCarga rc={rc} estiloInput={estiloCampo} />
            </div>
          </div>
        )}
        {/* LAS CASILLAS VACÍAS SE QUEDAN VACÍAS. Andrés, 5 oct 2026: «dentro de las casillas, cuando están
            vacías, normalmente pones en gris un ejemplo; quita eso». El rótulo ya dice qué va en cada una;
            por eso el cue, que solo tenía su texto gris, ahora lleva rótulo. */}
        {/* Con lapsos, cada uno trae su propio descanso; con reloj de formato, lo marca el reloj. */}
        {!traeLapsos(ex) && !sinDescanso && <div style={{ marginTop: 8 }}>{campoDescanso}</div>}
        <div style={{ marginTop: 8 }}>
          <Field label="Descripción">
            <input value={valorDeDescripcion(ex)} onChange={alEscribirDescripcion(onPatch)} style={estiloCampo} />
          </Field>
        </div>
        <div style={{ marginTop: 9, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <BotonVideoAtleta idEjercicio={rep?.id} atleta={atleta} onAbrir={() => onVideoAtleta?.({ ...ex, exercise_id: rep.id })} />
        </div>
      </div>
    </div>
  );
}

/**
 * Abre el video propio de este atleta para este ejercicio.
 * Solo aparece si el ejercicio viene del repertorio: un ejercicio sin id no
 * tiene a qué colgarle un video.
 */
function BotonVideoAtleta({ idEjercicio, atleta, onAbrir }) {
  if (!idEjercicio || !atleta?.id || atleta.esYo) return null; // en su propio plan (modo atleta) el video es el de su repertorio
  return (
    <button
      type="button"
      className="kp-accion"
      onClick={onAbrir}
      title={`Poner un video solo para ${atleta.full_name || atleta.username}`}
      /* CON COLOR PROPIO, no un fantasma gris. Andrés, 18 sep 2026: "lo de
         peso y video está visualmente muy escondido, y en general le falta un
         poquito de vida y color a esta parte". Eran dos pastillas
         transparentes con letra #9CA3AF sobre blanco: se leen mal y no
         parecen tocables. El violeta lo separa además del azul del peso, que
         es la otra pastilla de la misma fila. */
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '6px 10px',
        borderRadius: 999, cursor: 'pointer', whiteSpace: 'nowrap',
        border: 'none', background: 'rgba(124,92,255,0.12)', color: T.violet,
        fontFamily: FONT, fontSize: 12, fontWeight: 700,
      }}
    >
      <Video size={12} /> Su video
    </button>
  );
}

/* «Con peso / Sin peso» se fue de la línea (8 nov 2026): lo decide el EQUIPO de la ficha del ejercicio (ver `lib/fichaDelEjercicio.js`). Una
   dominada con lastre es otro ejercicio del repertorio, con su equipo «Chaleco o lastre». Los planes de antes conservan lo que ya decía
   su línea (`ex.carga`). */

/* ------------------------------------------------------------------ */
/* Ejercicio como FILA de tabla (solo compu)                            */
/*                                                                      */
/* La tarjeta y la fila muestran lo mismo. Cambia como se lee:          */
/* la tarjeta apila los campos con su etiqueta encima, y en el telefono */
/* eso esta bien porque solo cabe una a la vez. En la compu, apilar     */
/* obliga a rastrear cada tarjeta para comparar las reps de un set.     */
/* En la tabla los encabezados salen una sola vez y cada campo queda    */
/* alineado con el de arriba: se compara de un vistazo, en columna.     */
/* ------------------------------------------------------------------ */

// La nota que ocupa el lugar de la casilla de descanso en el último ejercicio de un Set que se repite.

/* `celda` y `encabezado` se fueron con la tabla: los ejercicios pasaron a ser
   tarjetas con sus propios rótulos, y el rótulo vive ahora en `RotuloCampo`. */
const inputFila = {
  ...inputStyle, padding: '7px 9px', fontSize: letraDeCampo(13), borderRadius: 9, background: T.bg,
};
// Lo que miden las casillas de reps y de carga en la fila de la compu. Las vueltas de debajo usan los mismos.
const ANCHO_REPS = 96;
const ANCHO_CARGA = 100;

/** El rótulo de un campo de la tarjeta. Mismo tamaño y color que tenían los
 *  encabezados de la tabla, para que no cambie el aire de la pantalla. */
function RotuloCampo({ children }) {
  return (
    <span style={{
      display: 'block', fontSize: 13, fontWeight: 700, color: T.text2,
      marginBottom: 4, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

/**
 * Un ejercicio del set, con sus propios rótulos.
 *
 * ERA UNA FILA DE TABLA, con una sola barra de encabezados arriba para todos.
 * Andrés, 24 sep 2026: "creo que es mejor que hagamos la forma 2, porque luego
 * también podremos hacer listas desplegables de las demás cosas como carga,
 * tipo RIR o cosas así".
 *
 * Ese es el motivo de fondo y es bueno: en cuanto un campo deja de significar
 * siempre lo mismo —la cantidad ya son reps o segundos o metros, y la carga va
 * a ser porcentaje o RPE o RIR—, su rótulo tiene que pertenecer al ejercicio,
 * no a la columna. Con una barra compartida arriba habría que ir cambiándola
 * de sitio campo por campo cada vez que se añada uno; así ya está resuelto.
 *
 * Cuesta alto: la barra se repite por ejercicio. A cambio, cada uno se lee
 * completo sin tener que subir la vista hasta los encabezados.
 */
function ExerciseRow({
  ex, repertoire, atleta, onVideoAtleta, onPatch, onRemove, onMove, canUp, canDown,
  rondas = null, soloLectura = false, arrastre = null, burbuja = false, onCerrarBurbuja, sinDescanso = false, destinoFinal, destino = null, numero = null,
}) {
  const rep = delRepertorio(ex, repertoire);
  const { familia } = useSesionDelEditor();
  const rc = useRepsYCarga({ ex, onPatch, rondas, abiertoDeEntrada: soloLectura, ficha: rep, familia });
  // En un Set de «Lapsos personalizados» el ejercicio abre sus lapsos (ver `LapsosDelEjercicio`).
  const enLapsos = traeLapsos(ex);
  // En el celular la «Descripción» vacía no ocupa un renglón: sale con «+ Descripción». En cuanto se toca o se escribe, se queda.
  const [descripcionAbierta, setDescripcionAbierta] = useState(false);
  /* EN EL TELÉFONO, LA FILA SE ACOMODA A DOS COLUMNAS. Andrés, 28 sep 2026:
     eligió "lista" también desde el teléfono. Con los anchos de la compu,
     "Descripción" y "Cue técnico" quedaban de ~90 px, demasiado para escribir.
     Aquí las medidas son fluidas: dos por renglón (cantidad y carga; descanso y
     las pastillas), y descripción y cue a todo el ancho. */
  const angosta = !useIsDesktop();
  /* `order` reparte los renglones: primero cantidad y carga; luego descanso con
     las pastillas de peso y video (van pegadas, no al final); y al último,
     descripción y cue, cada uno a todo el ancho. En la compu no se usa: ahí
     todo va en un renglón y el orden es el del código. */
  const fluido = (orden) => (angosta ? { flex: '1 1 90px', minWidth: 0, order: orden } : null);
  const completo = (orden) => (angosta ? { flex: '1 1 100%', minWidth: 0, order: orden } : null);
  return (
    <div {...arrastre} style={{
      background: T.bg2, border: 'none', boxShadow: '0 1px 2px rgba(17,19,24,0.04)', borderRadius: 12,
      padding: '11px 12px', fontFamily: FONT,
    }}>
      {/* El nombre manda: ocupa su propia línea, con lo de mover y quitar al
          otro extremo para que no se toquen sin querer. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <Portada
          foto={rep?.cover_image_url}
          video={rep?.video_url || rep?.video_link}
          desde={rep?.recorte_inicio}
          hasta={rep?.recorte_fin}
          style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: '#0E1015' }}
        >
          <Dumbbell size={15} color="#3A3F4C" />
        </Portada>
        {numero && <NumeroEnElSet n={numero} grande />}
        {ex.exercise_id ? (
          <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 14, color: T.text }}>{nombreDeLaLinea(ex, rep)}</span>
        ) : (
          <input value={ex.name} onChange={(e) => onPatch({ name: e.target.value })}
            placeholder="Nombre del ejercicio…" style={{ ...inputFila, flex: 1, fontWeight: 700 }} />
        )}
        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
          {/* Subir y bajar: solo donde no se deja arrastrar el ejercicio. */}
          {!arrastre && <IconBtn icon={ChevronUp} onClick={() => onMove(-1)} disabled={!canUp} title="Subir" />}
          {!arrastre && <IconBtn icon={ChevronDown} onClick={() => onMove(1)} disabled={!canDown} title="Bajar" />}
          <IconBtn icon={Trash2} danger onClick={onRemove} title="Quitar del set" />
        </div>
      </div>

      {/* Medidas para que todo quepa en UNA línea desde una laptop de 1180 px
          (la fila mide 656). Si la pantalla es aún más chica, se parte. Las
          casillas vacías van vacías, sin ejemplo en gris (Andrés, 5 oct 2026).
          Las series NO van aquí: son del Set entero («Se repite 3 veces»). */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        {enLapsos ? (
          /* «Lapsos personalizados»: en vez de una línea de reps, carga y descanso, una fila por lapso (cada uno con su
             descanso), y «Por lado» —que es del ejercicio— justo debajo. */
          <div style={completo(0) ?? { flex: '1 1 100%', minWidth: 0 }}>
            <LapsosDelEjercicio
              ex={ex} onPatch={onPatch} estiloInput={inputFila} angosta={angosta} burbuja={burbuja} onCerrarBurbuja={onCerrarBurbuja} destinoFinal={destinoFinal}
              columnasCompu={`16px ${ANCHO_REPS}px ${ANCHO_CARGA}px 112px 112px 30px`} ficha={rep}
            />
            {(!ex.intervalosDeCardio || ex.porLado === true) && <div style={{ marginTop: 8 }}><PorLadoDelEjercicio ex={ex} onPatch={onPatch} /></div>}
          </div>
        ) : (
          <>
            {/* El rótulo de cada campo es su lista: unidades y tipo de carga. Ver `RepsYCarga`. */}
            <div style={fluido(0) ?? { width: ANCHO_REPS }}>
              <CeldaDeReps rc={rc} compacto estiloInput={inputFila} />
            </div>
            <div style={fluido(0) ?? { width: ANCHO_CARGA }}>
              <CeldaDeCarga rc={rc} compacto estiloInput={inputFila} />
            </div>
            {rc.verLimite && (
              <div style={fluido(0) ?? { width: 112 }}>
                <CeldaEnMenosDe rc={rc} compacto estiloInput={inputFila} />
              </div>
            )}
            {/* En el teléfono, las vueltas y «Por lado» van pegadas a sus dos casillas, antes del descanso. */}
            {angosta && (
              <div style={completo(0)}>
                <DebajoDeRepsYCarga rc={rc} compacto estiloInput={inputFila} />
              </div>
            )}
            {/* En un Set con reloj (AMRAP, EMOM, Tabata…) el descanso lo marca el reloj: no hay casilla (un solo lugar para cada dato). */}
            {!sinDescanso && (
              <div style={fluido(1) ?? { width: 214 }}>
                <CampoDescanso ex={ex} onPatch={onPatch} compacto estiloInput={inputFila} nombre="Descanso" rotulo={<DestinoDelDescanso destino={destino} />} />
              </div>
            )}
          </>
        )}
        {/* La base decide si se parte la línea (no el mínimo): va chica, y el
            campo crece para llenar lo que sobre. */}
        {(!angosta || descripcionAbierta || !!textoDeDescripcion(ex)) && (
          <div style={completo(3) ?? { flex: '1 1 140px', minWidth: 110 }}>
            <RotuloCampo>Descripción</RotuloCampo>
            <input
              value={valorDeDescripcion(ex)} autoFocus={descripcionAbierta}
              onChange={(e) => { setDescripcionAbierta(true); onPatch({ notes: e.target.value, cue: '' }); }}
              style={inputFila}
            />
          </div>
        )}
        {/* PESO Y VIDEO, uno encima del otro y sin rótulo: las pastillas se
            leen solas ("Con peso", "Su video"). Lado a lado y con rótulo no
            cabían en la fila y el video se bajaba a otra línea. Andrés, 27 sep
            2026: "no cabe y se tiene que poner abajo, eso no me gusta". Las
            dos juntas miden lo mismo que un rótulo con su campo.
            El de video solo existe con un ejercicio del repertorio y un
            atleta delante. */}
        <div style={{ ...(fluido(2) ?? { flexShrink: 0 }), display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
          {rep && atleta?.id && (
            <BotonVideoAtleta idEjercicio={rep.id} atleta={atleta} onAbrir={() => onVideoAtleta?.({ ...ex, exercise_id: rep.id })} />
          )}
        </div>
      </div>
      {angosta && !soloLectura && !descripcionAbierta && !textoDeDescripcion(ex) && (
        <button
          type="button" className="kp-accion" onClick={() => setDescripcionAbierta(true)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, marginLeft: -6, padding: '6px 9px', borderRadius: 999,
            border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: T.text2,
          }}
        >
          <Plus size={13} /> Descripción
        </button>
      )}
      {/* En la compu, las vueltas 2, 3, 4… caen justo debajo de las casillas de reps y carga (mismos anchos),
          y la fila de arriba no se mueve: los demás campos siguen alineados con la primera vuelta. */}
      {!angosta && !enLapsos && (
        <DebajoDeRepsYCarga rc={rc} compacto estiloInput={inputFila} columnas={`${ANCHO_REPS}px ${ANCHO_CARGA}px`} />
      )}
    </div>
  );
}

/**
 * Crear un ejercicio nuevo sin salir del editor de sesión.
 *
 * ANTES: "Ejercicio personalizado" metía `{ name, sets, reps, intensity, notes }`
 * al set y ya. Sin `exercise_id`. Y como la foto y el video de un ejercicio se
 * resuelven contra el repertorio a través de ese id, ese ejercicio no podía
 * tener media: no era que faltara el botón de subir, es que no había a qué
 * colgarle el archivo. Además vivía solo dentro de ese plan, así que para
 * usarlo con otro atleta había que volver a escribirlo.
 *
 * AHORA: crea una entrada REAL del repertorio —con su foto, su video y si
 * lleva peso— y la mete al set ya enlazada. Queda disponible para todos tus
 * planes desde el momento en que la guardas.
 */
function CrearEjercicioRapido({ categorias, onCancelar, onCreado, duenoId, masterId, onCategoriaCreada, onCategoriaBorrada }) {
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [foto, setFoto] = useState('');
  const [video, setVideo] = useState('');
  // Equipo · Cuánto hace · Peso o intensidad (8 nov 2026): arrancan en «Lo decido en cada plan». La familia de la sesión NO se pega a la ficha:
  // un «Burpees» creado desde una sesión de Correr no tiene por qué quedarse para siempre en km.
  const [datos, setDatos] = useState({ equipment: '', medida: null, carga_tipo: null });
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState('');

  async function guardar() {
    const n = nombre.trim();
    if (!n) { setErr('Ponle un nombre al ejercicio.'); return; }
    setGuardando(true); setErr('');
    try {
      const fila = await createExercise({
        name: n,
        category_id: categoria || null,
        cover_image_url: foto || null,
        video_url: video || null,
        equipment: datos.equipment || null,
        medida: datos.medida,
        carga_tipo: datos.carga_tipo,
      });
      onCreado(fila);
    } catch (e) {
      setErr(e.message || 'No se pudo crear el ejercicio.');
      setGuardando(false);
    }
  }

  return (
    <PantallaCompleta capa="ventana"
      onClick={(e) => { if (e.target === e.currentTarget && !guardando) onCancelar(); }}
      style={{
        background: 'rgba(9,11,16,.55)',
        display: 'grid', placeItems: 'center', padding: 16, fontFamily: FONT,
      }}
    >
      <div
        className="animate-fade-in"
        style={{
          width: '100%', maxWidth: 440, background: T.bg2, borderRadius: 20,
          border: 'none', padding: 20, boxShadow: KP.shPop,
          maxHeight: '88svh', overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <span style={{ width: 38, height: 38, borderRadius: 12, flexShrink: 0, background: T.accentBg, color: T.accent, display: 'grid', placeItems: 'center' }}>
            <Dumbbell size={19} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16.5, fontWeight: 800, color: T.text, lineHeight: 1.2 }}>Ejercicio nuevo</div>
            <div style={{ fontSize: 12.5, color: T.text3, fontWeight: 600 }}>Se guarda en tu repertorio</div>
          </div>
          <button type="button" onClick={onCancelar} disabled={guardando}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: T.text3, padding: 4 }}>
            <X size={19} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ display: 'block' }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text2, marginBottom: 6 }}>Nombre</div>
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoFocus
              style={{ ...inputStyle, fontSize: 16, fontWeight: 700 }}
            />
          </label>

          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text2, marginBottom: 6 }}>Categoría</div>
            <SelectorCategoria
              categorias={categorias}
              value={categoria}
              onChange={setCategoria}
              onCreada={onCategoriaCreada}
              onBorrada={onCategoriaBorrada}
              duenoId={duenoId}
              masterId={masterId}
              sinCategoria
            />
          </div>

          <MediaUpload
            label="Foto" icon={Dumbbell} value={foto} onChange={setFoto}
            accept="image/*" kind="covers"
            hint="Se optimiza sola antes de subirla."
          />
          <MediaUpload
            label="Video" icon={Dumbbell} value={video} onChange={setVideo}
            accept="video/*" kind="videos"
            hint="Desde el teléfono puedes grabarlo aquí mismo."
          />

          <FilasDeLaFicha conEquipo soloEquipo valor={datos} onCambio={(c) => setDatos((d) => ({ ...d, ...c }))} />

          {err && (
            <div style={{ background: 'rgba(220,38,38,0.08)', color: T.danger, borderRadius: 11, padding: '10px 12px', fontSize: 13, fontWeight: 700 }}>
              {err}
            </div>
          )}

          <div style={{ display: 'flex', gap: 9, marginTop: 2 }}>
            <button
              type="button" onClick={onCancelar} disabled={guardando}
              style={{
                flex: 1, padding: '13px 16px', borderRadius: 12, border: 'none',
                background: '#EBEDF1', color: T.text, cursor: 'pointer', fontFamily: FONT,
                fontSize: 14.5, fontWeight: 700,
              }}
            >
              Cancelar
            </button>
            <button
              type="button" onClick={guardar} disabled={guardando || !nombre.trim()}
              style={{
                flex: 1, padding: '13px 16px', borderRadius: 12, border: 'none',
                background: nombre.trim() && !guardando ? T.accent : T.bg3,
                color: nombre.trim() && !guardando ? '#fff' : T.text3,
                cursor: nombre.trim() && !guardando ? 'pointer' : 'default',
                fontFamily: FONT, fontSize: 14.5, fontWeight: 800,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
              }}
            >
              {guardando ? <><Loader2 size={15} className="spin" /> Creando…</> : 'Crear y agregar'}
            </button>
          </div>
        </div>
      </div>
    </PantallaCompleta>
  );
}

/**
 * Foto y video puestos SOLO para este atleta.
 *
 * Para qué sirve: el ejercicio del repertorio tiene su foto y su video
 * generales, pero a veces hay que enseñarle a UNA persona una corrección suya
 * —su rodilla, su agarre, su ritmo— o una variante que solo ella hace, sin
 * cambiarle el ejercicio a todos los demás.
 *
 * Lo que se pone aquí le gana a todo lo demás: si existe, es lo que ve. Se
 * guarda enlazado al ejercicio y a esa persona, así que se puede quitar
 * después sin tocar nada del repertorio.
 *
 * Aplica en TODO el plan de esa persona, no solo en la sesión desde la que se
 * abrió: si el ejercicio sale en doce sesiones, en las doce ve lo mismo.
 */
function MediaParaEsteAtleta({ ejercicio, atleta, onCerrar }) {
  const { t } = usePalabras();
  const [existentes, setExistentes] = useState({ video: null, foto: null });
  const [cargando, setCargando] = useState(true);
  const [nuevo, setNuevo] = useState({ video: '', foto: '' });
  const [guardando, setGuardando] = useState('');
  const [err, setErr] = useState('');
  const nombreAtleta = atleta?.full_name || atleta?.username || t('este atleta');

  useEffect(() => {
    let vivo = true;
    listExerciseMedia([ejercicio.exercise_id])
      .then((r) => {
        if (!vivo) return;
        const mios = r.filter((m) => m.para_atleta === atleta?.id);
        setExistentes({
          video: mios.find((m) => m.tipo === 'video') ?? null,
          foto: mios.find((m) => m.tipo === 'foto') ?? null,
        });
      })
      .catch(() => {})
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [ejercicio.exercise_id, atleta?.id]);

  async function guardar(tipo) {
    const url = nuevo[tipo];
    if (!url) return;
    setGuardando(tipo); setErr('');
    try {
      // Solo puede haber uno de cada tipo por atleta: el nuevo reemplaza al anterior.
      if (existentes[tipo]) await deleteExerciseMedia(existentes[tipo].id);
      const fila = await addExerciseMedia({
        exerciseId: ejercicio.exercise_id,
        url, tipo,
        etiqueta: `Para ${nombreAtleta}`,
        paraAtleta: atleta.id,
      });
      setExistentes((e) => ({ ...e, [tipo]: fila }));
      setNuevo((n) => ({ ...n, [tipo]: '' }));
    } catch (e) {
      setErr(e.message || 'No se pudo guardar.');
    } finally {
      setGuardando('');
    }
  }

  async function quitar(tipo) {
    if (!existentes[tipo]) return;
    setGuardando(tipo); setErr('');
    try {
      await deleteExerciseMedia(existentes[tipo].id);
      setExistentes((e) => ({ ...e, [tipo]: null }));
    } catch (e) {
      setErr(e.message || 'No se pudo quitar.');
    } finally {
      setGuardando('');
    }
  }

  const ocupado = !!guardando;

  return (
    <PantallaCompleta capa="ventana"
      onClick={(e) => { if (e.target === e.currentTarget && !ocupado) onCerrar(); }}
      style={{
        background: 'rgba(9,11,16,.55)',
        display: 'grid', placeItems: 'center', padding: 16, fontFamily: FONT,
      }}
    >
      <div className="animate-fade-in" style={{
        width: '100%', maxWidth: 420, background: T.bg2, borderRadius: 20,
        border: 'none', padding: 20, boxShadow: KP.shPop,
        maxHeight: '88svh', overflowY: 'auto',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11, marginBottom: 15 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16.5, fontWeight: 800, color: T.text, lineHeight: 1.2 }}>
              Solo para {nombreAtleta}
            </div>
            <div style={{ fontSize: 12.5, color: T.text3, fontWeight: 600, marginTop: 3 }}>
              {ejercicio.name}
            </div>
          </div>
          <button type="button" onClick={onCerrar} disabled={ocupado}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: T.text3, padding: 4, flexShrink: 0 }}>
            <X size={19} />
          </button>
        </div>

        {cargando ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: T.text3, fontSize: 13, fontWeight: 600 }}>
            <Loader2 size={14} className="spin" /> Cargando…
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Una línea, no tres. Andrés, 18 sep 2026: "creo que está bastante
                saturado de información, hay que limpiar y mejorar visualmente
                para más rápido entendimiento, pero los botones y el acomodo me
                gustan". Así que se quitó texto, no estructura. */}
            <div style={{ fontSize: 12.5, color: T.text2, fontWeight: 600, lineHeight: 1.5 }}>
              Lo verá <b>solo {nombreAtleta.split(' ')[0]}</b>. El repertorio no se toca.
            </div>

            <RanuraMedia
              titulo="Video" tipo="video" icono={Video}
              existente={existentes.video}
              valor={nuevo.video}
              onValor={(v) => setNuevo((n) => ({ ...n, video: v }))}
              onGuardar={() => guardar('video')}
              onQuitar={() => quitar('video')}
              ocupado={guardando === 'video'}
              deshabilitado={ocupado}
              vacio="hoy ve el general"
            />

            <RanuraMedia
              titulo="Foto de portada" tipo="foto" icono={ImageIcon}
              existente={existentes.foto}
              valor={nuevo.foto}
              onValor={(v) => setNuevo((n) => ({ ...n, foto: v }))}
              onGuardar={() => guardar('foto')}
              onQuitar={() => quitar('foto')}
              ocupado={guardando === 'foto'}
              deshabilitado={ocupado}
              vacio="hoy ve la general"
            />

            {err && (
              <div style={{ background: 'rgba(220,38,38,0.08)', color: T.danger, borderRadius: 11, padding: '10px 12px', fontSize: 12.5, fontWeight: 700 }}>
                {err}
              </div>
            )}
          </div>
        )}
      </div>
    </PantallaCompleta>
  );
}

/** Una de las dos ranuras (video o foto) del cuadro de arriba. */
function RanuraMedia({
  titulo, tipo, icono, existente, valor, onValor,
  onGuardar, onQuitar, ocupado, deshabilitado, vacio,
}) {
  const puedeGuardar = !!valor && !deshabilitado;
  return (
    <div>
      {/* El título y el estado, en el MISMO renglón. Antes el título salía dos
          veces —aquí arriba en mayúsculas y otra vez como etiqueta del
          subidor— y el estado se comía un renglón entero él solo. */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 9 }}>
        <span style={{
          fontSize: 13, fontWeight: 700, color: T.text2,
          flexShrink: 0,
        }}>
          {titulo}
        </span>
        {!existente && (
          <span style={{ fontSize: 11.5, fontWeight: 600, color: T.text4, minWidth: 0 }}>
            {vacio}
          </span>
        )}
      </div>

      {existente ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Una liga vive fuera: no se puede reproducir aquí, pero sí abrir. */}
          {tipo === 'video' && ligaExterna(existente.url) ? (
            <a
              href={existente.url} target="_blank" rel="noopener noreferrer"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                padding: '26px 14px', borderRadius: 13, background: T.bg3,
                fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: T.accent, textDecoration: 'none',
              }}
            >
              Abrir en {ligaExterna(existente.url).de}
            </a>
          ) : tipo === 'video' ? (
            <video
              src={existente.url} controls playsInline preload="metadata"
              /* El salto obliga a Safari de iPhone a dibujar un fotograma: con
                 `preload="metadata"` iOS carga la duración y deja el video en
                 negro hasta que se le da play. */
              onLoadedMetadata={(e) => { e.currentTarget.currentTime = 0.05; }}
              style={{ width: '100%', borderRadius: 13, background: '#000' }}
            />
          ) : (
            <img src={existente.url} alt=""
              style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 13, background: '#000', display: 'block' }} />
          )}
          <button type="button" onClick={onQuitar} disabled={deshabilitado}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
              padding: '11px 16px', borderRadius: 12, border: 'none',
              background: 'rgba(220,38,38,0.08)', color: T.danger,
              cursor: deshabilitado ? 'default' : 'pointer',
              fontFamily: FONT, fontSize: 13.5, fontWeight: 800,
            }}>
            {ocupado ? <Loader2 size={15} className="spin" /> : <Trash2 size={15} />} Quitar
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <MediaUpload
            label="" icon={icono} value={valor} onChange={onValor}
            accept={tipo === 'video' ? 'video/*' : 'image/*'}
            kind={tipo === 'video' ? 'videos' : 'covers'}
          />
          <button type="button" onClick={onGuardar} disabled={!puedeGuardar}
            style={{
              padding: '11px 16px', borderRadius: 12, border: 'none',
              background: puedeGuardar ? T.accent : T.bg3,
              color: puedeGuardar ? '#fff' : T.text3,
              cursor: puedeGuardar ? 'pointer' : 'default',
              fontFamily: FONT, fontSize: 13.5, fontWeight: 800,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
            }}>
            {ocupado ? <><Loader2 size={15} className="spin" /> Guardando…</> : 'Guardar'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Editor de sesión (un día) por sets                                   */
/* ------------------------------------------------------------------ */

/**
 * ¿Los ejercicios del editor se dibujan como filas o como tarjetas?
 *
 * Andrés, 28 sep 2026, desde el teléfono: "aquí también pueda escoger vista de
 * cards o de lista". Es la MISMA preferencia del repertorio y del selector de
 * ejercicios (`useVistaEjercicios`): él pidió poder verlo como quiera "en
 * cualquier pantalla donde salga la lista de ejercicios". Mientras no haya
 * elegido, el editor se queda con lo de siempre: filas en la compu y tarjetas
 * en el teléfono.
 */
function useEnFilas() {
  const esCompu = useIsDesktop();
  const [vista, eligeVista] = useVistaEjercicios();
  return [vista ? vista === 'lista' : esCompu, eligeVista];
}

/* QUITAR ALGO. Con historial (el editor del plan, con Ctrl+Z) se quita de inmediato y sale el aviso «Se quitó…
   Deshacer»: preguntar antes es una vuelta de más cuando equivocarse se arregla con un toque (Andrés, 5 oct 2026, maqueta
   aprobada). Sin historial (los editores que todavía no lo tienen) se pregunta como siempre.
   `opciones.aviso`: lo que dice el aviso. `opciones.pregunta`: la pregunta sin historial; sin ella, se quita directo. */
function useQuitar() {
  const pregunta = useConfirmacion();
  const { avisa } = useAviso();
  const hist = useHistorialDelEditor();
  return async (opciones, quitar) => {
    if (hist) {
      quitar();
      avisa(opciones.aviso, { accion: { texto: 'Deshacer', alTocar: hist.deshacer } });
      return;
    }
    if (opciones.pregunta && !await pregunta(opciones.pregunta)) return;
    quitar();
  };
}

/* Lo que solo se lee en `SessionEditor soloLectura`: no se toca ni se enfoca
   (`inert`) y se ve un poco apagado. */
const enLectura = (activo) => (activo ? { inert: true, 'aria-readonly': true } : null);
const APAGADO = { opacity: 0.86, pointerEvents: 'none' };

/**
 * El editor de UNA sesión. Con `soloLectura` es el mismo, pero para ver la sesión de
 * otra persona: se ve igual y no se puede tocar nada de lo que la cambia (`inert`) ni
 * sale lo de agregar. Lo usa quien le agrega sesiones al programa de otro: ve las del
 * coach, no las cambia.
 *
 * El interruptor «tarjetas o lista» SÍ responde: solo cambia cómo se ve, no la sesión
 * (Andrés, 2 oct 2026: «no está modificando nada, solo es la visualización»). Por eso
 * el bloqueo va en cada parte que escribe y no en todo el editor de un golpe.
 */
export function SessionEditor(props) {
  if (!props.soloLectura) return <SessionEditorInterno {...props} />;
  return (
    <div aria-readonly="true" className="tl-lectura">
      {/* Se ve igual, pero sin lo que cambia algo: agregar, mover, quitar, «su video». */}
      <style>{'.tl-lectura .kp-accion{display:none !important}'}</style>
      <SessionEditorInterno {...props} />
    </div>
  );
}

/**
 * EL CUERPO DE UNA SESIÓN: sus Sets (y notas) y lo de agregar.
 *
 * Es el ÚNICO cuerpo que edita la lista de ejercicios de una sesión (`day.exercises`): Sets, formatos, series, vueltas,
 * «Descripción», agregar. Toda función nueva del editor se hace aquí y le llega a todos los planes, incluido el de Andrés
 * (6 oct 2026: «NO quiero que parches la app… quiero que POR CONFIGURACIÓN sea igual»; su plan ya no tiene días «a la antigua»).
 *
 * Leer la lista como Sets y volver a guardarla no cambia nada que no se haya tocado (`lib/setsDeUnaSesion.js`), incluidos los
 * ejercicios sin series y los que traen un rango («4-6»).
 *
 * `separacion`: lo que separa el cuerpo de lo de arriba. (`conAviso` ya no hace nada: el aviso de los formatos lo reemplazó el recorrido del editor).
 */
function CuerpoDeSets({
  exercises, onExercises, repertoire, categorias = [], atleta, onEjercicioCreado, duenoId, masterId,
  onCategoriaCreada, onCategoriaBorrada, soloLectura = false, descanso = false, separacion = 14,
  // El calentamiento de Gym (ver `CalentamientoDeGym`). Sin `onCalentamiento` no hay calentamiento aquí (Clase trae el suyo).
  calentamiento, onCalentamiento,
}) {
  const { t } = usePalabras();
  const { familia } = useSesionDelEditor();
  const { avisa } = useAviso();
  const [creandoEjercicio, setCreandoEjercicio] = useState(false);
  const [mediaDe, setMediaDe] = useState(null);
  const quita = useQuitar();
  const esCompu = useIsDesktop();
  const [enFilas] = useEnFilas();
  const [pickerCtx, setPickerCtx] = useState(null);
  // El Set donde se acaba de elegir «Lapsos personalizados»: ahí una burbuja señala el «+ Lapso» hasta que se acepte o se toque en otro lado.
  const [burbujaEn, setBurbujaEn] = useState(null);
  // En el buscador, arriba los ejercicios de la Disciplina de la sesión (los que su ficha dice); los demás, después.
  const primero = usePrimeroDeLaDisciplina(repertoire, familia);
  // El calentamiento se agrega desde el pie, pero aparece ARRIBA: al agregarlo, la pantalla sube hasta él.
  const refCal = useRef(null);
  const [subirAlCal, setSubirAlCal] = useState(false);
  useEffect(() => {
    if (!subirAlCal || !refCal.current) return;
    refCal.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setSubirAlCal(false);
  }, [subirAlCal, calentamiento]);
  const blocks = useMemo(() => parseBlocks(exercises), [exercises]);
  const nSets = blocks.filter((b) => b.type === 'set').length;
  // Cada lista de este cuerpo (los Sets, los ejercicios de cada Set) se identifica con su id.
  const uid = useId();
  const arrastrable = (cfg) => (soloLectura ? undefined : propsDeArrastre(cfg));

  const writeBlocks = (fn) => onExercises(serializeBlocks(fn(parseBlocks(exercises))));

  const moveBlock = (i, dir) => writeBlocks((bs) => {
    const j = i + dir;
    if (j < 0 || j >= bs.length) return bs;
    const next = [...bs];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  return (
    <>
      <div {...enLectura(soloLectura)} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: separacion, ...(soloLectura ? APAGADO : null) }}>
        {onCalentamiento && !descanso && calentamiento && (
          <div ref={refCal} style={{ scrollMarginTop: 90 }}><CalentamientoDeGym cal={calentamiento} onCal={onCalentamiento} repertoire={repertoire} categorias={categorias} atleta={atleta}
            onEjercicioCreado={onEjercicioCreado} soloLectura={soloLectura} /></div>
        )}
        {blocks.map((b, bi) => {
          if (b.type === 'note') {
            return (
              <div
                key={bi} {...arrastrable({ lista: `${uid}:sets`, etiqueta: 'Nota', alMover: (de, a) => writeBlocks((bs) => mueveEn(bs, de, a)) })}
                style={{ display: 'flex', gap: 8, alignItems: 'center', background: T.accentBg, borderRadius: 12, padding: '9px 12px' }}
              >
                <StickyNote size={15} color={T.accent} style={{ flexShrink: 0 }} />
                <input
                  value={b.ex.text || ''}
                  onChange={(e) => writeBlocks((bs) => bs.map((x, k) => (k === bi ? { ...x, ex: { ...x.ex, text: e.target.value } } : x)))}
                  placeholder={t('Nota para el atleta…')}
                  style={{ ...inputStyle, background: 'transparent', border: 'none', padding: '4px 0', color: T.accent, fontWeight: 700, fontSize: letraDeCampo(13) }}
                />
                {soloLectura && <IconBtn icon={ChevronUp} onClick={() => moveBlock(bi, -1)} disabled={bi === 0} />}
                {soloLectura && <IconBtn icon={ChevronDown} onClick={() => moveBlock(bi, 1)} disabled={bi === blocks.length - 1} />}
                <IconBtn icon={Trash2} danger onClick={() => quita({ aviso: 'Se quitó la nota' }, () => writeBlocks((bs) => bs.filter((_, k) => k !== bi)))} />
              </div>
            );
          }
          const setIdx = blocks.slice(0, bi + 1).filter((x) => x.type === 'set').length;
          const tag = setTag(b.members.length);
          // La raya con el descanso entre este Set y el siguiente: solo hay raya si viene otro Set después.
          const hayOtroSet = blocks.slice(bi + 1).some((x) => x.type === 'set');
          /* LOS DESCANSOS DEL SET (21 nov 2026, antes 23 oct): cada descanso dice a dónde vas al terminarlo (ver `components/DestinoDelDescanso.jsx`).
             Cada ejercicio lleva su casilla junto a reps y carga: «Descanso → ②» hasta el penúltimo, y el último «Descanso ↻ ①» si el Set se repite
             (en un Set que no se repite, el último no lleva casilla). En la raya, «2 min → Set 3». Se guardan donde siempre: `descanso` de cada
             ejercicio (el del último es el de entre vueltas) y `descansoSet` del último. Con un reloj de formato (AMRAP, EMOM…) los marca el reloj:
             no hay casillas. En lapsos, igual, en el último lapso de cada ejercicio (el de volver a empezar es el del último lapso del último). */
          const repite = Math.max(0, ...(String(b.rounds ?? '').match(/\d+/g) ?? []).map(Number)) > 1;
          return (
            <Fragment key={bi}>
            <div
              {...arrastrable({ lista: `${uid}:sets`, etiqueta: `Set ${setIdx}`, alMover: (de, a) => writeBlocks((bs) => mueveEn(bs, de, a)) })}
              style={{ background: T.bg, borderRadius: 20, padding: 14 }}
            >
              <EncabezadoDelSet
                numero={setIdx} bloque={b} etiquetaDeTipo={tag}
                onCambio={(parche) => writeBlocks((bs) => bs.map((x, k) => (k === bi ? { ...x, ...parche } : x)))}
                onLapsos={() => setBurbujaEn(bi)}
                onAgregar={() => setPickerCtx({ mode: 'add', blockIdx: bi })}
                {...(soloLectura ? { onSubir: () => moveBlock(bi, -1), onBajar: () => moveBlock(bi, 1), puedeSubir: bi > 0, puedeBajar: bi < blocks.length - 1 } : null)}
                onEliminar={() => quita({
                  pregunta: { titulo: `¿Eliminar el Set ${setIdx} completo?`, confirmar: 'Sí, eliminarlo', peligro: true },
                  aviso: `Se eliminó el Set ${setIdx}`,
                }, () => writeBlocks((bs) => bs.filter((_, k) => k !== bi)))}
              />
              {(() => {
                // Un solo juego de handlers. La tarjeta y la fila reciben
                // exactamente lo mismo; lo unico que cambia es como se dibuja.
                const props = (m, mi) => ({
                  ex: m,
                  repertoire,
                  atleta,
                  soloLectura,
                  arrastre: arrastrable({
                    lista: `${uid}:ej:${bi}`, etiqueta: m.name || 'Ejercicio',
                    alMover: (de, a) => writeBlocks((bs) => bs.map((x, k) => (k === bi ? { ...x, members: mueveEn(x.members, de, a) } : x))),
                  }),
                  // «Por vuelta» solo tiene sentido si el Set se repite, y sin reloj (ahí las vueltas son del formato) ni
                  // lapsos (cada lapso ya trae su carga: un solo lugar para cada dato).
                  rondas: b.formato || b.lapsos ? null : rondasDe(b.rounds),
                  // La burbuja del «+ Lapso» va en el primer ejercicio del Set donde se acaba de elegir el formato.
                  burbuja: !soloLectura && b.lapsos && burbujaEn === bi && mi === 0,
                  onCerrarBurbuja: () => setBurbujaEn(null),
                  /* La casilla del descanso, junto a reps y carga, dice a dónde vas: al siguiente ejercicio (→ ②) o, en el último, de vuelta al primero
                     (↻ ①). Si el Set no se repite, el último no tiene a dónde volver: sin casilla (lo que sigue es la raya). Con reloj de formato no hay
                     casillas; en lapsos, cada lapso trae la suya. */
                  sinDescanso: !!b.formato || !!b.lapsos || (mi === b.members.length - 1 && !repite),
                  destino: mi < b.members.length - 1 ? { tipo: 'sigue', n: mi + 2 } : { tipo: 'vuelve', n: b.members.length > 1 ? 1 : null },
                  numero: b.members.length > 1 ? mi + 1 : null,
                  // En lapsos, el descanso del último lapso del último ejercicio es «Entre vueltas»: va en el bloque «Descansos».
                  // En lapsos, el ÚLTIMO lapso de cada ejercicio lleva la flecha; el del último ejercicio sin vueltas, ninguna casilla.
                  ...(b.lapsos ? { destinoFinal: mi < b.members.length - 1 ? { tipo: 'sigue', n: mi + 2 } : repite ? { tipo: 'vuelve', n: b.members.length > 1 ? 1 : null } : null } : null),
                  onVideoAtleta: setMediaDe,
                  onPatch: (patch) => writeBlocks((bs) => bs.map((x, k) => (k === bi
                    ? { ...x, members: x.members.map((mm, kk) => (kk === mi ? { ...mm, ...patch } : mm)) }
                    : x))),
                  onMove: (dir) => writeBlocks((bs) => bs.map((x, k) => {
                    if (k !== bi) return x;
                    const j = mi + dir;
                    if (j < 0 || j >= x.members.length) return x;
                    const members = [...x.members];
                    [members[mi], members[j]] = [members[j], members[mi]];
                    return { ...x, members };
                  })),
                  onRemove: () => quita({ aviso: `Se quitó ${m.name || 'el ejercicio'}` }, () => writeBlocks((bs) => bs
                    .map((x, k) => (k === bi ? { ...x, members: x.members.filter((_, kk) => kk !== mi) } : x))
                    .filter((x) => x.type !== 'set' || x.members.length > 0))),
                });

                if (!enFilas) {
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
                      {b.members.map((m, mi) => (
                        <ExerciseCard key={mi} {...props(m, mi)}
                          canLeft={mi > 0} canRight={mi < b.members.length - 1} />
                      ))}
                    </div>
                  );
                }
                /* Ya no es una tabla: cada ejercicio es una tarjeta con sus
                   propios rótulos. Ver `ExerciseRow` para el motivo. Y al irse
                   la tabla se va también el `overflow-x` que la envolvía, que
                   era lo que recortaba las listas desplegables. */
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {b.members.map((m, mi) => (
                      <ExerciseRow key={mi} {...props(m, mi)}
                        canUp={mi > 0} canDown={mi < b.members.length - 1} />
                    ))}
                  </div>
                );
              })()}
            </div>
            {hayOtroSet && (
              <DescansoEntreSets
                numero={setIdx} valor={b.descansoDespues} soloLectura={soloLectura}
                onCambio={(texto) => writeBlocks((bs) => bs.map((x, k) => (k === bi ? { ...x, descansoDespues: texto } : x)))}
              />
            )}
            </Fragment>
          );
        })}
      </div>

      {/* Agregar contenido. "Agregar set" es a lo que vienes, y los otros dos
          son casos sueltos. Si los tres pesan lo mismo, cada vez hay que leer
          los tres para encontrar el de siempre. El principal es el grande y
          azul —en el telefono ocupa todo el ancho, imposible de fallar con el
          pulgar— y los otros dos van debajo, mas chicos. */}
      {soloLectura ? null : descanso ? (
        <div style={{ marginTop: separacion, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 13, color: T.text2, lineHeight: 1.5 }}>
            <b style={{ color: T.text }}>Día de descanso.</b> {t('El atleta no tiene nada que hacer. Si quieres, déjale una nota.')}
          </div>
          <Pill icon={StickyNote} onClick={() => writeBlocks((bs) => [...bs, { type: 'note', ex: { isNote: true, text: '' } }])}>Nota</Pill>
        </div>
      ) : (
        /* El MISMO bloque en compu y en celular. Andrés, 7 oct 2026, sobre la compu: «Agregar set me gusta el
           botón pero siento que está muy escondidito abajo en la esquina cuando es lo primero que tienes que
           picar para comenzar a construir una rutina». Era una pastilla pálida a la izquierda, del mismo peso
           que «Nota». Ahora es el botón azul lleno: en una sesión VACÍA, al centro y de buen tamaño (es lo único
           que hay que hacer); con sets, a todo el ancho al final de la lista. «Nota» y «Ejercicio nuevo» van
           debajo, más chicos. Andrés, 21 nov 2026: las pastillas grises «ya es viejo… no me gusta como se ve»; ahora son las mismas
           pastillas azul claro de «Para cualquier deporte» (Agregar), con el ícono en azul. */
        <div style={{
          marginTop: separacion, display: 'flex', flexDirection: 'column', gap: 8,
          // En la compu, siempre de su tamaño y al centro (Andrés, 21 nov 2026: «ese botón largo en la computadora se ve muy mal»).
          ...(esCompu ? { alignItems: 'center' } : null),
          ...(esCompu && nSets === 0 ? { padding: '18px 8px 4px' } : null),
        }}>
          <button
            type="button" className="kp-press" onClick={() => setPickerCtx({ mode: 'new-set' })} data-recorrido="agregar-set"
            style={{
              width: '100%', maxWidth: esCompu ? 320 : undefined, minHeight: 52, display: 'flex', alignItems: 'center',
              justifyContent: 'center', gap: 9, borderRadius: 16, border: 'none', cursor: 'pointer',
              background: T.accent, color: '#fff',
              fontFamily: FONT, fontSize: 16, fontWeight: 800, boxShadow: KP.shBtn,
            }}
          >
            <Plus size={20} /> Agregar set
          </button>
          <div style={esCompu
            ? { display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }
            : { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}
          >
            {[
              ...(onCalentamiento && !calentamiento ? [{ icono: Flame, texto: 'Calentamiento', al: () => { onCalentamiento({ forma: 'video' }); setSubirAlCal(true); } }] : []),
              { icono: StickyNote, texto: 'Nota', al: () => writeBlocks((bs) => [...bs, { type: 'note', ex: { isNote: true, text: '' } }]) },
              { icono: Dumbbell, texto: 'Ejercicio nuevo', al: () => setCreandoEjercicio(true) },
            ].map(({ icono: Icono, texto, al }) => (
              <button
                key={texto} type="button" className="kp-press" onClick={al}
                style={{
                  minHeight: 44, padding: esCompu ? '0 16px' : undefined, display: 'flex', alignItems: 'center',
                  justifyContent: 'center', gap: 7, borderRadius: 12, border: 'none',
                  background: '#E8EDFB', cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: T.text,
                }}
              >
                <Icono size={16} color={T.accent} aria-hidden="true" /> {texto}
              </button>
            ))}
          </div>
        </div>
      )}

      {mediaDe && (
        <MediaParaEsteAtleta
          ejercicio={mediaDe}
          atleta={atleta}
          onCerrar={() => setMediaDe(null)}
        />
      )}

      {creandoEjercicio && (
        <CrearEjercicioRapido
          categorias={categorias}
          duenoId={duenoId}
          masterId={masterId}
          onCategoriaCreada={onCategoriaCreada}
          onCategoriaBorrada={onCategoriaBorrada}
          onCancelar={() => setCreandoEjercicio(false)}
          onCreado={(fila) => {
            onEjercicioCreado?.(fila);
            writeBlocks((bs) => [
              ...bs,
              setNuevo([lineaNueva(fila, familia, FAMILIAS[familia]?.set === 'cardio' && cabeEnIntervalos(fila))], familia, [fila]),
            ]);
            setCreandoEjercicio(false);
          }}
        />
      )}

      {pickerCtx && (
        <RepertoirePicker
          exercises={repertoire}
          primero={primero ?? undefined}
          title={pickerCtx.mode === 'new-set' ? 'Nuevo set — elige ejercicios' : 'Agregar al set'}
          onClose={() => setPickerCtx(null)}
          onConfirm={(exs) => {
            /* A un Set de «Intervalos de cardio» solo entra distancia o tiempo. Si la ficha de lo elegido dice otra cosa (reps, calorías, nada), el
               ejercicio NO se reetiqueta: el Set se afloja a «Lapsos personalizados», que conserva todos los lapsos, y se avisa. Nunca regresa solo. */
            const destino = pickerCtx.mode === 'add' ? parseBlocks(exercises)[pickerCtx.blockIdx] : null;
            const noCaben = destino?.cardio ? exs.filter((e) => !cabeEnIntervalos(e)) : [];
            const seAfloja = noCaben.length > 0;
            const aIntervalos = pickerCtx.mode === 'new-set'
              ? !!FAMILIAS[familia]?.set && FAMILIAS[familia].set === 'cardio' && exs.every(cabeEnIntervalos)
              : !!destino?.cardio && !seAfloja;
            writeBlocks((bs) => {
              const members = exs.map((e) => lineaNueva(e, familia, aIntervalos && cabeEnIntervalos(e)));
              // El Set nuevo nace como dice la Disciplina de la sesión (ver `setNuevo`).
              if (pickerCtx.mode === 'new-set') return [...bs, setNuevo(members, familia, exs)];
              return bs.map((x, k) => {
                if (k !== pickerCtx.blockIdx) return x;
                /* El descanso de «↻ volver a empezar» vive en el ÚLTIMO ejercicio. Al agregar al final, el que era último deja de serlo: su descanso
                   pasa al nuevo último, para que siga siendo el de volver a empezar y no se convierta, sin avisar, en el de «→ siguiente». */
                const vueltas = !x.formato && !x.lapsos ? String(x.members.at(-1)?.descanso ?? '').trim() : '';
                const antes = vueltas ? x.members.map((m, i) => (i === x.members.length - 1 ? { ...m, descanso: '' } : m)) : x.members;
                const nuevos = vueltas ? members.map((m, i) => (i === members.length - 1 ? { ...m, descanso: vueltas } : m)) : members;
                return { ...x, ...(seAfloja ? { cardio: false } : null), members: [...antes, ...nuevos] };
              });
            });
            if (seAfloja) avisa(`El Set pasó a «Lapsos personalizados»: ${noCaben[0].name} no va en distancia ni tiempo. Nada se borró.`);
            setPickerCtx(null);
          }}
        />
      )}
    </>
  );
}

function SessionEditorInterno({
  day, repertoire, categorias = [], atleta, onEjercicioCreado, onPatch, onDelete, onCopy, onSaveToCatalog, onApplyCatalog, onClear,
  duenoId, masterId, onCategoriaCreada, onCategoriaBorrada, soloLectura = false, vistaFuera = false,
  plegable = false, plegada = false, onPlegar, turno = null, onTurno, arrastre, claseObligatoria = false,
}) {
  const { profile } = useAuth();
  const quita = useQuitar();
  const [agregandoClase, setAgregandoClase] = useState(false);
  // «Su video» de los cuadros (Híbrido, Técnica, Deporte…) abre la misma ventana que en Gym. Ver `lib/videoDelAtleta.js`.
  const [mediaHibrido, setMediaHibrido] = useState(null);
  const videoDelAtleta = useMemo(() => ({ atleta, abrir: atleta?.id && !atleta.esYo && !soloLectura ? setMediaHibrido : null }), [atleta, soloLectura]);
  const blocks = useMemo(() => parseBlocks(day.exercises), [day.exercises]);
  // La familia de la sesión (la del tipo): ordena las cargas y decide con qué arranca lo que la ficha no dice.
  const familia = familiaDelDia(day);
  const sesionDelEditor = useMemo(() => ({ familia }), [familia]);

  const nSets = blocks.filter((b) => b.type === 'set').length;
  /* QUÉ EDITOR SE VE (19 nov 2026; ver `lib/editorDeLaSesion.js`). La Disciplina manda: Running en lista de tramos (`EditorDeCorrer`),
     Híbrido en cadena (`EditorHibrido`), las demás en Sets. Cambiar a una Disciplina de otro editor empieza la sesión de cero (lo pregunta
     `ChipDeDisciplina`). Solo una sesión de antes de esta regla, con lo suyo en otro editor, se sigue viendo donde está: nada queda escondido. */
  const vista = editorQueSeVe(day, familia);
  const enLista = esDeLista(vista);
  const enCadena = vista === 'cadena';
  // DEPORTE (20 nov 2026; ver `EditorDeDeporte`): una lista de ejercicios con video, cuántas veces y si es por lado. Guarda en `day.deporte`.
  const enDeporte = vista === 'deporte';
  const deAntes = vista !== editorDeFamilia(familia);
  /* CLASE (20 nov 2026; ver `EditorDeClase`): dos modalidades, «Un video completo» o «Ejercicio por ejercicio». Los Sets solo salen en la
     segunda: así una coach de pilates no ve «Agregar set» como lo principal. */
  const esDeClase = familia === 'clase' && vista === 'sets';
  const conSetsDeClase = modoDeClase(day) === 'ejercicios';
  /* Un día OFF vacío es un día de descanso, no una sesión a medio armar.
     Antes enseñaba "0 sets" y "Agregar set" como botón azul grande: la
     pantalla empujaba justo a lo contrario de lo que el coach acababa de
     decidir. Si el día OFF ya tiene sets —porque le cambiaron el tipo después—
     se enseñan igual: esconderlos haría que existieran sin que nadie los viera. */
  const descanso = (day.cat || 'gym') === 'off' && nSets === 0;
  // Un día de descanso no tiene nada que plegar: sin botón, y nunca se queda plegado.
  const sePuedePlegar = plegable && !descanso;
  const estaPlegada = sePuedePlegar && plegada;
  /* LA CLASE de la sesión (ver `lib/clases.js`): una sola por sesión, arriba de los Sets. Quien da clases tiene el botón «Clase» a la vista; los demás
     lo encuentran en el menú de la sesión. Con una clase ya puesta el botón no sale (se cambia o se quita desde su tarjeta). */
  const clase = claseDe(day);
  const puedePonerClase = !soloLectura && !descanso && !clase && !claseObligatoria && !esDeClase && !enDeporte;
  const quitarLaClase = () => quita({ aviso: 'Se quitó la clase', pregunta: { titulo: '¿Quitar la clase de esta sesión?', detalle: 'El video se queda en tu espacio y en Mis planes si lo guardaste.', confirmar: 'Sí, quitarla' } }, () => onPatch({ clase: undefined }));

  /* DESPLIEGUE DE RUTINAS (3 dic 2026, vista previa https://claude.ai/artifact/XdvQtH2EUeJWDiJjvuuKog): plegada, la sesión parecía un encabezado vacío.
     La tarjeta toma el color de su tipo (el mismo velo de las tarjetas del atleta) y lo que trae se ve en una tira que se toca. */
  const aspecto = aspectoDelTipo(day);
  const estiloDeTarjeta = estiloDeLaTarjeta(aspecto);
  // Lo que trae la sesión, para la tira: cuántos y con qué palabra (la de la línea de antes): tramos en Running…, sets en Híbrido, ejercicios en lo demás.
  const contenido = enLista ? { n: (day.tramos ?? []).length, palabra: 'tramo' }
    : enCadena ? { n: (day.hibrido?.sets ?? []).length, palabra: 'set' }
      : enDeporte ? { n: (day.deporte?.items ?? []).length, palabra: 'ejercicio' }
        : { n: blocks.reduce((n, b) => n + (b.type === 'set' ? b.members.length : 0), 0), palabra: 'ejercicio' };
  // Sin la tira: un descanso, una sesión que no se pliega, o una abierta y vacía (ahí el editor ya tiene su botón de agregar).
  const conTira = sePuedePlegar && (estaPlegada || contenido.n > 0 || !!clase);

  return (
    <VideoDelAtleta.Provider value={videoDelAtleta}>
    <div {...arrastre} className="tl-tarjeta-sesion" style={estiloDeTarjeta}>
      <DayHeader
        day={day} onPatch={onPatch} onDelete={onDelete} onCopy={onCopy} onSaveToCatalog={onSaveToCatalog} onApplyCatalog={onApplyCatalog}
        onClear={onClear} nSets={descanso || enLista || enCadena || enDeporte ? null : nSets} conVista={!descanso && !enLista && !enCadena && !enDeporte} vistaFuera={vistaFuera} soloLectura={soloLectura}
        plegable={sePuedePlegar} plegada={estaPlegada} onPlegar={onPlegar} turno={turno} onTurno={onTurno}
        onAgregarClase={puedePonerClase ? () => setAgregandoClase(true) : undefined} destacarClase={esInstructor(profile?.profesion) || familia === 'clase'}
      />

      {/* La clase, o —si esta sesión es una clase de Mis planes que aún no tiene video— sus acciones a la vista. */}
      {!estaPlegada && !soloLectura && !esDeClase && (clase || claseObligatoria) && (
        <ClaseDeLaSesion clase={clase} pedir={claseObligatoria} onClase={(nueva) => onPatch({ clase: nueva })} onQuitar={quitarLaClase} conMias={!claseObligatoria} />
      )}
      {!estaPlegada && soloLectura && clase && !esDeClase && <ClaseDeLaSesion clase={clase} onClase={() => {}} onQuitar={() => {}} />}
      {agregandoClase && <HojaDeClase onCerrar={() => setAgregandoClase(false)} onElige={(nueva) => { setAgregandoClase(false); onPatch({ clase: nueva }); }} />}

      {/* Las NOTAS DEL DÍA (las que escribe la IA o vienen de un plan): el atleta las lee y antes el editor no las enseñaba, así que una sesión de puro texto parecía vacía (auditoría p53). */}
      {!estaPlegada && Array.isArray(day.notes) && day.notes.some((n) => String(n ?? '').trim()) && (
        <NotasDelDiaEditables notas={day.notes} soloLectura={soloLectura} onCambio={(notes) => onPatch({ notes })} />
      )}

      {/* LA TIRA (3 dic 2026): reemplaza a la línea gris «4 ejercicios». Hace lo mismo que la flecha de la cabecera (`onPlegar`). En el teléfono, en Sets,
          el renglón de nombres empieza con «N sets · », como la línea de antes (en la compu la cabecera ya lo dice). */}
      {conTira && (
        <TiraDeLaSesion
          plegada={estaPlegada} onPlegar={onPlegar} aspecto={aspecto} nombreDeLaSesion={(day.name || '').trim() || 'esta sesión'} hayClase={!!clase}
          n={contenido.n} palabra={contenido.palabra}
        />
      )}

      {!estaPlegada && enLista && (
        <EditorDeCorrer tramos={day.tramos ?? []} onTramos={(tramos) => onPatch({ tramos })} atleta={atleta} soloLectura={soloLectura} repertoire={repertoire}
          deporte={DEPORTE_DEL_EDITOR[vista]} lugar={day.lugar} onLugar={(lugar) => onPatch({ lugar })} categorias={categorias} onEjercicioCreado={onEjercicioCreado} />
      )}
      {!estaPlegada && enDeporte && (
        <EditorDeDeporte deporte={day.deporte} onDeporte={(deporte) => onPatch({ deporte })} repertoire={repertoire} categorias={categorias}
          onEjercicioCreado={onEjercicioCreado} atleta={atleta} soloLectura={soloLectura} />
      )}
      {mediaHibrido && <MediaParaEsteAtleta ejercicio={mediaHibrido} atleta={atleta} onCerrar={() => setMediaHibrido(null)} />}
      {!estaPlegada && enCadena && (
        <EditorHibrido hibrido={day.hibrido} onHibrido={(hibrido) => onPatch({ hibrido })} repertoire={repertoire} soloLectura={soloLectura}
          atleta={atleta} onVideoAtleta={setMediaHibrido} />
      )}
      {!estaPlegada && deAntes && !soloLectura && (
        <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 600, color: T.text2, background: UI.relleno, borderRadius: 12, padding: '9px 12px', lineHeight: 1.4 }}>
          Esta sesión se armó antes de que existiera el editor de {FAMILIAS[familia]?.nombre ?? 'esta Disciplina'}, así que se ve como estaba.
        </div>
      )}
      {!estaPlegada && esDeClase && (
        <EditorDeClase day={day} onPatch={onPatch} repertoire={repertoire} categorias={categorias} onEjercicioCreado={onEjercicioCreado} atleta={atleta}
          soloLectura={soloLectura} />
      )}
      {!estaPlegada && !enLista && !enCadena && !enDeporte && (!esDeClase || conSetsDeClase) && (
        <SesionDelEditor.Provider value={sesionDelEditor}>
        <CuerpoDeSets
          exercises={day.exercises} onExercises={(ex) => onPatch({ exercises: ex })} repertoire={repertoire} categorias={categorias}
          atleta={atleta} onEjercicioCreado={onEjercicioCreado} duenoId={duenoId} masterId={masterId}
          onCategoriaCreada={onCategoriaCreada} onCategoriaBorrada={onCategoriaBorrada} soloLectura={soloLectura} descanso={descanso}
          {...(!esDeClase ? { calentamiento: day.calentamiento, onCalentamiento: (calentamiento) => onPatch({ calentamiento }) } : null)}
        />
        </SesionDelEditor.Provider>
      )}
    </div>
    </VideoDelAtleta.Provider>
  );
}

/** Las notas del día de una sesión, una por renglón. Se guardan al salir del cuadro (así escribir no reescribe el programa en cada letra). */
function NotasDelDiaEditables({ notas, soloLectura, onCambio }) {
  const guardado = notas.map((n) => String(n ?? '')).join('\n');
  const [texto, setTexto] = useState(guardado);
  const [previo, setPrevio] = useState(guardado);
  // Si llegan otras notas de fuera (otra versión del plan), se ponen al día.
  if (guardado !== previo) { setPrevio(guardado); setTexto(guardado); }
  return (
    <div style={{ marginTop: 10 }} {...enLectura(soloLectura)}>
      <Field label="Notas del día (las lee tu atleta, una por renglón)">
        <textarea
          value={texto} onChange={(e) => setTexto(e.target.value)} rows={Math.min(8, Math.max(2, texto.split('\n').length))}
          onBlur={() => {
            const lista = texto.split('\n').map((x) => x.trim()).filter(Boolean);
            if (lista.join('\n') !== guardado) onCambio(lista);
          }}
          style={{ ...inputStyle, resize: 'vertical', fontFamily: FONT, lineHeight: 1.45 }}
        />
      </Field>
    </div>
  );
}

/**
 * Hoja de acciones para telefono.
 *
 * En la compu las acciones de la sesion caben en una fila y se leen de un
 * vistazo. En el telefono no caben: se acomodan en filas desiguales y las
 * ocho terminan pesando lo mismo, asi que "Agregar set" —que es a lo que
 * vienes— compite con "Eliminar sesion", que tocas una vez al mes.
 *
 * Aqui se guardan las que casi nunca usas. Cada una ocupa una fila completa
 * de 52px, que es lo que necesita un dedo para no equivocarse, y la de
 * borrar va hasta abajo y separada del resto.
 *
 * En la compu sale como card al centro, no pegada abajo. Andrés, 24 sep 2026,
 * sobre la hoja del programa: "lo único que no me gusta es que la card está
 * como que saliendo de la parte de abajo". Con los tres puntos del editor esta
 * hoja se abre a cada rato, así que le aplica lo mismo.
 */
export function HojaAcciones({ acciones, onClose }) {
  const esCompu = useIsDesktop();
  return (
    <PantallaCompleta capa="ventana" zonas="arriba"
      onMouseDown={onClose}
      style={{
        background: 'rgba(17,19,24,0.45)',
        display: 'flex', alignItems: esCompu ? 'center' : 'flex-end', justifyContent: 'center',
        padding: esCompu ? 24 : 0,
      }}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={esCompu ? 'animate-fade-in' : 'animate-sheet'}
        style={{
          width: '100%', maxWidth: esCompu ? 400 : undefined, background: T.bg,
          borderRadius: esCompu ? 20 : '22px 22px 0 0',
          padding: esCompu ? 10 : '10px 10px calc(14px + var(--zona-abajo))',
          fontFamily: FONT, boxShadow: KP.shPop,
        }}
      >
        {!esCompu && (
          <div style={{
            width: 38, height: 4, borderRadius: 999, background: T.borderHi,
            margin: '4px auto 10px',
          }} />
        )}
        {acciones.map((a, i) => (
          <button
            key={a.texto}
            type="button"
            onClick={() => { onClose(); a.onClick(); }}
            style={{
              width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 13,
              padding: '0 14px', borderRadius: 14, border: 'none', cursor: 'pointer',
              background: 'transparent', fontFamily: FONT, fontSize: 15.5, fontWeight: 700,
              color: a.peligro ? T.danger : T.text, textAlign: 'left',
              marginTop: a.peligro && i > 0 ? 6 : 0,
              borderTop: a.peligro && i > 0 ? `1px solid ${T.border}` : 'none',
            }}
          >
            <a.icon size={19} color={a.peligro ? T.danger : T.text3} />
            {a.texto}
          </button>
        ))}
        <button
          type="button" onClick={onClose}
          style={{
            width: '100%', minHeight: 50, marginTop: 8, borderRadius: 14,
            border: 'none', background: '#EBEDF1', cursor: 'pointer',
            fontFamily: FONT, fontSize: 15, fontWeight: 700, color: T.text2,
          }}
        >
          Cancelar
        </button>
      </div>
    </PantallaCompleta>
  );
}

/** Cambiar la forma de un plan que ya existe: las tres, con la de ahora
    marcada. Misma caja que `HojaAcciones`. */
function HojaFormas({ actual, onElegir, onClose }) {
  const { t } = usePalabras();
  const esCompu = useIsDesktop();
  return (
    <PantallaCompleta capa="ventana" zonas="arriba"
      onMouseDown={onClose}
      style={{
        background: 'rgba(17,19,24,0.45)',
        display: 'flex', alignItems: esCompu ? 'center' : 'flex-end', justifyContent: 'center',
        padding: esCompu ? 24 : 0,
      }}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={esCompu ? 'animate-fade-in' : 'animate-sheet'}
        style={{
          width: '100%', maxWidth: esCompu ? 460 : undefined, background: T.bg,
          borderRadius: esCompu ? 20 : '22px 22px 0 0',
          padding: esCompu ? 12 : '10px 12px calc(14px + var(--zona-abajo))',
          fontFamily: FONT, boxShadow: KP.shPop,
        }}
      >
        {!esCompu && (
          <div style={{
            width: 38, height: 4, borderRadius: 999, background: T.borderHi,
            margin: '4px auto 10px',
          }} />
        )}
        <div style={{ fontSize: 16, fontWeight: 800, color: T.text, padding: '4px 6px 10px' }}>
          {t('La forma del plan')}
        </div>
        {FORMAS.map((f) => {
          const es = f.id === actual;
          return (
            <button
              key={f.id} type="button" disabled={es}
              onClick={() => { onClose(); onElegir(f.id); }}
              aria-current={es || undefined}
              style={{
                display: 'flex', gap: 12, alignItems: 'center', width: '100%', textAlign: 'left',
                padding: 12, borderRadius: 14, marginBottom: 7, fontFamily: FONT,
                border: 'none',
                background: es ? T.accentBg : UI.relleno, cursor: es ? 'default' : 'pointer',
              }}
            >
              <span style={{
                width: 40, height: 40, borderRadius: 12, flexShrink: 0, display: 'grid', placeItems: 'center',
                background: es ? T.accent : T.accentBg, color: es ? '#fff' : T.accent,
              }}>
                <f.icon size={20} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 800, color: T.text }}>{f.title}</span>
                <span style={{ display: 'block', fontSize: 12.5, color: T.text2, marginTop: 2, lineHeight: 1.4 }}>{t(f.desc)}</span>
              </span>
              {es && (
                <span style={{
                  flexShrink: 0, fontSize: 11, fontWeight: 800, color: T.accent, background: T.bg,
                  borderRadius: 999, padding: '4px 9px',
                }}>
                  Así está
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button" onClick={onClose}
          style={{
            width: '100%', minHeight: 50, marginTop: 4, borderRadius: 14,
            border: 'none', background: '#EBEDF1', cursor: 'pointer',
            fontFamily: FONT, fontSize: 15, fontWeight: 700, color: T.text2,
          }}
        >
          Cancelar
        </button>
      </div>
    </PantallaCompleta>
  );
}

/* La tarjeta de UNA sesión en el editor: blanca, sin contorno, sobre el gris de la página. Andrés (5 oct 2026) la había pedido teñida con el
   color de su tipo; con la reestructura visual (16 oct 2026: «la card que lo engloba está sumamente diferente») el color se queda solo en el
   cuadrito del tipo, como en el resto de la app. */
const TARJETA_DE_SESION = { borderRadius: 22, padding: '14px 16px 16px', background: T.bg2, boxShadow: UI.sombraGrupo };

/* LA TARJETA DE LA SESIÓN (3 dic 2026, «Encabezado de sesión · acabado», vista previa https://claude.ai/artifact/FFCc4J1628K8KTT6smdWWv): un velo del color de la
   etiqueta que se desvanece hacia abajo y, en vez de borde, una sombra del mismo color. Sin un color #RRGGBB, blanca con sombra gris. */
const veloDe = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
function estiloDeLaTarjeta(aspecto) {
  const c = aspecto?.color;
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return { ...TARJETA_DE_SESION, boxShadow: '0 0 0 1px rgba(17,19,24,.06), 0 1px 2px rgba(17,19,24,.04), 0 12px 28px -14px rgba(17,19,24,.18)' };
  return {
    ...TARJETA_DE_SESION,
    background: `linear-gradient(180deg, ${veloDe(c, 0.1)} 0%, ${veloDe(c, 0.03)} 70%), ${T.bg2}`, /* estilo-ok: velo del color de la etiqueta (vista previa aprobada, 3 dic 2026) */
    boxShadow: `0 0 0 1px ${veloDe(c, 0.18)}, 0 1px 2px rgba(17,19,24,.04), 0 12px 28px -14px ${veloDe(c, 0.4)}`,
  };
}

/* PLEGAR un workout (todos lo traen; en el programa vienen plegados por default): botón blanco con borde y la flechita azul,
   para que se vea (Andrés, 5 oct 2026: «el botoncito para desplegar casi no se ve»). Plegado deja solo la cabecera y su resumen. */
/**
 * LA DISCIPLINA DE LA SESIÓN (9 nov 2026). Es fija de la app (Pesas, Hyrox, Correr…) y cambia el editor: con qué nace un Set, con qué arranca
 * una línea, qué opciones salen primero y cuáles se guardan en «Más opciones», qué casillas se ven, el orden de los formatos y el descanso del
 * primer toque (ver `FAMILIAS` en `lib/fichaDelEjercicio.js`). La Etiqueta (antes «Tipo de sesión») es otra cosa: la del coach, con su color.
 *
 * Va como chip DENTRO de la casilla del nombre: la sesión se lee «Correr · Series jueves». No es otra lista al lado de la Etiqueta, ni una franja
 * que parezca aviso. En Libre el chip es gris; con Disciplina toma su ícono y el azul. Cambiarla a una Disciplina de otro editor
 * empieza la sesión de cero, con pregunta antes si ya tenía algo (ver `lib/editorDeLaSesion.js`).
 */
// Los mismos íconos que las Disciplinas de la ficha del ejercicio (ver `DisciplinasDelEjercicio`). Clase: una flor (pilates, yoga, spinning).
const ICONO_DISCIPLINA = ICONO_DE_DISCIPLINA;
function ChipDeDisciplina({ day, onPatch }) {
  const { avisa } = useAviso();
  const pregunta = useConfirmacion();
  const hist = useHistorialDelEditor();
  const id = familiaDelDia(day);
  const c = contenidoDeLaSesion(day);
  const conAlgo = c.sets + c.lista + c.cadena > 0;
  /* CAMBIAR DE DISCIPLINA (Andrés, 19 nov 2026: «hazlo así»). Si la nueva se arma con otro editor y la sesión ya tiene algo, se pregunta y se
     empieza de cero; si está vacía o es el mismo editor, cambia directo. Con historial, el aviso trae «Deshacer». */
  const cambia = async (v) => {
    if (v === id) return;
    const nombre = FAMILIAS[v]?.nombre ?? 'Libre';
    const { borra, cuanto } = cambioDeDisciplina(day, id, v);
    if (borra && !await pregunta({
      titulo: `¿Cambiar a ${nombre}?`,
      detalle: `${nombre} se arma de otra forma. ${cuanto} de esta sesión se borra${cuanto.startsWith('Los ') ? 'n' : ''} y empiezas de cero.`,
      confirmar: 'Cambiar y empezar de cero', peligro: true,
    })) return;
    onPatch(parcheDelCambio(day, id, v));
    if (borra) avisa(`Ahora es ${nombre}. Empiezas de cero.`, hist ? { accion: { texto: 'Deshacer', alTocar: hist.deshacer } } : undefined);
  };
  return (
    <ListaDesplegable
      etiqueta="Disciplina de la sesión" valor={id} anchoMinimo={290} alto={440} icono={ICONO_DISCIPLINA[id]}
      onCambio={cambia}
      opciones={ORDEN_DE_FAMILIAS.map((f) => ({ valor: f, etiqueta: FAMILIAS[f].nombre, detalle: FAMILIAS[f].detalle }))}
      pie={conAlgo ? <div style={{ padding: '10px 12px 4px', fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: T.text3, lineHeight: 1.35 }}>Si eliges una que se arma de otra forma, te preguntamos antes de empezar de cero.</div> : undefined}
      colorFlecha="#9CA3AF" tamIcono={15} colorIcono="#111318" flecha={14}
      /* ACABADO (3 dic 2026): gris neutro, ya no azul, y de 112 de ancho mínimo para que el nombre empiece en el mismo lugar en todas las tarjetas.
         (Antes, 8 nov 2026: Libre en blanco y las demás en azul.) */
      estilo={{
        width: 'auto', minWidth: 112, flexShrink: 0, minHeight: 30, height: 30, padding: '0 9px', gap: 6, borderRadius: 9, border: 'none', boxShadow: 'none',
        background: '#F1F2F5', color: '#374151', fontFamily: FONT, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
      }}
    />
  );
}

/** La casilla del nombre con la Disciplina al inicio: «[🏃 Correr ▾] Series jueves».
 *  ACABADO (3 dic 2026): campo blanco de 44 con un borde de luz por dentro (`.tl-campo`), y encima DOS letreros, «Disciplina» y «Nombre de la sesión»
 *  (antes la Disciplina no tenía letrero y se confundía con la Etiqueta). `idNombre`: el del campo, para su <label>. */
function NombreConDisciplina({ day, onPatch, etiqueta, tinta, idNombre }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', marginBottom: 7 }}>
        <span style={{ ...LETRERO, color: tinta, width: 118, paddingLeft: 8, flexShrink: 0 }}>Disciplina</span>
        <label htmlFor={idNombre} style={{ ...LETRERO, color: tinta, paddingLeft: 10, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>Nombre de la sesión</label>
      </div>
      <div className="tl-campo" style={{ display: 'flex', alignItems: 'center', gap: 6, height: 44, boxSizing: 'border-box', background: 'rgba(255,255,255,0.92)', borderRadius: 12, padding: '0 0 0 6px', minWidth: 0 }}>
        <ChipDeDisciplina day={day} onPatch={onPatch} />
        <input
          id={idNombre} value={day.name || ''} onChange={(e) => onPatch({ name: e.target.value })} aria-label={etiqueta}
          style={{
            border: 'none', outline: 'none', background: 'transparent', flex: 1, minWidth: 0, height: '100%', padding: '0 12px 0 4px', boxSizing: 'border-box',
            fontFamily: FONT, fontSize: 16.5, fontWeight: 700, letterSpacing: '-0.015em', color: T.text,
          }}
        />
      </div>
    </div>
  );
}

/* Los LETREROS del encabezado (3 dic 2026): versalitas del color de la etiqueta (su tinta), no gris. */
// estilo-ok: versalitas de color aprobadas en la vista previa del encabezado (3 dic 2026)
const LETRERO = { fontFamily: FONT, fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.09em', opacity: 0.78, lineHeight: 1.2 };

/* Un botón de la barra de la sesión (Mis planes, Copiar, Limpiar, AM/PM, Eliminar sesión): texto gris sin fondo, y un fondo apenas al pasar el mouse
   (`.tl-barra-btn` en index.css). Reemplaza a `Pill` SOLO aquí: `Pill` se usa en otras partes de la app. */
function BotonDeBarra({ icon: Icon, children, onClick, danger = false }) {
  return (
    <button
      type="button" onClick={onClick} className={`tl-barra-btn${danger ? ' tl-barra-peligro' : ''} kp-accion`}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 10px', borderRadius: 9, border: 'none', cursor: 'pointer',
        background: 'transparent', color: danger ? '#C81E1E' : '#4B5563', fontFamily: FONT, fontSize: 14, fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap',
      }}
    >
      {Icon && <Icon size={16} strokeWidth={1.9} />} {children}
    </button>
  );
}

/* EL BOTÓN DE PLEGAR (3 dic 2026, acabado): un degradado del color de la etiqueta, menos saturado que la tarjeta de etiquetas (`tonosDelBoton`), con la
   flecha blanca. Sin un color que se pueda usar (un tipo propio que no es #RRGGBB), el azul de la app. La flecha GIRA 90° al abrir (240 ms); con «reducir
   movimiento», sin giro. Los colores van en variables (`--b1`, `--b2`, `--bsh`): la sombra crece al pasar el mouse (`index.css`, `.tl-plegar`). */
function BotonDePlegar({ plegada, onClick, aspecto = null }) {
  const t = tonosDelBoton(aspecto?.color) ?? { c1: '#1734C4', c2: T.accent, sh: 'rgba(23,52,196,0.45)' };
  return (
    <button
      type="button" onClick={onClick} aria-expanded={!plegada} className="tl-plegar"
      aria-label={plegada ? 'Desplegar el workout' : 'Plegar el workout'} title={plegada ? 'Desplegar' : 'Plegar'}
      style={{
        width: 40, height: 40, borderRadius: 12, flexShrink: 0, cursor: 'pointer', display: 'grid', placeItems: 'center',
        border: 'none', color: '#fff', touchAction: 'manipulation', '--b1': t.c1, '--b2': t.c2, '--bsh': t.sh,
      }}
    >
      <ChevronRight size={19} strokeWidth={2.6} className="tl-gira" style={{ transform: plegada ? 'none' : 'rotate(90deg)' }} />
    </button>
  );
}


/**
 * LA TIRA DE LA SESIÓN (3 dic 2026): la línea gris «4 ejercicios» se volvió una tira blanca que se toca, para que se note que adentro hay un workout.
 * Hace EXACTAMENTE lo mismo que `BotonDePlegar` (los dos llaman a `onPlegar`). VERSIÓN SENCILLA (acabado, 3 dic 2026): una sola línea, «Ver los N
 * ejercicios» (o tramos, o sets), sin miniaturas ni nombres; abierta, «Ocultar …»; vacía y plegada, «Agregar el primer ejercicio» (al tocarla se abre).
 */
function TiraDeLaSesion({ plegada, onPlegar, aspecto, nombreDeLaSesion, n, palabra, hayClase = false }) {
  const plural = pluralS(2, palabra).replace(/^2 /, '');
  const vacia = n === 0;
  const titulo = !plegada
    ? (vacia && hayClase ? 'Ocultar la clase' : `Ocultar ${plural}`)
    : vacia ? (hayClase ? 'Ver la clase' : `Agregar el primer ${palabra}`)
      : n === 1 ? `Ver 1 ${palabra}` : `Ver los ${n} ${plural}`;
  const etiqueta = !plegada || vacia ? titulo : `Ver los ${n} ${n === 1 ? palabra : plural} de ${nombreDeLaSesion}`;
  const cuadro = /^#[0-9a-f]{6}$/i.test(aspecto?.color || '') ? veloDe(aspecto.color, 0.14) : UI.relleno;
  return (
    <button
      type="button" onClick={onPlegar} aria-expanded={!plegada} aria-label={etiqueta} className="tl-tira"
      style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%', marginTop: 12, minHeight: 44, padding: '9px 10px 9px 14px', boxSizing: 'border-box',
        background: '#fff', border: 'none', borderRadius: 14, cursor: 'pointer', textAlign: 'left', fontFamily: FONT, color: T.text, touchAction: 'manipulation',
      }}
    >
      <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 700, color: T.text }}>{titulo}</span>
      <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: cuadro, color: aspecto?.tinta ?? T.accent }}>
        <ChevronDown size={18} strokeWidth={2.6} className="tl-gira" style={{ transform: plegada ? 'none' : 'rotate(180deg)' }} />
      </span>
    </button>
  );
}

// El turno de un workout: AM naranja, PM azul (los mismos colores que ve el atleta en sus tarjetas).
function InsigniaDeTurno({ turno }) {
  return (
    <span style={{
      fontSize: 11.5, fontWeight: 800, color: '#fff', borderRadius: 6, padding: '3px 7px', letterSpacing: 0.4, flexShrink: 0,
      background: turno === 'PM' ? T.accent : '#D97706',
    }}>
      {turno}
    </span>
  );
}

/* AM o PM es OPCIONAL: no sale solo, el coach lo pone si quiere (Andrés, 5 oct 2026: «nunca he entendido cómo funciona lo de
   AM y PM… que el coach pueda ponerlo si se le antoja»). Sin turno: «Poner AM» y «Poner PM»; con turno: cambiarlo o quitarlo. */
const opcionesDeTurno = (turno, onTurno) => (turno
  ? [
    { icon: turno === 'AM' ? Moon : Sun, texto: `Cambiar a ${turno === 'AM' ? 'PM' : 'AM'}`, onClick: () => onTurno(turno === 'AM' ? 'PM' : 'AM') },
    { icon: X, texto: 'Quitar turno', onClick: () => onTurno(null) },
  ]
  : [
    { icon: Sun, texto: 'Poner AM', onClick: () => onTurno('AM') },
    { icon: Moon, texto: 'Poner PM', onClick: () => onTurno('PM') },
  ]);

/**
 * La cabecera de un workout.
 *
 * COMPU: la de siempre, la que Andrés quiso conservar (6 oct 2026: «este estilito visual de la versión pasada siento que
 * lo perdiste: recupéralo pero no cambies nada»). Nombre y tipo con sus rótulos y el contador de sets; una raya; y debajo las
 * acciones a la vista —«Mis planes ▾», «Copiar», «Limpiar», «Eliminar sesión»— con el interruptor de vista al final y a la
 * derecha. Lo nuevo entra sin cambiar eso: el botón de plegar va antes del nombre, y en un día con 2 o más workouts también la
 * insignia AM/PM, y «AM / PM ▾» es una acción más.
 *
 * CELULAR: nombre en su renglón, y debajo [plegar] [AM/PM] [tipo ▾] [Opciones ▾] (las acciones van en una hoja de abajo; la
 * vista vive en el título del día: `vistaFuera`).
 *
 * Una acción que no se pasa no sale: así una sesión pegada al programa de otro (sin catálogo, sin copiar) reusa esta misma
 * cabecera. Con `soloLectura` el nombre y el tipo no se tocan; lo de abajo queda vivo, porque el interruptor solo cambia cómo
 * se ve. `data-cab-arrastre`: desde los botones de la cabecera también se agarra el workout para cambiarlo de lugar.
 */
function DayHeader({
  day, onPatch, onDelete, onCopy, onSaveToCatalog, onApplyCatalog, onClear, nSets, conVista = false, vistaFuera = false, soloLectura = false,
  plegable = false, plegada = false, onPlegar, turno = null, onTurno, onAgregarClase, destacarClase = false,
}) {
  const { user } = useAuth();
  const esCompu = useIsDesktop();
  const aspecto = aspectoDelTipo(day);
  // La tinta de los letreros: la del color de la etiqueta (sin un color #RRGGBB, el azul de la app).
  const tinta = aspecto.tinta ?? T.accent;
  const idDeLaSesion = useId();
  const [enFilas, eligeVista] = useEnFilas();
  // Menús abiertos, cada uno con `{ ancla }` (el botón al que se pega): «Opciones» (celular), «Mis planes ▾» y «AM / PM ▾» (compu).
  const [menu, setMenu] = useState(null);
  const [menuPlanes, setMenuPlanes] = useState(null);
  const [menuTurno, setMenuTurno] = useState(null);
  // Mis planes en la sesión (Andrés, 2 oct 2026): UN solo botón, no dos por tarjeta. Con las dos cosas posibles
  // —usar un workout guardado y guardar este día— es «Mis planes ▾» con un menú; con una sola, es esa acción directa
  // (una sesión vacía no ofrece guardar).
  const puedeUsar = !!onApplyCatalog;
  const puedeGuardar = !!onSaveToCatalog;
  const acciones = [
    ...(puedeUsar ? [{ icon: FolderOpen, texto: 'Usar workout', onClick: onApplyCatalog }] : []),
    ...(puedeGuardar ? [{ icon: Save, texto: 'Guardar workout', onClick: onSaveToCatalog }] : []),
    ...(onAgregarClase ? [{ icon: PlayCircle, texto: 'Agregar clase', onClick: onAgregarClase }] : []),
    ...(onCopy ? [{ icon: Copy, texto: 'Copiar', onClick: onCopy }] : []),
    ...(onClear ? [{ icon: Eraser, texto: 'Vaciar', onClick: onClear }] : []),
    ...(onTurno ? opcionesDeTurno(turno, onTurno) : []),
    { icon: Compass, texto: 'Ver el recorrido', onClick: pideElDelEditor },
    ...(onDelete ? [{ icon: Trash2, texto: 'Eliminar sesión', onClick: onDelete, peligro: true }] : []),
  ];
  const menus = (
    <>
      {menu && <MenuDeAcciones titulo="Sesión" ancla={menu.ancla} onClose={() => setMenu(null)} acciones={acciones} />}
      {menuPlanes && (
        <MenuDeAcciones
          titulo="Mis planes" ancla={menuPlanes.ancla} onClose={() => setMenuPlanes(null)}
          acciones={[
            { icon: FolderOpen, texto: 'Usar workout', onClick: onApplyCatalog },
            { icon: Save, texto: 'Guardar workout', onClick: onSaveToCatalog },
            ...(onAgregarClase && !destacarClase ? [{ icon: PlayCircle, texto: 'Agregar clase', onClick: onAgregarClase }] : []),
          ]}
        />
      )}
      {menuTurno && onTurno && (
        <MenuDeAcciones titulo="Turno" ancla={menuTurno.ancla} onClose={() => setMenuTurno(null)} acciones={opcionesDeTurno(turno, onTurno)} />
      )}
    </>
  );

  if (esCompu) {
    return (
      <>
        {/* Nombre y tipo: con `soloLectura` no se tocan. Lo de abajo (acciones e interruptor de vista) queda vivo: el
            interruptor solo cambia cómo se ve. */}
        {/* ACABADO (3 dic 2026): flecha, nombre (con la Disciplina adentro), Etiqueta y «N sets», alineados abajo. La Etiqueta mide 210 y «N sets» 58 SIEMPRE
            (aunque no haya sets): así, con varias sesiones una debajo de otra, todo queda en columna. */}
        <div data-cab-arrastre="" style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          {plegable && <span style={{ display: 'inline-flex', paddingBottom: 2 }}><BotonDePlegar plegada={plegada} onClick={onPlegar} aspecto={aspecto} /></span>}
          {turno && <span style={{ display: 'inline-flex', alignItems: 'center', height: 44 }}><InsigniaDeTurno turno={turno} /></span>}
          {/* 220 px de base y no `flex: 1` pelado. Con `flex: 1` la base es 0, así que el nombre nunca bajaba de renglón: se
              encogía para dejarle sitio al tipo y al contador. */}
          <div {...enLectura(soloLectura)} style={{ flex: '1 1 220px', minWidth: 0, ...(soloLectura ? APAGADO : null) }}>
            <NombreConDisciplina day={day} onPatch={onPatch} etiqueta="Nombre de la sesión" tinta={tinta} idNombre={`${idDeLaSesion}-nombre`} />
          </div>
          <div {...enLectura(soloLectura)} data-recorrido="etiqueta" style={{ flex: '0 0 210px', width: 210, minWidth: 0, ...(soloLectura ? APAGADO : null) }}>
            <div id={`${idDeLaSesion}-etiqueta`} style={{ ...LETRERO, color: tinta, paddingLeft: 12, marginBottom: 7 }}>Etiqueta</div>
            {/* Era un <select>: en el iPhone, la rueda gris del sistema. Ahora es la lista de la app, con los colores a la
                vista y con los tipos que el propio coach se haya creado. */}
            <SelectorTipoSesion day={day} onPatch={onPatch} coachId={user?.id} acabado etiquetaId={`${idDeLaSesion}-etiqueta`} />
          </div>
          <span style={{ flex: '0 0 58px', width: 58, textAlign: 'right', paddingBottom: 14, fontSize: 13, fontWeight: 600, color: T.text3, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            {nSets != null ? `${nSets} set${nSets !== 1 ? 's' : ''}` : ''}
          </span>
        </div>
        {/* La barra de botones: mismo orden; sin la raya gris de antes (3 dic 2026). */}
        <div data-cab-arrastre="" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 14, alignItems: 'center' }}>
          {puedeUsar && puedeGuardar && <span data-recorrido="mis-planes" style={{ display: 'inline-flex' }}><BotonDeBarra icon={FolderOpen} onClick={(e) => setMenuPlanes({ ancla: e.currentTarget })}>Mis planes <ChevronDown size={14} strokeWidth={1.9} /></BotonDeBarra></span>}
          {puedeUsar && !puedeGuardar && <BotonDeBarra icon={FolderOpen} onClick={() => onApplyCatalog()}>Usar workout</BotonDeBarra>}
          {!puedeUsar && puedeGuardar && <BotonDeBarra icon={Save} onClick={(e) => onSaveToCatalog(e.currentTarget)}>Guardar workout</BotonDeBarra>}
          {onAgregarClase && destacarClase && <BotonDeBarra icon={PlayCircle} onClick={() => onAgregarClase()}>Clase</BotonDeBarra>}
          {/* Sin «Mis planes ▾» (una sesión vacía no ofrece guardar), la clase no tenía dónde estar: solo salía cuando ya había un Set (auditoría p59). Va directa. */}
          {onAgregarClase && !destacarClase && !(puedeUsar && puedeGuardar) && <BotonDeBarra icon={PlayCircle} onClick={() => onAgregarClase()}>Agregar clase</BotonDeBarra>}
          {onCopy && <BotonDeBarra icon={Copy} onClick={() => onCopy()}>Copiar</BotonDeBarra>}
          {onClear && <BotonDeBarra icon={Eraser} onClick={() => onClear()}>Limpiar</BotonDeBarra>}
          {onTurno && <BotonDeBarra icon={Sun} onClick={(e) => setMenuTurno({ ancla: e.currentTarget })}>AM / PM <ChevronDown size={14} strokeWidth={1.9} /></BotonDeBarra>}
          {onDelete && <BotonDeBarra icon={Trash2} danger onClick={() => onDelete()}>Eliminar sesión</BotonDeBarra>}
          {/* Cómo se ven los ejercicios de abajo: filas o tarjetas. Al final y pegado a la derecha, como en el repertorio:
              se usa menos que las acciones de la sesión. Sin ejercicios que ver (un día de descanso) no se ofrece. */}
          {conVista && !vistaFuera && (
            <>
              <span style={{ flex: 1 }} />
              <InterruptorVista vista={enFilas ? 'lista' : 'tarjetas'} onCambio={eligeVista} acabado />
            </>
          )}
        </div>
        {menus}
      </>
    );
  }

  return (
    <>
      <div data-cab-arrastre="" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {plegable && <BotonDePlegar plegada={plegada} onClick={onPlegar} aspecto={aspecto} />}
        {turno && <InsigniaDeTurno turno={turno} />}
        {/* En el celular el nombre va primero y ocupa su renglón (con el mismo acabado y sus letreros que en la compu, 3 dic 2026). */}
        <div {...enLectura(soloLectura)} style={{ flex: '1 1 200px', flexBasis: '100%', minWidth: 0, order: -1, ...(soloLectura ? APAGADO : null) }}>
          <NombreConDisciplina day={day} onPatch={onPatch} etiqueta="Nombre del workout" tinta={tinta} idNombre={`${idDeLaSesion}-nombre`} />
        </div>
        <div {...enLectura(soloLectura)} data-recorrido="etiqueta" style={{ flex: '1 1 100px', minWidth: 100, ...(soloLectura ? APAGADO : null) }}>
          <SelectorTipoSesion day={day} onPatch={onPatch} coachId={user?.id} acabado />
        </div>
        {acciones.length > 0 && (
          <button
            type="button" className="kp-pill" aria-haspopup="menu" aria-label="Opciones del workout"
            onClick={(e) => setMenu({ ancla: e.currentTarget })}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, flexShrink: 0, marginLeft: 'auto', cursor: 'pointer',
              border: 'none', background: '#EBEDF1', color: T.text, fontFamily: FONT, fontWeight: 700,
              fontSize: 13, padding: '8px 12px', borderRadius: 999,
            }}
          >
            Opciones <ChevronDown size={14} color={T.text3} />
          </button>
        )}
        {/* Cómo se ven los ejercicios de abajo: filas o tarjetas. En el programa vive en el título del día (`vistaFuera`); en
            el editor de un workout de «Mis planes» y en las sesiones pegadas, aquí. Sin ejercicios que ver (un día de descanso) no se ofrece. */}
        {conVista && !vistaFuera && (
          <span style={{ marginLeft: acciones.length ? 4 : 'auto', display: 'inline-flex' }}>
            <InterruptorVista vista={enFilas ? 'lista' : 'tarjetas'} onCambio={eligeVista} />
          </span>
        )}
      </div>
      {menus}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Builder principal                                                    */
/* ------------------------------------------------------------------ */

/** El borde de la guía: se arrastra para ensanchar (ver `useGuiaAncha`). Una raya azul al pasar el mouse. */
function DivisorDeLaGuia({ ancho, min, max, borde }) {
  const [encima, setEncima] = useState(false);
  return (
    <div
      role="separator" aria-orientation="vertical" aria-label="Ancho de la guía" aria-valuemin={min} aria-valuemax={max} aria-valuenow={ancho}
      tabIndex={0} title="Arrastra para cambiar el ancho. Doble clic: tamaño original"
      onMouseEnter={() => setEncima(true)} onMouseLeave={() => setEncima(false)}
      {...borde}
      style={{ position: 'absolute', top: 0, bottom: 0, right: -14, width: 12, cursor: 'col-resize', touchAction: 'none', zIndex: DENTRO.pegado, outline: 'none' }}
    >
      <i style={{ position: 'absolute', left: 4.5, top: 0, bottom: 0, width: 3, borderRadius: 2, background: encima ? T.accent : 'transparent', transition: 'background-color .12s' }} />
      <i style={{ position: 'absolute', left: 4, top: '50%', width: 4, height: 40, marginTop: -20, borderRadius: 3, background: encima ? T.accent : T.borderHi, transition: 'background-color .12s' }} />
    </div>
  );
}

/** Con la guía oculta: una tira Lun–Dom arriba del día para cambiar de día sin abrirla. */
function TiraDeDias({ dias, elegido, onElegir }) {
  return (
    <div role="group" aria-label="Días de la semana" style={{
      display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, background: T.bg2, border: 'none', boxShadow: '0 1px 2px rgba(17,19,24,0.04)',
      borderRadius: 13, padding: 4, marginBottom: 14,
    }}>
      {WEEKDAYS.map((clave) => {
        const primera = dias.find((d) => d.day === clave);
        const on = clave === elegido;
        return (
          <button
            key={clave} type="button" onClick={() => onElegir(clave)} aria-label={NOMBRE_DIA[clave]} aria-pressed={on}
            style={{
              border: 'none', cursor: 'pointer', borderRadius: 9, padding: '7px 0 6px', fontFamily: FONT, fontSize: 12, fontWeight: 800,
              background: on ? T.accent : 'transparent', color: on ? '#fff' : T.text2,
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
            }}
          >
            {clave}
            <i style={{ width: 5, height: 5, borderRadius: 3, display: 'block', background: primera ? (on ? '#fff' : tipoDeSesion(primera).c) : 'transparent' }} />
          </button>
        );
      })}
    </div>
  );
}

// Lo que tapa la barra de arriba del editor (título, Guardar): el recorrido acomoda las piezas debajo.
const FRANJA_DEL_EDITOR = { arriba: 84, abajo: 16 };

export default function PlanBuilder({ athlete, planRow, onClose, onSaved, onDeleted, profesionalId = null, catalogo = null, abrirEn = null, mover = null, onAsignar = null }) {
  const esCompu = useIsDesktop();
  const pregunta = useConfirmacion();
  const { avisa, trabajando } = useAviso();
  const { user } = useAuth();
  const { t } = usePalabras();
  // «Lista o tarjetas»: en el celular el interruptor vive en el título del día.
  const [enFilas, eligeVista] = useEnFilas();
  // La guía de la compu: su ancho (se arrastra), si está oculta y Ctrl+B. Ver `useGuiaAncha`.
  const { medir: medirGuia, ...guia } = useGuiaAncha();
  /* MODO MIS PLANES (`catalogo`). El MISMO editor, sin atleta: arma o edita un programa o una rutina que
     vive en «Mis planes» (Andrés, 2 oct 2026: «el editor quiero que se vea como el que ya uso
     normalmente»). Cambia solo lo que depende del atleta: arriba va el nombre del plan, no hay «Su
     video» ni «Aquí va», la forma se elige al crear y no se cambia después (cada forma se guarda en un
     sitio distinto) y guardar va a Mis planes. `catalogo`: { item, phases, estructura } para algo que ya
     existe, o { forma, carpetaId } para algo nuevo. */
  const enCatalogo = !!catalogo;
  const [filaCatalogo, setFilaCatalogo] = useState(catalogo?.item ?? null);
  // Una rutina semanal sin ninguna sesión es un programa fantasma: se abre como nuevo (se escoge la forma).
  const isNew = enCatalogo ? !catalogo.item : (!planRow || esProgramaFantasma(planRow.data));
  /* De quién es este programa: null = el del coach principal; con id = el de un
     profesional del EQUIPO del atleta. Del profesional salen los registros del
     atleta que se miran aquí (`wr:cursor@<profesional>`) y el lugar guardado. */
  const claveProfesional = planRow?.profesional_id ?? profesionalId ?? null;
  const sufijo = claveProfesional ? `@${claveProfesional}` : '';
  const [title, setTitle] = useState(() => (enCatalogo ? (catalogo.item?.nombre || '') : (planRow?.title || t('Plan de entrenamiento'))));
  const [phases, setPhases] = useState(() => {
    if (enCatalogo) return catalogo.phases ? clone(catalogo.phases) : fasesDeLaForma(catalogo.forma);
    return planRow?.data?.phases ? clone(planRow.data.phases) : [];
  });
  /* EDITAR UNA ETIQUETA (3 dic 2026): la base ya cambió la copia en las sesiones guardadas; aquí se cambia la que está abierta, para que al guardar no
     regrese lo viejo (ver `lib/etiquetas.js`). No es un cambio del coach en este plan: no entra al historial de deshacer. */
  useEffect(() => {
    const alEditar = (e) => { if (e.detail) setPhases((ps) => reetiqueta(ps, e.detail)); };
    window.addEventListener(EVENTO_ETIQUETA, alEditar);
    return () => window.removeEventListener(EVENTO_ETIQUETA, alEditar);
  }, []);
  // La forma del plan: 'rutina' | 'semanas' | 'fases' (ver `estructuraDelPlan`).
  // De ella sale `kind`: 'weekly' para la rutina, 'periodized' para las otras.
  const [estructura, setEstructura] = useState(() => {
    if (enCatalogo) return catalogo.estructura || catalogo.forma || 'fases';
    return planRow ? estructuraDelPlan(planRow.data) : 'fases';
  });
  const kind = kindDeEstructura(estructura);
  const isWeekly = kind === 'weekly';
  /* LA FOTO Y LA CIENCIA DEL PLAN (7 oct 2026). Son del plan entero, no de una fase. `fotoPlan` es la que sale en Home cuando
     la fase de hoy no tiene la suya (y la única en una rutina o en «varias semanas», que no tienen fases que mostrar);
     `cienciaPlan`, los recuadros de «Ciencia» que el plan ya traía: desde el 26 oct 2026 no se muestran ni se editan, solo se
     conservan al guardar. La foto de cada fase vive en la fase (`image`). Se deshacen con todo lo demás. */
  const [fotoPlan, setFotoPlan] = useState(() => (enCatalogo ? (catalogo.foto || '') : (planRow?.data?.foto || '')));
  const [cienciaPlan, setCienciaPlan] = useState(() => normalizaCiencia(enCatalogo ? catalogo.ciencia : planRow?.data?.ciencia));
  const [formasAbiertas, setFormasAbiertas] = useState(false);
  /* DÓNDE ESTABA EL COACH, al refrescar la app (ver `lugar.js`): fase, semana,
     día y, en el teléfono, si tenía abierto el editor del día. Solo con un plan
     que ya existe —uno nuevo sin guardar se pierde al refrescar— y solo al
     arrancar: al abrir el editor con la app ya en uso, el coach cae donde va el
     atleta, como siempre. Lo guardado se comprueba contra el plan de ahora: si
     se borró la fase o la semana, no se usa. */
  const [restaurado] = useState(() => {
    // Si se pidió abrir en un día concreto («Editar este día»), eso manda sobre cualquier lugar guardado.
    const pedido = isNew ? null : lugarPedido(abrirEn, planRow?.data?.phases ?? []);
    if (pedido) return pedido;
    if (isNew || !athlete?.id || !esArranque()) return null;
    return lugarDelPlan(leeLugar(user?.id, `plan.${athlete.id}${sufijo}`), planRow?.data?.phases ?? []);
  });
  /* Un plan que ya existe abre SIEMPRE en la hoja, con una fase abierta. La
     lista de fases como pantalla aparte se fue el 24 sep 2026: la hoja ya las
     enseña todas. Ver `NavegadorDelPlan`. */
  const [nav, setNav] = useState(() => {
    // En Mis planes la forma ya se eligió en el Centro de creación: no hay pantalla de inicio.
    if (enCatalogo) return isNew && catalogo.forma === 'semanas' ? { level: 'wizard' } : { level: 'phase', pi: 0 };
    return isNew ? { level: 'start' } : { level: 'phase', pi: restaurado?.pi ?? 0 };
  });
  const [weekIdx, setWeekIdx] = useState(restaurado?.wi ?? 0);
  const [activeWeekday, setActiveWeekday] = useState(
    () => restaurado?.dia ?? diaParaSemana(phases[0]?.weekData?.[0], 'Lun'),
  );
  // En el teléfono la hoja y el editor del día no caben juntos: tocar un día
  // abre su editor a pantalla completa, con flecha para volver a la hoja.
  const [editandoDiaTel, setEditandoDiaTel] = useState(restaurado?.editandoDiaTel ?? false);
  // Qué menú de tres puntos está abierto: { tipo: 'plan' | 'fase' | 'semana', pi }.
  const [menu, setMenu] = useState(null);
  /* EL HISTORIAL (Ctrl/⌘+Z) y «¿hay algo sin guardar?» (ver `useHistorial`). Lo que se deshace: el título, las fases y la
     forma, la foto y la ciencia del plan; y con cada foto, dónde estaba quien edita (fase, semana, día) para volver ahí. */
  const raizRef = useRef(null);
  // Qué workouts están plegados (cosa de la pantalla, no del plan): al deshacer vuelven como estaban.
  const plegadas = usePlegadas();
  const hist = useHistorial({
    raiz: raizRef,
    leer: () => ({ title, phases, estructura, fotoPlan, cienciaPlan, lugar: { nav, wi: weekIdx, dia: activeWeekday, pl: plegadas.pl } }),
    aplicar: (foto) => {
      setTitle(foto.title);
      setPhases(foto.phases);
      setEstructura(foto.estructura);
      setFotoPlan(foto.fotoPlan ?? '');
      setCienciaPlan(foto.cienciaPlan ?? []);
      plegadas.restaura(foto.lugar.pl);
      const { nav: n, wi, dia } = foto.lugar;
      if (n.level === 'phase' && foto.phases.length) {
        const pi = Math.max(0, Math.min(n.pi, foto.phases.length - 1));
        const semanas = foto.phases[pi].weekData ?? [];
        const w = Math.max(0, Math.min(wi, semanas.length - 1));
        setNav({ level: 'phase', pi });
        setWeekIdx(w);
        setActiveWeekday(diaParaSemana(semanas[w], dia));
      } else {
        setNav(n.level === 'phase' ? { level: 'start' } : n);
      }
    },
    alCambiar: (que) => avisa(que === 'deshacer' ? 'Cambio deshecho' : 'Cambio rehecho'),
  });
  const dirty = hist.sucio;
  const avisaConDeshacer = (texto) => avisa(texto, { accion: { texto: 'Deshacer', alTocar: hist.deshacer } });
  /* Lo que ya estaba al abrir el editor viene plegado; lo que el coach agrega (una sesión nueva, la que pega, la que trae de
     «Usar workout») se ve abierto. Se llama ANTES de agregar: los workouts nuevos quedan al final de la semana, desde ahí. */
  const abreLoNuevo = (pi, wIdx, cuantas = 1) => {
    const f = phases[pi];
    const sem = f?.weekData?.[wIdx];
    if (!f || !sem) return;
    const desde = (sem.days || []).length;
    plegadas.abre(Array.from({ length: cuantas }, (_, i) => `${f.id}:${sem.num}:${desde + i}`));
  };
  /* LA PREGUNTA DE GUARDAR (Andrés, 5 oct 2026: «para todos los botones de guardar, cuando estás trabajando sobre algo que
     tiene un avance, que la app pregunte si es guardar una nueva versión o actualizar la que ya tenías»; en producción, sin
     título: solo las dos opciones). Sale pegada al botón (o como hoja de abajo en el celular):
       · «Actualizar avance» guarda encima de lo que ya estaba guardado;
       · «Guardar nuevo» abre la ventana de siempre (nombre y carpeta) y crea otra copia.
     `guardados`: lo que ya se guardó en Mis planes desde esta pantalla (el plan, una semana, un workout), para no hacer otra
     copia igual cada vez. `preguntaGuardar`: { ancla, alActualizar, alNuevo }. */
  const guardados = useRef({});
  const [preguntaGuardar, setPreguntaGuardar] = useState(null);
  const botonGuardarRef = useRef(null);
  const ctxHistorial = useMemo(() => ({ deshacer: hist.deshacer }), [hist.deshacer]);
  const [saving, setSaving] = useState(false);
  // Ya se guardó en esta sesión del editor: el botón dice "Guardado" hasta
  // que se vuelva a cambiar algo.
  const [haGuardado, setHaGuardado] = useState(false);
  const [err, setErr] = useState('');
  // El repertorio y las categorías que ve esta persona (lo comparte el editor de workouts de Mis planes).
  const {
    repertoire, setRepertoire, setCategorias, masterIdCat, categoriasVisibles,
  } = useRepertorioDelEditor();
  const [clipboard, setClipboard] = useState(null);
  const [modal, setModal] = useState(null);

  const [wizWeeks, setWizWeeks] = useState(4);
  const [wizDays, setWizDays] = useState(['Lun', 'Mié', 'Vie']);

  // Al entrar al editor de una fase, arrancar en su primera semana / primer día con sesión
  const openPhase = (pi, wi = 0) => {
    const p = phases[pi];
    const w = p?.weekData[wi];
    setWeekIdx(wi);
    setActiveWeekday(w?.days?.[0]?.day || 'Lun');
    setNav({ level: 'phase', pi });
  };

  /* DÓNDE VA EL ATLETA, marcado en la hoja del editor igual que en "Ver el
     plan": se lee su posición guardada y se calcula con `dondeVa`, la misma
     cuenta que hace su teléfono. La primera vez, además, la hoja se abre ahí:
     es lo más probable que el coach venga a tocar.

     `undefined` = todavía no llega. Distinto de `null` = llegó y no hay: sin
     esa diferencia se marcaría el primer día del plan mientras carga. */
  const [cursorAtleta, setCursorAtleta] = useState(undefined);
  // Si el coach ya se movió por la hoja, lo que llegue tarde no lo mueve. Y si
  // el editor se abrió en el lugar donde estaba antes de refrescar, tampoco:
  // ese lugar manda sobre "donde va el atleta".
  const yaNavego = useRef(!!restaurado);
  useEffect(() => {
    if (!athlete?.id || isNew) return undefined;
    let vivo = true;
    getAthleteState(athlete.id)
      .then((st) => st?.data?.[`wr:cursor${sufijo}`] ?? null, () => null)
      .then((cursor) => {
        if (!vivo) return;
        setCursorAtleta(cursor);
        if (yaNavego.current) return;
        const fs = planRow?.data?.phases ?? [];
        const aqui = dondeVa(fs, planRow?.data?.kind, cursor);
        const i = fs.findIndex((f) => f.id === aqui?.faseId);
        if (i < 0) return;
        const wi = Math.max(0, fs[i].weekData.findIndex((w) => w.num === aqui.semana));
        const semana = fs[i].weekData[wi];
        yaNavego.current = true;
        setNav({ level: 'phase', pi: i });
        setWeekIdx(wi);
        setActiveWeekday(aqui.dia != null && semana?.days?.[aqui.dia]
          ? semana.days[aqui.dia].day
          : diaParaSemana(semana, 'Lun'));
      });
    return () => { vivo = false; };
  }, [athlete?.id, isNew, planRow, sufijo]);
  /* Si el coach acaba de mover al atleta («Mover a… a esta semana»), el puntero que se leyó al abrir ya es viejo: manda el que acaba de
     guardar `mover` (auditoría p65). Sin día: tras mover, el día de hoy lo decide el calendario. */
  const aquiAtleta = useMemo(() => {
    if (cursorAtleta === undefined) return null;
    const leido = dondeVa(phases, kind, cursorAtleta);
    const nuevo = mover?.aqui;
    if (nuevo && leido && (nuevo.faseId !== leido.faseId || nuevo.semana !== leido.semana)) {
      return phases.some((f) => f.id === nuevo.faseId) ? { faseId: nuevo.faseId, semana: nuevo.semana, dia: null } : leido;
    }
    return leido;
  }, [phases, kind, cursorAtleta, mover?.aqui?.faseId, mover?.aqui?.semana]);
  /* Las fases abiertas de la guía y la semana que se ve en cada una (ver `useFasesAbiertas`). Lo que se edita
     ahora es la fase `nav.pi` y su semana `weekIdx`. */
  const faseEditada = nav.level === 'phase' ? phases[nav.pi] : null;
  const semanaEditada = faseEditada?.weekData?.[Math.max(0, Math.min(weekIdx, (faseEditada?.weekData?.length ?? 1) - 1))];
  const { abiertas, vistas, abre: abreFaseEnGuia, cierra: cierraFaseEnGuia } = useFasesAbiertas(faseEditada?.id ?? null, semanaEditada?.num);

  /* El desplazamiento. `main` es el que se desplaza, y no se desmonta al
     cambiar de la hoja al editor del día: sin esto, en el teléfono el editor
     abría a media altura, donde estaba el dedo en la hoja; y al volver, la
     hoja no regresaba al día que tocaste. */
  const mainRef = useRef(null);
  const scrollHoja = useRef(0);
  const scrollPendiente = useRef(null);
  useLayoutEffect(() => {
    if (scrollPendiente.current == null || !mainRef.current) return;
    mainRef.current.scrollTop = scrollPendiente.current;
    scrollPendiente.current = null;
  });
  const abreEditorTel = () => {
    if (!esCompu && !editandoDiaTel) scrollHoja.current = mainRef.current?.scrollTop ?? 0;
    scrollPendiente.current = 0;
    setEditandoDiaTel(true);
  };
  const vuelveALaHoja = () => {
    scrollPendiente.current = scrollHoja.current;
    setEditandoDiaTel(false);
  };
  /* LOS RECORRIDOS DEL EDITOR (9 nov 2026; rehechos el 27 dic: `lib/recorridos.js`). Aquí hay dos pantallas: la estructura («Varias semanas que avanzan», antes de crearla) y
     el editor del plan. Con el primer set sale «Sets y ejercicios», y con una sesión de cardio, el suyo. Para enseñar los sets a mano se PREPARA la pantalla: se abre el
     primer día con ejercicios y su sesión se despliega (en el teléfono, se entra a ese día). */
  const faseDelRecorrido = nav.level === 'phase' ? phases[nav.pi] : null;
  const semanaDelRecorrido = faseDelRecorrido?.weekData?.[Math.min(weekIdx, (faseDelRecorrido?.weekData?.length ?? 1) - 1)];
  const diasDelRecorrido = semanaDelRecorrido?.days ?? [];
  const conSets = (d) => sesionTieneContenido(d) && editorDeFamilia(familiaDelDia(d)) === 'sets';
  const enSets = diasDelRecorrido.some((d) => conSets(d) && (esCompu || editandoDiaTel) && d.day === activeWeekday);
  const recorridoDelEditor = useRecorridoDePantalla(
    nav.level === 'wizard' ? ['estructura'] : [
      'editor-plan',
      ...(diasDelRecorrido.some(conSets) ? ['sets'] : []),
      ...(diasDelRecorrido.some((d) => esDeLista(editorDeFamilia(familiaDelDia(d)))) ? ['editor-cardio'] : []),
    ],
    {
      activo: nav.level === 'wizard' || nav.level === 'phase' ? nav.level : false,
      pedibles: nav.level === 'wizard' ? ['estructura'] : ['editor-plan', 'sets', 'editor-cardio'],
      sinPrisa: ['sets', 'editor-cardio'], comoEditor: nav.level === 'wizard' ? 'estructura' : enSets ? 'sets' : 'editor-plan', enVentana: true,
      prepara: (id) => {
        const di = id === 'sets' ? diasDelRecorrido.findIndex(conSets) : -1;
        if (di < 0) return;
        setActiveWeekday(diasDelRecorrido[di].day);
        plegadas.abre([`${faseDelRecorrido.id}:${semanaDelRecorrido.num}:${di}`]);
        if (!esCompu) abreEditorTel();
      },
      contexto: { enCatalogo: !!catalogo },
      franja: FRANJA_DEL_EDITOR,
    },
  );

  // Dónde está el coach en este plan, para volver ahí al refrescar (ver
  // `lugar.js`). Solo con un plan que ya existe y con una fase abierta.
  useEffect(() => {
    if (isNew || !athlete?.id || nav.level !== 'phase') return;
    guardaLugar(user?.id, `plan.${athlete.id}${sufijo}`, {
      pi: nav.pi, wi: weekIdx, dia: activeWeekday, tel: editandoDiaTel,
    });
  }, [isNew, athlete?.id, user?.id, nav, weekIdx, activeWeekday, editandoDiaTel, sufijo]);

  // Y cuánto había bajado, en esta hoja o en este día (`main` es lo que se
  // desplaza, no la ventana).
  useScrollLugar(
    !isNew && athlete?.id && nav.level === 'phase'
      ? `plan.${athlete.id}${sufijo}.${nav.pi}.${weekIdx}.${activeWeekday}.${editandoDiaTel ? 'dia' : 'hoja'}`
      : null,
    true,
    mainRef,
  );

  /* Recordar DÓNDE estabas no es recordar lo que escribías: refrescar con
     cambios sin guardar los pierde. Como ahora el editor se vuelve a abrir en
     el mismo sitio, sería fácil creer que también volvieron. El navegador
     pregunta antes de dejarte ir. (En el iPhone, Safari ignora el aviso.) */
  useEffect(() => {
    if (!dirty) return undefined;
    const avisa = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', avisa);
    return () => window.removeEventListener('beforeunload', avisa);
  }, [dirty]);

  /* EL PLAN CAMBIÓ EN OTRO LADO (5 nov 2026). Andrés: «hay que salir y cerrar sesión para ver los cambios». El editor escucha en vivo ESTE plan (`plans` por su
     id) y, al volver a la pestaña o a la app, compara su `updated_at` con el que tiene en pantalla (`conocido`). Si cambió en otro lado (el conector, otro aparato):
     · sin cambios sin guardar: se recarga solo, con el aviso «Se actualizó con los cambios más recientes»;
     · con cambios sin guardar: no se toca nada y sale la franja «Este plan cambió en otro lado.» con «Ver lo nuevo» (pregunta y descarta lo suyo) y «Seguir con lo
       mío» (al guardar gana lo suyo, como antes; la franja no vuelve por ESE mismo cambio).
     Lo que guardó este aparato no cuenta (`loEscribiYo`, y el `updated_at` que devolvió el guardado pasa a ser el conocido). Mis planes no tiene `plans`: no aplica. */
  const planVivoId = !enCatalogo && planRow?.id ? planRow.id : null;
  const conocido = useRef(planRow?.updated_at ?? null);
  const descartado = useRef(null);
  const [otroLado, setOtroLado] = useState(null); // el `updated_at` de lo nuevo, mientras la franja está puesta
  const alDia = useRef({ dirty, saving, nav });
  const aplicaDeLaBase = (row) => {
    const fs = row.data?.phases ? clone(row.data.phases) : [];
    setTitle(row.title || t('Plan de entrenamiento'));
    setPhases(fs);
    setEstructura(estructuraDelPlan(row.data));
    setFotoPlan(row.data?.foto || '');
    setCienciaPlan(normalizaCiencia(row.data?.ciencia));
    // Se queda donde estaba si esa fase y esa semana siguen existiendo.
    const n = alDia.current.nav;
    if (n.level === 'phase') {
      const pi = Math.max(0, Math.min(n.pi, fs.length - 1));
      if (fs.length) {
        setNav({ level: 'phase', pi });
        setWeekIdx((w) => Math.max(0, Math.min(w, (fs[pi].weekData?.length ?? 1) - 1)));
      } else setNav({ level: 'start' });
    }
    hist.reinicia();
    conocido.current = row.updated_at;
    descartado.current = null;
    setOtroLado(null);
    yaNavego.current = true;
    onSaved?.(row);
  };
  const aplicaRef = useRef(null);
  // Lo de la última pintada, para lo que llega después (el aviso en vivo, la vuelta a la app).
  useLayoutEffect(() => { alDia.current = { dirty, saving, nav }; aplicaRef.current = aplicaDeLaBase; });
  useEffect(() => {
    if (!planVivoId) return undefined;
    let vivo = true;
    let espera = null;
    const revisa = async () => {
      if (!haySenalAhora() || alDia.current.saving) return;
      const row = await getPlanPorId(planVivoId).catch(() => null);
      if (!vivo || !row || alDia.current.saving) return;
      if (mismoInstante(row.updated_at, conocido.current) || loEscribiYo(row)) return;
      if (alDia.current.dirty) {
        if (!mismoInstante(row.updated_at, descartado.current)) setOtroLado(row.updated_at);
        return;
      }
      aplicaRef.current(row);
      avisa('Se actualizó con los cambios más recientes');
    };
    const dejaDeEscuchar = escuchaPlanes(`id=eq.${planVivoId}`, (cambio) => {
      const nueva = cambio?.new;
      if (!nueva?.id || loEscribiYo(nueva) || mismoInstante(nueva.updated_at, conocido.current)) return;
      clearTimeout(espera);
      espera = setTimeout(revisa, ESPERA_EN_VIVO_MS);
    });
    const dejaDeVigilar = alVolverALaApp(() => { revisa(); });
    return () => { vivo = false; clearTimeout(espera); dejaDeEscuchar(); dejaDeVigilar(); };
  }, [planVivoId, avisa]);
  const verLoNuevo = async () => {
    const va = await pregunta({
      titulo: '¿Ver lo nuevo?', detalle: 'Se pierden los cambios que no has guardado aquí.', confirmar: 'Sí, ver lo nuevo', cancelar: 'Seguir con lo mío', peligro: true,
    });
    if (!va) return;
    const row = await getPlanPorId(planVivoId).catch(() => null);
    if (!row) { avisa('No se pudo traer lo nuevo. Inténtalo otra vez.'); return; }
    aplicaDeLaBase(row);
    avisa('Listo: ves lo más reciente');
  };
  const seguirConLoMio = () => { descartado.current = otroLado; setOtroLado(null); };

  // Ctrl/⌘+B oculta o muestra la guía (solo en la compu).
  const alternarGuia = guia.alternar;
  useEffect(() => {
    if (!esCompu) return undefined;
    const alTeclear = (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); alternarGuia(); }
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [esCompu, alternarGuia]);
  // Lo que mide la zona que se desplaza: la guía se queda quieta a esa altura mientras el día se mueve.
  const [altoMain, setAltoMain] = useState(700);
  useEffect(() => {
    const el = mainRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const medir = () => setAltoMain(el.clientHeight);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [esCompu, nav.level]);

  const touch = (fn) => { hist.registra(); setPhases(fn); };
  const cambiaTitulo = (v) => { hist.registra(); setTitle(v); };
  const cambiaFotoPlan = (v) => { hist.registra(); setFotoPlan(v); };
  const patchPhase = (pi, patch) => touch((ps) => ps.map((p, i) => (i === pi ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p)));
  const patchWeek = (pi, wi, patch) => patchPhase(pi, (p) => ({
    weekData: p.weekData.map((w, j) => (j === wi ? { ...w, ...(typeof patch === 'function' ? patch(w) : patch) } : w)),
  }));
  const patchDay = (pi, wi, di, patch) => patchWeek(pi, wi, (w) => ({
    days: w.days.map((d, k) => (k === di ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch) } : d)),
  }));

  /* Lo que va a Mis planes de lo que hay en pantalla: una rutina semanal es una «rutina» (los días de su
     semana) y lo demás un «programa». */
  /* «Ciencia» ya no se edita ni se muestra (Andrés, 26 oct 2026: nadie la usaba). Lo que un plan ya traía se conserva tal cual al guardar,
     para no borrar nada: sin título ni texto no hay recuadro, y una fase o un plan sin ninguno no lleva el campo. */
  const cienciaParaGuardar = () => normalizaCiencia(cienciaPlan);
  const sinCienciaVacia = (f) => {
    const { ciencia: cruda, ...resto } = f;
    const limpia = normalizaCiencia(cruda);
    return limpia.length ? { ...resto, ciencia: limpia } : resto;
  };
  const fasesParaGuardar = () => conNombreDeSuFicha(normalize(phases), fichaDeLista(repertoire)).map(sinCienciaVacia);
  const datosDelCatalogo = () => {
    const lista = fasesParaGuardar();
    return estructura === 'rutina'
      ? { tipo: 'rutina', data: rutinaDePlan({ phases: lista, foto: fotoPlan, ciencia: cienciaParaGuardar() }) }
      : { tipo: 'programa', data: programaDePlan({ kind, estructura, phases: lista, foto: fotoPlan, ciencia: cienciaParaGuardar() }) };
  };
  /* Lo que se manda a Mis planes, igual que lo arman las ventanas de guardar; `notas` y `todo` son lo que se contestó la
     última vez (sin contestar, todo se incluye). */
  const datosDelPlanParaMisPlanes = (notas) => {
    const { tipo, data } = datosDelCatalogo();
    return notas === false ? sinNotas(tipo, data) : data;
  };
  const datosDeLaSemanaParaMisPlanes = (semana, notas) => {
    const data = rutinaDeSemana(semana);
    return notas === false ? sinNotas('rutina', data) : data;
  };
  const datosDelDiaParaMisPlanes = (sesion, delDia, { todo, notas } = {}) => {
    const data = workoutDeSesiones(delDia.length > 1 && todo !== false ? delDia : [sesion]);
    return notas === false ? sinNotas('workout', data) : data;
  };
  /* Guardar en Mis planes lo de esta pantalla. Si ya se guardó desde aquí, pregunta; si no, la ventana de siempre.
     `datos(previo)`: lo que se escribe al actualizar, con lo que se contestó la primera vez. */
  const guardaEnMisPlanes = (clave, ancla, { dialogo, datos }) => {
    const previo = guardados.current[clave];
    if (!previo) { setModal(dialogo); return; }
    setPreguntaGuardar({
      ancla,
      alActualizar: async () => {
        try {
          const fila = await trabajando('Actualizando…', () => actualizarItem(previo.fila, { nombre: previo.fila.nombre, data: datos(previo) }), 'Avance actualizado');
          guardados.current[clave] = { ...previo, fila };
        } catch (e) {
          setErr(e.message || 'No se pudo actualizar');
        }
      },
      alNuevo: () => setModal(dialogo),
    });
  };
  // De dónde sale lo que se guarda: «Del plan de Juan» o «Creado desde cero».
  const origenDelPlan = athlete ? `Del plan de ${athlete.full_name || athlete.username}` : 'Creado desde cero';
  // La casilla de «¿incluir mis notas?»: solo sale si hay notas que dejar fuera.
  const casillaDeNotas = (tipo, data) => (tieneNotas(tipo, data) ? [{
    clave: 'notas', etiqueta: '¿Incluir mis notas?', inicial: true,
    ayuda: 'Las notas del día y las notas sueltas dentro de las sesiones. Las indicaciones de cada ejercicio se quedan.',
  }] : []);

  async function onSave({ nuevo = false } = {}) {
    if (!title.trim()) { setErr(t('Ponle un título al plan')); return; }
    if (phases.length === 0) { setErr(t('El plan necesita al menos una fase')); return; }
    /* UNA RUTINA SIN NINGUNA SESIÓN. Borrar la única sesión de una rutina suele querer decir «ya
       no quiero esta rutina» (Andrés, 1 oct 2026, el fisio): guardarla vacía dejaba un programa
       fantasma. Si ya existía, se pregunta si quitarla; si era nueva, no tiene caso guardarla. */
    if (esProgramaFantasma({ kind, phases })) {
      if (!planRow) { setErr('Agrega al menos una sesión antes de guardar.'); return; }
      const va = await pregunta({
        titulo: 'La rutina se quedó sin sesiones',
        detalle: `Guardada así no hay nada que ${t('el atleta')} pueda hacer. ¿La quito?`,
        confirmar: 'Sí, quitarla',
        cancelar: 'Seguir editando',
        peligro: true,
      });
      if (va) await eliminarPrograma({ sinPreguntar: true });
      return;
    }
    // Lo que se está guardando es ESTE estado: si se sigue escribiendo mientras tarda, eso queda sin guardar.
    const idAlGuardar = hist.idActual();
    if (enCatalogo) {
      // Algo NUEVO (o «Guardar nuevo») pregunta primero dónde guardarlo; algo que ya existe se actualiza.
      if (!filaCatalogo || nuevo) { setModal({ type: 'guardar-catalogo' }); return; }
      setErr('');
      setSaving(true);
      try {
        const fila = await actualizarItem(filaCatalogo, { nombre: title.trim(), data: datosDelCatalogo().data });
        setFilaCatalogo(fila);
        hist.marcaGuardado(idAlGuardar);
        setHaGuardado(true);
        onSaved?.(fila);
      } catch (e) {
        setErr(e.message || 'Error al guardar');
      } finally {
        setSaving(false);
      }
      return;
    }
    setErr('');
    setSaving(true);
    try {
      const data = fasesParaGuardar();
      const row = planRow
        ? await updatePlan(planRow.id, { title: title.trim(), phases: data, kind, estructura, foto: fotoPlan, ciencia: cienciaParaGuardar() })
        : await createPlan({
          userId: athlete.id, title: title.trim(), phases: data, kind, estructura, foto: fotoPlan, ciencia: cienciaParaGuardar(),
          createdBy: user?.id, profesionalId,
        });
      hist.marcaGuardado(idAlGuardar);
      setHaGuardado(true);
      // Lo guardado es lo conocido: lo que hubiera cambiado en otro lado quedó debajo (gana lo de este editor, como siempre).
      conocido.current = row.updated_at;
      descartado.current = null;
      setOtroLado(null);
      /* Guardar NO cierra el editor: el coach se queda donde estaba para ver
         cómo quedó (Andrés, 27 sep 2026). Quien lo abrió recibe el plan
         guardado, y con él `planRow` cambia; eso vuelve a leer dónde va el
         atleta, y sin esta marca movería la hoja a su día. */
      yaNavego.current = true;
      onSaved(row);
    } catch (e) {
      setErr(e.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  }

  /* Lo que hacen los tres puntos. Son las operaciones que antes vivían en la
     lista de fases y en el modal de la semana, sacadas a funciones para que
     las usen los dos sitios sin copiarse. */
  // Las fases se mueven arrastrándolas (de un lugar al lugar `a`). La fase que se edita sigue a su contenido, no a su posición.
  const moverFaseA = (de, a) => {
    const idEditada = phases[nav.pi]?.id;
    touch((ps) => mueveEn(ps, de, a));
    const ni = mueveEn(phases, de, a).findIndex((f) => f.id === idEditada);
    if (ni >= 0) setNav({ level: 'phase', pi: ni });
  };
  const duplicarFase = (pi) => {
    touch((ps) => {
      const c = clone(ps[pi]);
      c.id = `p-${rid()}`; c.num = nextPhaseNum(ps); c.name = `${c.name} (copia)`;
      return [...ps.slice(0, pi + 1), c, ...ps.slice(pi + 1)];
    });
    // Se abre la copia: agregar algo y quedarte donde estabas se lee como que
    // no pasó nada.
    setNav({ level: 'phase', pi: pi + 1 });
    setWeekIdx(0);
  };
  const eliminarFase = async (pi) => {
    const ph = phases[pi];
    if (!ph || phases.length <= 1) return;
    // De inmediato y con «Deshacer»: equivocarse se arregla con un toque (y con Ctrl+Z).
    touch((ps) => ps.filter((_, i) => i !== pi));
    const abierta = nav.pi > pi ? nav.pi - 1 : nav.pi;
    setNav({ level: 'phase', pi: Math.max(0, Math.min(abierta, phases.length - 2)) });
    if (nav.pi === pi) setWeekIdx(0);
    avisaConDeshacer(`Se eliminó la fase «${ph.name}»`);
  };
  const agregarFase = () => {
    touch((ps) => [...ps, newPhase(nextPhaseNum(ps))]);
    setWeekIdx(0);
    setNav({ level: 'phase', pi: phases.length });
  };
  const agregarSemana = (pi) => {
    const nueva = phases[pi]?.weekData?.length ?? 0;
    patchPhase(pi, (ph) => ({ weekData: [...ph.weekData, newWeek(nextWeekNum(ph))] }));
    setNav({ level: 'phase', pi });
    setWeekIdx(nueva);
  };
  const semanaAbierta = () => Math.max(0, Math.min(weekIdx, (phases[nav.pi]?.weekData?.length ?? 1) - 1));
  /* En "varias semanas" la semana se nombra de corrido (la 4, aunque por
     dentro sea la 1 de otra fase), y "todas las semanas" son las del plan
     entero, no las de una fase que el coach no ve. */
  const deCorrido = estructura === 'semanas';
  const numeroDeSemana = (ph, wk, fallback) => (deCorrido ? (semanaGlobal(phases, ph?.id, wk?.num) ?? fallback) : (wk?.num ?? fallback));
  const nombreSemana = (ph, wk, fallback) => weekName({ ...wk, num: numeroDeSemana(ph, wk, fallback) }, fallback);
  const duplicarSemana = () => {
    const wi = semanaAbierta();
    /* La copia va AL FINAL de la fase, con el número que sigue. Antes se metía junto a la original con el número «que sigue» (1, 3, 2): las semanas quedaban en desorden, se
       guardaban así y el atleta, que avanza por posición, después de la 1 caía en la «3» (auditoría p63). Renumerar las de en medio movería los registros de lo que el atleta ya
       hizo (van por número de semana), así que se deja el orden limpio y la copia al final. */
    const nueva = (phases[nav.pi]?.weekData?.length ?? 0);
    patchPhase(nav.pi, (ph) => {
      const c = clone(ph.weekData[wi]);
      c.num = nextWeekNum(ph); // conserva el título; solo cambia el número
      return { weekData: [...ph.weekData, c] };
    });
    setWeekIdx(nueva);
    avisaConDeshacer(`Semana duplicada: la copia quedó al final de la fase (semana ${nueva + 1})`);
  };
  // Las otras semanas pierden lo que tengan y quedan igual que esta: se hace de inmediato y se avisa con «Deshacer».
  const copiarSemanaATodas = () => {
    const wi = semanaAbierta();
    if (deCorrido) {
      const dias = phases[nav.pi].weekData[wi].days;
      touch((ps) => ps.map((ph, pi) => ({
        ...ph,
        weekData: ph.weekData.map((wk, j) => (pi === nav.pi && j === wi ? wk : { ...wk, days: clone(dias) })),
      })));
    } else {
      patchPhase(nav.pi, (ph) => ({
        weekData: ph.weekData.map((wk, j) => (j === wi ? wk : { ...wk, days: clone(ph.weekData[wi].days) })),
      }));
    }
    avisaConDeshacer(deCorrido ? 'Copiada a las demás semanas del plan' : 'Copiada a las demás semanas de la fase');
  };
  const eliminarSemana = async () => {
    const ph = phases[nav.pi];
    const wi = semanaAbierta();
    const wk = ph?.weekData?.[wi];
    // En "varias semanas" se puede borrar mientras quede alguna en el plan: si
    // era la única de su fase escondida, se va la fase entera.
    const quedaOtra = deCorrido ? semanasDelPlan(phases) > 1 : ph?.weekData?.length > 1;
    if (!wk || !quedaOtra) return;
    const nombre = nombreSemana(ph, wk);
    if (ph.weekData.length <= 1) {
      const anterior = Math.max(0, nav.pi - 1);
      touch((ps) => ps.filter((_, i) => i !== nav.pi));
      setNav({ level: 'phase', pi: anterior });
      setWeekIdx(nav.pi > 0 ? (phases[anterior]?.weekData?.length ?? 1) - 1 : 0);
    } else {
      patchPhase(nav.pi, (p2) => ({ weekData: p2.weekData.filter((_, j) => j !== wi) }));
      setWeekIdx(Math.max(0, wi - 1));
    }
    avisaConDeshacer(`Se eliminó «${nombre}»`);
  };

  /* LO QUE HACE LA GUÍA (`GuiaDelEditor`). Tocar algo DENTRO de una fase —una semana, un día, sus opciones— la vuelve
     la fase que se edita; abrirla o cerrarla no cambia lo que se edita (Andrés, 5 oct 2026, maqueta aprobada). */
  const editaEn = (pi, num) => {
    yaNavego.current = true;
    const ph = phases[pi];
    const wi = Math.max(0, (ph?.weekData ?? []).findIndex((x) => x.num === num));
    const semana = ph?.weekData?.[wi];
    setNav({ level: 'phase', pi });
    setWeekIdx(wi);
    setActiveWeekday((d) => diaParaSemana(semana, d));
  };
  const volverAquiDelAtleta = () => {
    const i = aquiAtleta ? phases.findIndex((f) => f.id === aquiAtleta.faseId) : -1;
    if (i < 0) return;
    abreFaseEnGuia(phases[i].id);
    editaEn(i, aquiAtleta.semana);
    // «Ir a donde va» abre en SU día.
    const suDia = aquiAtleta.dia != null
      ? phases[i].weekData.find((x) => x.num === aquiAtleta.semana)?.days?.[aquiAtleta.dia]?.day : null;
    if (suDia) setActiveWeekday(suDia);
  };
  /* «Mover a X a esta semana» desde el editor (16 oct 2026: quien abre el editor para mover a un atleta de semana lo busca aquí). Solo si esa semana ya
     está en el plan GUARDADO: el puntero del atleta no puede apuntar a una semana que todavía no existe. */
  const semanaDeLaGuia = phases[nav.pi]?.weekData?.[weekIdx]?.num;
  const moverAqui = mover && semanaDeLaGuia != null
    && planRow?.data?.phases?.find((f) => f.id === phases[nav.pi].id)?.weekData?.some((x) => x.num === semanaDeLaGuia)
    ? { nombre: mover.nombre, alMover: () => mover.mover(phases[nav.pi].id, semanaDeLaGuia) }
    : null;
  const accionesDeLaGuia = {
    moverAqui,
    abrir: (i) => { yaNavego.current = true; abreFaseEnGuia(phases[i].id); },
    cerrar: (i) => cierraFaseEnGuia(phases[i].id),
    elegirSemana: (i, num) => editaEn(i, num),
    elegirDia: (i, num, clave) => { editaEn(i, num); setActiveWeekday(clave); abreEditorTel(); },
    nombreFase: (i, nombre) => patchPhase(i, { name: nombre }),
    colorFase: (i, color) => patchPhase(i, { color }),
    // La foto se busca por el id de la fase: subirla tarda, y para entonces la fase pudo cambiar de lugar.
    fotoFase: (id, url) => touch((ps) => ps.map((p) => {
      if (p.id !== id) return p;
      const { image: _antes, ...resto } = p;
      return url ? { ...resto, image: url } : resto;
    })),
    duplicarFase: (i) => { yaNavego.current = true; duplicarFase(i); },
    eliminarFase: (i) => { yaNavego.current = true; eliminarFase(i); },
    moverFaseA: (de, a) => { yaNavego.current = true; moverFaseA(de, a); },
    tituloSemana: (i, num, titulo) => {
      const wi = (phases[i]?.weekData ?? []).findIndex((x) => x.num === num);
      if (wi >= 0) patchWeek(i, wi, { label: titulo });
    },
    agregarSemana: (i) => { yaNavego.current = true; agregarSemana(i); },
    opcionesSemana: (i, num, ancla) => { editaEn(i, num); setMenu({ tipo: 'semana', ancla }); },
    agregarFase: () => { yaNavego.current = true; agregarFase(); },
    volverAqui: volverAquiDelAtleta,
  };

  /* ELIMINAR EL PROGRAMA ENTERO. Andrés, 1 oct 2026 (el fisio): «si quiere borrar la rutina
     que le puso, no hay una opción de eliminar». Había «Eliminar sesión», pero borrar
     la única sesión dejaba un programa vacío vivo: «editar mi programa», «ver el programa»
     en blanco. Aquí está la salida: desde los tres puntos del plan. Se puede recuperar en
     «Cambios del plan» (la base guarda la versión). */
  const eliminarPrograma = async ({ sinPreguntar = false } = {}) => {
    if (enCatalogo) {
      if (!filaCatalogo) return;
      const va = await pregunta({
        titulo: `¿Eliminar «${filaCatalogo.nombre}» de Mis planes?`,
        detalle: 'No se puede recuperar. Los atletas que ya lo recibieron lo conservan: lo que se les dio es una copia.',
        confirmar: 'Sí, eliminarlo',
        peligro: true,
      });
      if (!va) return;
      try {
        await borrarItem(filaCatalogo);
        hist.marcaGuardado();
        onDeleted?.();
      } catch (e) {
        setErr(e.message || 'No se pudo eliminar');
      }
      return;
    }
    if (!planRow) return;
    const va = sinPreguntar || await pregunta({
      titulo: `${t('¿Eliminar el plan')} "${planRow.title || ''}"?`,
      detalle: `${t('Es el plan de')} ${athlete.full_name || athlete.username}. ${t('Si te equivocas, lo recuperas en "Cambios del plan".')}`,
      confirmar: 'Sí, eliminarlo',
      peligro: true,
    });
    if (!va) return;
    try {
      await deletePlan(planRow.id);
      hist.marcaGuardado();
      onDeleted?.();
    } catch (e) {
      setErr(e.message || 'No se pudo eliminar');
    }
  };

  /* El botón «Guardar» de arriba. Un programa o una rutina de Mis planes que YA existe pregunta (actualizar o guardar otro). El
     plan de un atleta guarda directo: la base ya guarda cada versión anterior en «Cambios del plan», y un atleta solo puede
     tener un plan activo por profesional, así que «Guardar nuevo» no tendría dónde caer. */
  const pideGuardarPrincipal = (ancla) => {
    if (enCatalogo && filaCatalogo) {
      setPreguntaGuardar({ ancla, alActualizar: () => onSave(), alNuevo: () => onSave({ nuevo: true }) });
      return;
    }
    onSave();
  };
  // Ctrl/⌘+S = el botón «Guardar». Siempre le gana al «guardar página» del navegador; solo guarda si hay algo sin guardar.
  const guardarConAtajo = useRef(null);
  useLayoutEffect(() => {
    guardarConAtajo.current = () => {
      if (dirty && !saving && nav.level !== 'start' && nav.level !== 'wizard') pideGuardarPrincipal(botonGuardarRef.current);
    };
  });
  useEffect(() => {
    const alTeclear = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.isComposing || e.key.toLowerCase() !== 's') return;
      if (enVentanaFlotante(e.target, raizRef.current)) return;
      e.preventDefault();
      guardarConAtajo.current?.();
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, []);
  async function handleClose() {
    if (dirty) {
      const va = await pregunta({
        titulo: 'Tienes cambios sin guardar',
        detalle: 'Si sales ahora se pierden.',
        confirmar: 'Salir sin guardar',
        cancelar: 'Seguir aquí',
        peligro: true,
      });
      if (!va) return;
    }
    onClose();
  }

  // Rutina semanal: una sola "semana" que se repite; el coach agrega los días
  // que entrena desde los tabs Lun–Dom.
  function startWeeklyPlan() {
    const base = newPhase(1);
    base.name = 'Rutina semanal';
    base.weekData = [newWeek(1)];
    touch(() => [base]);
    setWeekIdx(0);
    setActiveWeekday('Lun');
    setNav({ level: 'phase', pi: 0 });
  }

  /* CAMBIAR LA FORMA DE UN PLAN QUE YA EXISTE. Las tres, en cualquier
     sentido. Andrés, PDF 2.0 (18 sep 2026): "acuérdate que son 3 vertientes…
     siempre debes de poder cambiarla al que quieras". Antes solo había dos
     caminos, rutina ↔ fases.

     - A rutina: una rutina es UNA semana, así que solo sobrevive la primera.
       Se pregunta con el número de semanas que se van.
     - De rutina a semanas o fases: lo escrito queda como la semana 1.
     - Entre semanas y fases NO se tocan los datos: cambia cómo se ven. Lo que
       anota el atleta y dónde va se guardan por fase y semana; juntar las
       fases se lo perdería. Si vuelves a fases, regresan como estaban.

     Como el plan no se guarda hasta tocar "Guardar", todavía se puede salir
     sin guardar. */
  async function cambiarForma(destino) {
    if (destino === estructura) return;
    if (destino === 'rutina') { await cambiaARutina(); return; }
    const desdeRutina = estructura === 'rutina';
    const semanas = semanasDelPlan(phases);
    let detalle;
    if (desdeRutina) {
      detalle = destino === 'semanas'
        ? 'Lo que ya escribiste se queda como la semana 1. Después agregas las demás con el +.'
        : 'Lo que ya escribiste se queda como la semana 1 de la fase 1. Después podrás agregar semanas y fases.';
    } else if (destino === 'semanas') {
      detalle = phases.length > 1
        ? `Las ${phases.length} fases se ven como ${semanas} semanas seguidas. No se borra nada: si vuelves a fases, regresan como estaban.`
        : 'Se ve como semanas seguidas, sin fase. No se borra nada.';
    } else {
      detalle = 'Tus semanas quedan como la fase 1. Después puedes agregar más fases. No se borra nada.';
    }
    const va = await pregunta({
      titulo: destino === 'semanas' ? '¿Pasar a varias semanas que avanzan?' : '¿Pasar a un programa por fases?',
      detalle,
      confirmar: 'Sí, cambiar',
    });
    if (!va) return;
    // Solo cambia el nombre de la fase cuando era el de la forma anterior.
    const nombreNuevo = destino === 'semanas' ? 'Mi programa' : 'Fase 1';
    const eraNombreDeForma = (n) => n === 'Rutina semanal' || n === 'Mi programa';
    touch((ps) => ps.map((ph, i) => (
      i === 0 && phases.length === 1 && eraNombreDeForma(ph.name) ? { ...ph, name: nombreNuevo } : ph
    )));
    setEstructura(destino);
    setNav({ level: 'phase', pi: 0 });
    setWeekIdx(0);
  }

  async function cambiaARutina() {
    const semanas = phases.reduce((s, ph) => s + (ph.weekData?.length || 0), 0);
    const seVan = Math.max(0, semanas - 1);
    const va = await pregunta({
      titulo: '¿Pasar a una rutina que se repite?',
      detalle: seVan > 0
        ? `Una rutina es una sola semana que vuelve cada lunes. Se queda la primera y se van las otras ${seVan}.`
        : 'Una rutina es una sola semana que vuelve cada lunes.',
      confirmar: 'Sí, cambiar',
      peligro: seVan > 0,
    });
    if (!va) return;
    const primera = phases[0]?.weekData?.[0];
    if (!primera) return;
    setEstructura('rutina');
    touch(() => [{ ...phases[0], num: 1, name: 'Rutina semanal', weekData: [{ ...primera, num: 1 }] }]);
    setWeekIdx(0);
    setNav({ level: 'phase', pi: 0 });
  }

  function generateQuickPlan() {
    const base = newPhase(1);
    base.name = 'Mi programa';
    const days = WEEKDAYS.filter((d) => wizDays.includes(d)).map((d) => newDay(d));
    base.weekData = Array.from({ length: wizWeeks }, (_, i) => ({ ...newWeek(i + 1), days: clone(days) }));
    touch(() => [base]);
    setWeekIdx(0);
    setActiveWeekday(days[0]?.day || 'Lun');
    setNav({ level: 'phase', pi: 0 });
  }

  /* Volver. En el teléfono, desde el editor de un día se vuelve a la hoja; y
     desde la hoja, se sale. Ya no hay pantalla de fases a la que subir: la
     hoja las enseña todas. */
  const goBack = () => {
    if (!esCompu && nav.level === 'phase' && editandoDiaTel) { vuelveALaHoja(); return; }
    handleClose();
  };

  /* LO DEL PROGRAMA ENTERO. La barra de arriba (compu) y el bloque de arriba de la guía (celular) —`EditorBarra` y
     `BloqueDelPrograma`— reciben lo mismo, ya resuelto aquí. */
  // «Asignar» junto a «Guardado», solo si el editor se abrió desde Mis planes (27 dic 2026).
  const conAsignar = enCatalogo && !!onAsignar && !!filaCatalogo && haGuardado && !dirty && !saving;
  const botonGuardar = nav.level !== 'start' && nav.level !== 'wizard' && (
    <>
    {conAsignar && esCompu && <BotonAsignar onClick={() => onAsignar(filaCatalogo)} />}
    <button
      ref={botonGuardarRef} type="button" data-recorrido="guardar" onClick={(ev) => pideGuardarPrincipal(ev.currentTarget)} disabled={saving || !dirty}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, padding: '11px 18px', borderRadius: 12,
        border: 'none', cursor: saving || !dirty ? 'default' : 'pointer',
        background: dirty ? T.accent : T.bg3,
        // Recién guardado, en verde: se lee como "listo", no como botón apagado.
        color: dirty ? '#fff' : (haGuardado ? KP.mint : T.text3), fontFamily: FONT, fontSize: 14, fontWeight: 800,
        boxShadow: dirty ? KP.shBtn : 'none', opacity: saving ? 0.75 : 1, flexShrink: 0,
      }}
    >
      {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
      {!dirty && haGuardado ? 'Guardado' : 'Guardar'}
    </button>
    </>
  );
  const barraNueva = esCompu && nav.level === 'phase';
  // En el celular, dentro de un día, la barra dice dónde estás: «Sem 2 · Fuerza base».
  const tituloDelCelular = isWeekly ? 'Rutina'
    : deCorrido ? `Sem ${numeroDeSemana(faseEditada, semanaEditada, weekIdx + 1)} de ${semanasDelPlan(phases)}`
      : `Sem ${semanaEditada?.num ?? weekIdx + 1} · ${faseEditada?.name || 'Fase'}`;
  // Eliminar el programa (o sacarlo de Mis planes): solo si ya existe en algún lado.
  const puedeEliminar = enCatalogo ? !!filaCatalogo : !!(planRow && onDeleted);
  const textoEliminar = enCatalogo ? 'Eliminar de Mis planes' : 'Eliminar programa';
  const programa = {
    forma: FORMAS.find((f) => f.id === estructura) ?? FORMAS[2], puedeCambiar: !enCatalogo, onCambiar: () => setFormasAbiertas(true),
    puedeGuardar: !enCatalogo && planTieneContenido(phases), textoGuardar: isWeekly ? 'Guardar rutina' : t('Guardar plan'),
    onGuardar: (ev) => guardaEnMisPlanes('plan', ev?.currentTarget, {
      dialogo: { type: 'guardar-plan' }, datos: (previo) => datosDelPlanParaMisPlanes(previo.notas),
    }),
    /* «Usar…» de Mis planes (Andrés, 6 oct 2026: «un botón para poner un plan que ya exista en mi almacén»). Una rutina semanal
       usa una rutina; un programa por fases o por semanas usa un programa (o una rutina) entero, la misma ventana de la
       pantalla de inicio. Dentro de Mis planes no sale: ahí no se arma el plan de nadie. */
    onUsar: isWeekly ? () => setModal({ type: 'tpl-week' }) : (!enCatalogo ? () => setModal({ type: 'desde-plan' }) : undefined),
    textoUsar: isWeekly ? 'Usar rutina' : 'Usar plan', iconoUsar: FolderOpen,
    tituloUsar: isWeekly ? 'Usar una rutina de Mis planes' : 'Usar un programa o una rutina de Mis planes',
    /* «Más ▾»: lo del programa que no se usa a cada rato (la foto de Home y eliminar) en UN solo botón. Andrés,
       7 oct 2026: el editor ya está saturado. «Ciencia» salió de aquí el 26 oct 2026. */
    onMas: (ancla) => setMenu({ tipo: 'mas', ancla }),
  };

  /* ---------------- render por nivel ---------------- */
  let body = null;

  if (nav.level === 'start') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560, margin: '24px auto 0' }}>
        <div style={{ fontSize: 15, color: T.text2, lineHeight: 1.55, textAlign: 'center', marginBottom: 6 }}>
          {t('¿Cómo quieres armar el plan de')} <b style={{ color: T.text }}>{athlete.full_name || athlete.username}</b>?
        </div>
        {FORMAS.map((forma) => ({
          ...forma,
          onClick: {
            rutina: () => { setEstructura('rutina'); startWeeklyPlan(); },
            semanas: () => { hist.registra(); setEstructura('semanas'); setNav({ level: 'wizard' }); },
            fases: () => { setEstructura('fases'); touch(() => [newPhase(1)]); openPhase(0); },
          }[forma.id],
        })).map((opt) => (
          <button
            key={opt.title} type="button" onClick={opt.onClick}
            style={{
              display: 'flex', gap: 14, alignItems: 'center', textAlign: 'left', cursor: 'pointer',
              background: T.bg2, border: 'none', boxShadow: '0 1px 2px rgba(17,19,24,0.04)', borderRadius: 18, padding: 18,
              fontFamily: FONT,
            }}
          >
            <span style={{ width: 46, height: 46, borderRadius: 14, background: T.accentBg, color: T.accent, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <opt.icon size={22} />
            </span>
            <span>
              <span style={{ display: 'block', fontSize: 15.5, fontWeight: 800, color: T.text }}>{opt.title}</span>
              <span style={{ display: 'block', fontSize: 13, color: T.text2, marginTop: 3, lineHeight: 1.45 }}>{t(opt.desc)}</span>
            </span>
            <ChevronRight size={18} color={T.text3} style={{ marginLeft: 'auto', flexShrink: 0 }} />
          </button>
        ))}
        <button
          type="button" onClick={() => setModal({ type: 'desde-plan' })}
          style={{
            display: 'flex', gap: 14, alignItems: 'center', textAlign: 'left', cursor: 'pointer',
            background: T.bg2, border: 'none', boxShadow: '0 1px 2px rgba(17,19,24,0.04)', borderRadius: 18, padding: 18,
            fontFamily: FONT,
          }}
        >
          <span style={{ width: 46, height: 46, borderRadius: 14, background: T.accentBg, color: T.accent, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            <FolderOpen size={22} />
          </span>
          <span>
            <span style={{ display: 'block', fontSize: 15.5, fontWeight: 800, color: T.text }}>Usar uno guardado</span>
            <span style={{ display: 'block', fontSize: 13, color: T.text2, marginTop: 3, lineHeight: 1.45 }}>
              Parte de un programa o una rutina de Mis planes y ajústalo.
            </span>
          </span>
          <ChevronRight size={18} color={T.text3} style={{ marginLeft: 'auto', flexShrink: 0 }} />
        </button>
      </div>
    );
  } else if (nav.level === 'wizard') {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 560, margin: '8px auto 0' }}>
        <div data-recorrido="wiz-semanas"><Field label="¿Cuántas semanas dura el programa?">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[2, 3, 4, 6, 8, 12].map((n) => (
              <button key={n} type="button" onClick={() => setWizWeeks(n)}
                style={{
                  width: 52, padding: '11px 0', borderRadius: 11, cursor: 'pointer',
                  border: 'none',
                  background: wizWeeks === n ? T.accentBg : UI.relleno, color: wizWeeks === n ? T.accent : T.text2,
                  fontFamily: FONT, fontSize: 14, fontWeight: 800,
                }}>
                {n}
              </button>
            ))}
          </div>
        </Field></div>
        <div data-recorrido="wiz-dias"><Field label="¿Qué días entrena?">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {WEEKDAYS.map((d) => {
              const active = wizDays.includes(d);
              return (
                <button key={d} type="button"
                  onClick={() => setWizDays((prev) => (active ? prev.filter((x) => x !== d) : [...prev, d]))}
                  style={{
                    minWidth: 52, padding: esCompu ? '11px 15px' : '11px 12px', borderRadius: 11, cursor: 'pointer',
                    border: 'none',
                    background: active ? T.accentBg : UI.relleno, color: active ? T.accent : T.text2,
                    fontFamily: FONT, fontSize: 13, fontWeight: 800,
                  }}>
                  {esCompu ? NOMBRE_DIA[d] : d}
                </button>
              );
            })}
          </div>
        </Field></div>
        <button data-recorrido="wiz-crear"
          type="button" onClick={generateQuickPlan} disabled={wizDays.length === 0}
          style={{
            padding: '14px 20px', borderRadius: 13, border: 'none', cursor: wizDays.length ? 'pointer' : 'default',
            background: T.accent, color: '#fff',
            fontFamily: FONT, fontSize: 15, fontWeight: 800, boxShadow: KP.shBtn, opacity: wizDays.length ? 1 : 0.5,
          }}
        >
          Crear estructura ({pluralS(wizWeeks, 'semana')} · {pluralS(wizDays.length, 'día')}/sem)
        </button>
        <div style={{ fontSize: 12.5, color: T.text3, textAlign: 'center', lineHeight: 1.5 }}>
          Después llenas los ejercicios de la semana 1 y los copias al resto con un botón.
        </div>
      </div>
    );
  } else if (nav.level === 'phase') {
    /* LA HOJA + EL EDITOR DEL DÍA.

       Andrés, 24 sep 2026: la hoja del programa es "mi forma favorita de ver
       cualquier plan", y "al navegar el plan de cualquier forma tendría que
       ser igual". Aquí había dos pantallas —una lista de tarjetas de fases con
       flechas, y dentro de cada fase fichas de semana y pestañas de días— y
       ninguna se parecía a la hoja.

       Ahora la hoja ES el índice del editor. Las flechas, copiar y borrar
       viven en los tres puntos de cada fase y de cada semana (aprobado con
       maqueta: "sí, hazlo así"). En la compu el día se edita a la derecha y la
       hoja no se va; en el teléfono, tocar un día abre su editor a pantalla
       completa. El editor del día no cambia. */
    const p = phases[nav.pi];
    const wIdx = p ? Math.max(0, Math.min(weekIdx, p.weekData.length - 1)) : 0;
    const w = p?.weekData?.[wIdx];
    const daysOfWeekday = (w?.days || []).map((d, di) => ({ d, di })).filter((x) => x.d.day === activeWeekday);

    /* CADA WORKOUT SE PLIEGA con su botón, también el único del día (Andrés, 6 oct 2026), y por default vienen plegados. Se
       decide UNA vez, la primera vez que se ve: con algo adentro, plegado; vacío, abierto (ahí es donde se empieza a agregar).
       Decidido, ya no cambia solo: agregarle el primer ejercicio a un workout vacío no lo pliega en medio de lo que se está
       haciendo. */
    const llavesDelDia = daysOfWeekday.map(({ di }) => `${p?.id}:${w?.num}:${di}`);
    const porDefecto = {};
    daysOfWeekday.forEach(({ d }, k) => { porDefecto[llavesDelDia[k]] = sesionTieneContenido(d); });
    // Decidir al pintar es lo que React pide para un estado que sale de otro dato, y solo la primera vez que se ve cada workout.
    if (Object.keys(porDefecto).some((c) => !(c in plegadas.pl))) plegadas.decide(porDefecto);

    /* VARIOS WORKOUTS EL MISMO DÍA (varias entradas del plan con el mismo día de la semana). Pueden llevar AM o PM si el coach
       quiere (campo `turno`), y se reordenan arrastrándolos: el de la mañana sube, el de la tarde baja. Con uno solo no hay nada
       de eso. Al reordenar, las entradas de este día se cambian entre SUS lugares de la semana: los demás días no se mueven. */
    const variosWorkouts = daysOfWeekday.length > 1;
    // Lo que el coach agrega al final de la semana (una sesión nueva, la que pega) se ve abierto: es lo que acaba de pedir.
    const agregaAlFinal = (nuevas) => {
      abreLoNuevo(nav.pi, wIdx, nuevas.length);
      patchWeek(nav.pi, wIdx, (wk) => ({ days: [...(wk.days || []), ...nuevas] }));
    };
    const moverEntrada = (de, a) => {
      plegadas.reordena(llavesDelDia, de, a);
      patchWeek(nav.pi, wIdx, (wk) => {
        const lugares = daysOfWeekday.map((x) => x.di);
        const nuevas = mueveEn(lugares.map((i) => wk.days[i]), de, a);
        const days = [...wk.days];
        lugares.forEach((i, n) => { days[i] = nuevas[n]; });
        return { days };
      });
    };
    const propiedadesDelWorkout = (d, di, k) => ({
      plegable: true,
      plegada: !!plegadas.pl[llavesDelDia[k]],
      onPlegar: () => plegadas.alterna(llavesDelDia[k]),
      ...(variosWorkouts ? {
        turno: d.turno ?? null,
        onTurno: (t) => patchDay(nav.pi, wIdx, di, { turno: t ?? undefined }),
        arrastre: propsDeArrastre({
          lista: `ses:${llavesDelDia[0]}`, etiqueta: d.name || 'Sesión', agarraDeBotonesEn: '[data-cab-arrastre]', alMover: moverEntrada,
        }),
      } : null),
    });

    const hoja = (
      <div>
        {!esCompu && (
          <BloqueDelPrograma
            titulo={title} rotuloTitulo={isWeekly ? 'Título de la rutina' : t('Título del plan')}
            onTitulo={cambiaTitulo} programa={programa}
          />
        )}
        {/* En el teléfono la lista de días es la pieza «Tu semana» del recorrido (en la compu lo es la columna de la izquierda). */}
        <div data-recorrido={esCompu ? undefined : 'guia'}>
        <GuiaDelEditor
          fases={phases} estructura={estructura} aqui={aquiAtleta}
          faseEditada={nav.pi} semanaEditada={w?.num} diaElegido={activeWeekday}
          abiertas={abiertas} vistas={vistas} colores={PALETTE} tituloDeSemana={weekSubtitle}
          acciones={accionesDeLaGuia}
        />
        </div>
      </div>
    );

    const editorDelDia = p && (
      <div>
        {/* En la compu el día no lleva título aparte («Fase 1 · Semana 1», «Lunes»): la guía —o la tira de días, con la
            guía oculta— ya dice cuál es (Andrés, 5 oct 2026). En el teléfono sí: la guía y el día son dos pantallas;
            el día se llama arriba y la barra dice «Sem N · Fase». */}
        {!esCompu && (
          <div style={{ marginBottom: 14, minWidth: 0, display: 'flex', alignItems: 'flex-end', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0, fontSize: 19, fontWeight: 800, color: T.text, letterSpacing: -0.3 }}>
              {NOMBRE_DIA[activeWeekday] || activeWeekday}
            </div>
            {daysOfWeekday.length > 0 && <InterruptorVista vista={enFilas ? 'lista' : 'tarjetas'} onCambio={eligeVista} />}
          </div>
        )}

        {!w ? (
          <div style={{ background: T.bg2, border: 'none', borderRadius: 20, padding: '40px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: T.text }}>Esta fase todavía no tiene semanas</div>
            <div style={{ marginTop: 14 }}>
              <Pill primary icon={Plus} onClick={() => agregarSemana(nav.pi)}>Agregar semana</Pill>
            </div>
          </div>
        ) : (
          <>
            {/* Sesiones del día activo */}
            {daysOfWeekday.length === 0 ? (
              <div style={{ background: T.bg2, border: 'none', borderRadius: 20, padding: '52px 24px', textAlign: 'center' }}>
                <div style={{ width: 70, height: 70, borderRadius: 22, background: T.accentBg, color: T.accent, display: 'grid', placeItems: 'center', margin: '0 auto 16px' }}>
                  <CalendarDays size={30} />
                </div>
                <div style={{ fontSize: 17, fontWeight: 800, color: T.text }}>Sin sesión el {DAY_FULL_LOWER[activeWeekday] || activeWeekday.toLowerCase()}</div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20, flexWrap: 'wrap' }}>
                  <button type="button" data-recorrido="agregar-sesion"
                    onClick={() => agregaAlFinal([newDay(activeWeekday)])}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 20px', borderRadius: 12, border: 'none', cursor: 'pointer', background: T.accent, color: '#fff', fontFamily: FONT, fontSize: 14, fontWeight: 800, boxShadow: KP.shBtn }}>
                    <Plus size={16} /> Agregar sesión
                  </button>
                  <Pill icon={FolderOpen} onClick={() => setModal({ type: 'tpl-day', payload: { di: null } })}>Usar workout</Pill>
                  {clipboard && (
                    <Pill icon={Clipboard} onClick={() => agregaAlFinal([{ ...clone(clipboard), day: activeWeekday }])}>
                      Pegar rutina
                    </Pill>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {daysOfWeekday.map(({ d, di }, k) => {
                  const alDia = (patch) => patchDay(nav.pi, wIdx, di, patch);
                  return (
                  <SessionEditor
                    key={di}
                    day={d}
                    vistaFuera={!esCompu}
                    {...propiedadesDelWorkout(d, di, k)}
                    repertoire={repertoire}
                    categorias={categoriasVisibles}
                    duenoId={user?.id}
                    masterId={masterIdCat}
                    onCategoriaCreada={(fila) => setCategorias((prev) => [...prev, fila])}
                    onCategoriaBorrada={(id) => setCategorias((prev) => prev.filter((c) => c.id !== id))}
                    atleta={athlete}
                    onEjercicioCreado={(fila) => setRepertoire((prev) => [
                      ...prev, { ...fila, isMine: true, isBase: false },
                    ])}
                    onPatch={alDia}
                    onDelete={() => {
                      patchWeek(nav.pi, wIdx, (wk) => ({ days: wk.days.filter((_, k) => k !== di) }));
                      // Los que venían después suben un lugar y se llevan lo suyo (lo plegado).
                      plegadas.quitaLugar(`${p.id}:${w.num}:`, di);
                      avisaConDeshacer(`Se eliminó «${d.name || d.day}»`);
                    }}
                    onCopy={() => { setClipboard(clone(d)); avisa(`Copiaste «${d.name || d.day}». Ve a otro día y toca «Pegar rutina».`); }}
                    onClear={() => {
                      alDia({ exercises: [], tramos: undefined, hibrido: undefined, deporte: undefined, calentamiento: undefined });
                      avisaConDeshacer('Sesión vaciada');
                    }}
                    onSaveToCatalog={sesionTieneContenido(d)
                      ? (ancla) => {
                        const delDia = daysOfWeekday.map((x) => x.d);
                        guardaEnMisPlanes(`workout:${p.id}:${w.num}:${di}`, ancla, {
                          dialogo: { type: 'guardar-dia', payload: { sesion: d, delDia, di } },
                          datos: (previo) => datosDelDiaParaMisPlanes(d, delDia, previo),
                        });
                      }
                      : undefined}
                    onApplyCatalog={() => setModal({ type: 'tpl-day', payload: { di } })}
                  />
                  );
                })}

                {/* OTRA SESIÓN EL MISMO DÍA. El plan ya lo admitía —cada sesión es
                    una entrada con su día de la semana, y puede haber dos con
                    "Lun"— pero el botón de añadir solo aparecía con el día VACÍO.
                    En cuanto el lunes tenía una sesión, no había forma de ponerle
                    la de la tarde. Probado como coach: el menú de la sesión solo
                    ofrecía copiar, y "Pegar" también vivía solo en el día vacío. */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {/* Ya no es una losa gris (3 dic 2026, «Encabezado de sesión · acabado», aprobado por Andrés): borde punteado azul muy suave.
                      (Antes, 28 sep 2026: «sin contorno punteado»; esta vista previa lo cambió a propósito.) */}
                  <button type="button"
                    onClick={() => agregaAlFinal([newDay(activeWeekday)])}
                    className="tl-agregar-sesion"
                    style={{
                      flex: '1 1 220px', height: 54, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      borderRadius: 16, border: '1.5px dashed rgba(37,69,229,.28)', /* estilo-ok: contorno punteado aprobado en la vista previa (3 dic 2026) */ cursor: 'pointer',
                      fontFamily: FONT, fontSize: 15, fontWeight: 700, color: '#2545E5', boxSizing: 'border-box',
                    }}>
                    <Plus size={16} /> Agregar otra sesión
                  </button>
                  {clipboard && (
                    <Pill icon={Clipboard} onClick={() => agregaAlFinal([{ ...clone(clipboard), day: activeWeekday }])}>
                      Pegar rutina
                    </Pill>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );

    body = esCompu ? (
      <div
        ref={medirGuia}
        style={{
          display: 'grid', gridTemplateColumns: guia.oculta ? 'minmax(0, 1fr)' : `${guia.ancho}px minmax(0, 1fr)`, columnGap: 16,
          maxWidth: 1776, margin: '0 auto', alignItems: 'start',
        }}
      >
        {/* La guía se queda quieta mientras el día de al lado se desplaza; su borde se arrastra para ensancharla. */}
        {!guia.oculta && (
          <div style={{ position: 'sticky', top: 12, height: Math.max(200, altoMain - 24), minWidth: 0 }}>
            <aside aria-label="Guía del programa" data-recorrido="guia" style={{ height: '100%', overflowY: 'auto', opacity: guia.porCerrar ? 0.4 : 1, transition: 'opacity .12s' }}>{hoja}</aside>
            <DivisorDeLaGuia ancho={guia.ancho} min={280} max={guia.tope} borde={guia.borde} />
          </div>
        )}
        <section style={{ minWidth: 0 }}>
          <div style={{ maxWidth: 1240, margin: '0 auto' }}>
            {guia.oculta && p && (
              <TiraDeDias
                dias={w?.days || []} elegido={activeWeekday}
                onElegir={(clave) => { yaNavego.current = true; setActiveWeekday(clave); }}
              />
            )}
            {editorDelDia}
          </div>
        </section>
      </div>
    ) : (
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {editandoDiaTel && editorDelDia ? editorDelDia : hoja}
      </div>
    );
  }

  const curPhase = nav.level === 'phase' ? phases[nav.pi] : null;
  const curWeekIdx = curPhase ? Math.min(weekIdx, curPhase.weekData.length - 1) : 0;

  /* Colgado del documento, no de la ficha que lo abre. En la compu la ficha
     es una card flotante con capa 900, y todo lo que va dentro queda
     encerrado en esa capa aunque pida 2400: el botón de tu cuenta (capa 1000,
     arriba a la derecha) quedaba ENCIMA de la X del editor, y tocar la X
     abría el menú de la cuenta. Visto en la prueba del 25 sep 2026. */

  return createPortal(
    <HistorialContext.Provider value={ctxHistorial}>
    <PlegadasContext.Provider value={plegadas.valor}>
    <PantallaCompleta capa="ventana" zonas="abajo" ref={raizRef} style={{ background: T.bg, fontFamily: FONT, display: 'flex', flexDirection: 'column' }}>
      {/* El color de la barra de arriba sube detrás de la hora (antes la hora quedaba encima del título y de «Guardar»). */}
      <ZonaDeLaHora fondo={barraNueva || (!esCompu && nav.level === 'phase') ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.86)'} />
      {barraNueva ? (
        <EditorBarra
          titulo={title} rotuloTitulo={isWeekly ? 'Título de la rutina' : t('Título del plan')}
          onTitulo={cambiaTitulo}
          anchoGuia={guia.ancho} guiaOculta={guia.oculta} onAlternarGuia={guia.alternar}
          onVolver={goBack} onCerrar={handleClose} programa={programa}
          derecha={(
            <>
              <BotonesDeHistorial puedeDeshacer={hist.puedeDeshacer} puedeRehacer={hist.puedeRehacer} onDeshacer={hist.deshacer} onRehacer={hist.rehacer} />
              {botonGuardar}
            </>
          )}
        />
      ) : !esCompu && nav.level === 'phase' ? (
        <BarraDelCelular
          enDia={editandoDiaTel} titulo={tituloDelCelular} onVolver={goBack} onCerrar={handleClose}
          derecha={(
            <>
              <BotonesDeHistorial celular puedeDeshacer={hist.puedeDeshacer} puedeRehacer={hist.puedeRehacer} onDeshacer={hist.deshacer} onRehacer={hist.rehacer} />
              {botonGuardar}
            </>
          )}
        />
      ) : (
      <header
        style={{
          background: 'rgba(255,255,255,0.86)', backdropFilter: 'saturate(180%) blur(16px)', WebkitBackdropFilter: 'saturate(180%) blur(16px)',
          borderBottom: `1px solid ${T.border}`, padding: '13px 18px',
          display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
        }}
      >
        <button type="button" onClick={goBack}
          style={{ width: 36, height: 36, borderRadius: 11, border: 'none', cursor: 'pointer', background: '#EBEDF1', color: T.text, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <ArrowLeft size={17} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('Estructura del plan')}</div>
          <div style={{ fontSize: 12, color: T.text2, fontWeight: 600 }}>
            {enCatalogo ? 'Mis planes' : (athlete.full_name || athlete.username)}{dirty ? ' · sin guardar' : (haGuardado ? ' · guardado' : '')}
          </div>
        </div>
        {botonGuardar}
        <button type="button" onClick={handleClose} aria-label="Cerrar"
          style={{ width: 36, height: 36, borderRadius: 11, border: 'none', cursor: 'pointer', background: '#EBEDF1', color: T.text2, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <X size={17} />
        </button>
      </header>
      )}

      {conAsignar && !esCompu && nav.level !== 'start' && nav.level !== 'wizard' && <FranjaAsignar onClick={() => onAsignar(filaCatalogo)} />}
      {otroLado && (
        <div role="status" style={{
          flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 16px',
          background: KP.amberSoft, color: T.text, fontFamily: FONT, borderBottom: `1px solid ${T.border}`,
        }}>
          <b style={{ flex: '1 1 180px', fontSize: 14.5, fontWeight: 800 }}>Este plan cambió en otro lado.</b>
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="kp-press" onClick={verLoNuevo} style={{ minHeight: 36, padding: '0 14px', borderRadius: 11, border: 'none', cursor: 'pointer', background: T.accent, color: '#fff', fontFamily: FONT, fontSize: 13.5, fontWeight: 800 }}>Ver lo nuevo</button>
            <button type="button" className="kp-press" onClick={seguirConLoMio} style={{ minHeight: 36, padding: '0 14px', borderRadius: 11, border: 'none', cursor: 'pointer', background: '#fff', color: T.text, fontFamily: FONT, fontSize: 13.5, fontWeight: 800 }}>Seguir con lo mío</button>
          </span>
        </div>
      )}

      {err && (
        <div style={{ maxWidth: 980, margin: '14px auto 0', width: 'calc(100% - 36px)', background: 'rgba(220,38,38,0.08)', color: T.danger, borderRadius: 12, padding: '11px 15px', fontWeight: 700, fontSize: 13.5 }}>
          {err}
        </div>
      )}

      <main ref={mainRef} style={{ flex: 1, overflowY: 'auto', padding: esCompu && nav.level === 'phase' ? '12px 16px 60px' : '20px 18px 60px' }}>{body}</main>

      {/* Modales */}
      {/* LOS MENÚS. Ya no hay «⋯»: cada objeto tiene su botón con nombre y su menú (Andrés, 5 oct 2026). El del
          programa vive en la barra de arriba (compu) o arriba de la guía (celular); el de la fase, en su
          encabezado; el de la semana, en su «Opciones ▾», y el de la sesión, en la sesión. */}
      {formasAbiertas && (
        <HojaFormas actual={estructura} onElegir={cambiarForma} onClose={() => setFormasAbiertas(false)} />
      )}
      {preguntaGuardar && (
        <MenuDeAcciones
          etiqueta="Guardar" ancla={preguntaGuardar.ancla} onClose={() => setPreguntaGuardar(null)}
          acciones={[
            { icon: RefreshCw, texto: 'Actualizar avance', onClick: preguntaGuardar.alActualizar },
            { icon: CopyPlus, texto: 'Guardar nuevo', onClick: preguntaGuardar.alNuevo },
          ]}
        />
      )}
      {menu?.tipo === 'mas' && (
        <MenuDeAcciones
          titulo={isWeekly ? 'Rutina' : 'Programa'} ancla={menu.ancla} onClose={() => setMenu(null)}
          acciones={[
            { icon: ImagePlus, texto: 'Foto del plan', onClick: () => setModal({ type: 'foto-plan' }) },
            { icon: Compass, texto: 'Ver el recorrido', onClick: pideElDelEditor },
            ...(puedeEliminar ? [{ icon: Trash2, texto: textoEliminar, onClick: () => eliminarPrograma(), peligro: true }] : []),
          ]}
        />
      )}
      {recorridoDelEditor.elemento}
      {menu?.tipo === 'semana' && curPhase && (() => {
        const semana = curPhase.weekData[curWeekIdx];
        const hayOtra = (deCorrido ? semanasDelPlan(phases) : curPhase.weekData.length) > 1;
        return (
          <MenuDeAcciones
            titulo={`Semana ${numeroDeSemana(curPhase, semana, curWeekIdx + 1)}`} ancla={menu.ancla} onClose={() => setMenu(null)}
            acciones={[
              { icon: CopyPlus, texto: 'Duplicar semana', onClick: duplicarSemana },
              ...(hayOtra ? [{ icon: Layers, texto: 'Copiar a todas', onClick: copiarSemanaATodas }] : []),
              { icon: FolderOpen, texto: 'Usar semana', onClick: () => setModal({ type: 'tpl-week' }) },
              ...(semanaTieneContenido(semana) ? [{
                icon: Save, texto: 'Guardar semana',
                onClick: (ancla) => guardaEnMisPlanes(`semana:${curPhase.id}:${semana.num}`, ancla, {
                  dialogo: { type: 'guardar-semana' }, datos: (previo) => datosDeLaSemanaParaMisPlanes(semana, previo.notas),
                }),
              }] : []),
              ...(hayOtra ? [{ icon: Trash2, texto: 'Eliminar semana', onClick: eliminarSemana, peligro: true }] : []),
            ]}
          />
        );
      })()}

      {/* GUARDAR EN MIS PLANES. Todo sale de la misma ventana: nombre, descripción, carpeta y, cuando hay
          notas, «¿incluir mis notas?» (se pregunta cada vez: Andrés, 2 oct 2026). */}
      {modal?.type === 'guardar-catalogo' && (() => {
        const { tipo, data } = datosDelCatalogo();
        return (
          <DialogoGuardar
            tipo={tipo} nombreInicial={title} carpetaInicial={catalogo?.carpetaId ?? null}
            onGuardar={async ({ nombre, descripcion, carpetaId }) => {
              const fila = await guardarItem({ tipo, nombre, descripcion, origen: 'Creado desde cero', carpetaId, data, userId: user?.id });
              setFilaCatalogo(fila);
              setTitle(fila.nombre);
              hist.marcaGuardado();
              setHaGuardado(true);
              onSaved?.(fila);
            }}
            onCerrar={() => setModal(null)}
          />
        );
      })()}
      {modal?.type === 'guardar-plan' && (() => {
        const { tipo, data } = datosDelCatalogo();
        return (
          <DialogoGuardar
            titulo={isWeekly ? 'Guardar rutina' : t('Guardar plan')}
            tipo={tipo} nombreInicial={title} interruptores={casillaDeNotas(tipo, data)} recordarCarpeta
            onGuardar={async ({ nombre, descripcion, carpetaId, interruptores }) => {
              const fila = await guardarItem({
                tipo, nombre, descripcion, origen: origenDelPlan, carpetaId, userId: user?.id,
                data: interruptores.notas === false ? sinNotas(tipo, data) : data,
              });
              guardados.current.plan = { fila, notas: interruptores.notas };
              avisa('Guardado en Mis planes');
            }}
            onCerrar={() => setModal(null)}
          />
        );
      })()}
      {modal?.type === 'guardar-semana' && curPhase && (() => {
        const semana = curPhase.weekData[curWeekIdx];
        const data = rutinaDeSemana(semana);
        return (
          <DialogoGuardar
            titulo="Guardar semana" tipo="rutina" recordarCarpeta
            nombreInicial={nombreSemana(curPhase, semana, curWeekIdx + 1)} interruptores={casillaDeNotas('rutina', data)}
            onGuardar={async ({ nombre, descripcion, carpetaId, interruptores }) => {
              const fila = await guardarItem({
                tipo: 'rutina', nombre, descripcion, origen: origenDelPlan, carpetaId, userId: user?.id,
                data: interruptores.notas === false ? sinNotas('rutina', data) : data,
              });
              guardados.current[`semana:${curPhase.id}:${semana.num}`] = { fila, notas: interruptores.notas };
              avisa('Guardado en Mis planes');
            }}
            onCerrar={() => setModal(null)}
          />
        );
      })()}
      {modal?.type === 'guardar-dia' && (() => {
        const { sesion, delDia } = modal.payload;
        const varias = delDia.length > 1;
        return (
          <DialogoGuardar
            titulo={claseDe(sesion) ? 'Guardar clase' : 'Guardar workout'} tipo={claseDe(sesion) ? 'clase' : 'workout'} nombreInicial={sesion.name || ''} recordarCarpeta
            interruptores={[
              ...(varias ? [{
                clave: 'todo', inicial: true,
                etiqueta: `Guardar también las otras ${delDia.length - 1} ${delDia.length === 2 ? 'sesión' : 'sesiones'} de este día`,
                ayuda: 'Se guardan juntas y se asignan juntas, como un día de doble sesión.',
              }] : []),
              ...casillaDeNotas('workout', workoutDeSesiones(varias ? delDia : [sesion])),
            ]}
            onGuardar={async ({ nombre, descripcion, carpetaId, interruptores }) => {
              const data = workoutDeSesiones(varias && interruptores.todo !== false ? delDia : [sesion]);
              const fila = await guardarItem({
                tipo: claseDe(sesion) ? 'clase' : 'workout', nombre, descripcion, origen: origenDelPlan, carpetaId, userId: user?.id,
                data: interruptores.notas === false ? sinNotas('workout', data) : data,
              });
              guardados.current[`workout:${curPhase.id}:${curPhase.weekData[curWeekIdx].num}:${modal.payload.di}`] = {
                fila, notas: interruptores.notas, todo: interruptores.todo,
              };
              avisa('Guardado en Mis planes');
            }}
            onCerrar={() => setModal(null)}
          />
        );
      })()}
      {modal?.type === 'tpl-week' && curPhase && (
        <SelectorDeMisPlanes
          tipos={['rutina']} titulo={isWeekly ? 'Usar rutina' : 'Usar semana'} onCerrar={() => setModal(null)}
          onElegir={async (item) => {
            let datos;
            try { datos = await abrirItem(item); } catch (e) { setErr(e.message || 'No se pudo abrir'); setModal(null); return; }
            const n = (datos?.days || []).length;
            if (!await pregunta({
              titulo: `¿Aplicar "${item.nombre}"?`,
              detalle: `Esta semana pierde lo que tenga y queda con ${n} día${n !== 1 ? 's' : ''}.`,
              confirmar: 'Sí, aplicarla',
            })) return;
            patchWeek(nav.pi, curWeekIdx, { days: clone(datos?.days || []) });
            setModal(null);
          }}
        />
      )}
      {modal?.type === 'tpl-day' && curPhase && (
        <SelectorDeMisPlanes
          tipos={['workout', 'clase']} titulo="Usar workout" onCerrar={() => setModal(null)}
          onElegir={async (item) => {
            const { di } = modal.payload;
            let datos;
            try { datos = await abrirItem(item); } catch (e) { setErr(e.message || 'No se pudo abrir'); setModal(null); return; }
            const nuevas = diasDeWorkout(datos, activeWeekday, item.nombre);
            if (di == null) {
              abreLoNuevo(nav.pi, curWeekIdx, nuevas.length);
              patchWeek(nav.pi, curWeekIdx, (wk) => ({ days: [...(wk.days || []), ...nuevas] }));
            } else {
              if (!await pregunta({
                titulo: `¿Aplicar "${item.nombre}"?`,
                detalle: 'Esta sesión pierde lo que tenga y queda con el workout guardado.',
                confirmar: 'Sí, aplicarla',
              })) return;
              // En el lugar de la sesión, sin moverla (lo que anota el atleta cuelga de su posición); si el workout
              // trae más sesiones, van al final del día.
              const lugar = { ...nuevas[0] };
              delete lugar.day;
              // `clase: undefined` primero: lo que traiga lo guardado la pone; si no trae, la de antes se va (esta sesión «queda con el workout guardado»).
              patchDay(nav.pi, curWeekIdx, di, { notes: undefined, clase: undefined, ...lugar });
              if (nuevas.length > 1) {
                abreLoNuevo(nav.pi, curWeekIdx, nuevas.length - 1);
                patchWeek(nav.pi, curWeekIdx, (wk) => ({ days: [...(wk.days || []), ...nuevas.slice(1)] }));
              }
            }
            setModal(null);
          }}
        />
      )}
      {modal?.type === 'foto-plan' && (
        <HojaFlotante titulo="Foto del plan" onCerrar={() => setModal(null)}>
          <CampoDeFoto valor={fotoPlan} onCambia={cambiaFotoPlan} alto={200} />
        </HojaFlotante>
      )}
      {modal?.type === 'desde-plan' && (
        <SelectorDeMisPlanes
          tipos={['programa', 'rutina']} titulo="Usar uno guardado"
          subtitulo="Parte de algo que ya guardaste y ajústalo antes de guardarlo." onCerrar={() => setModal(null)}
          onElegir={async (item) => {
            /* Con algo ya armado, esto lo REEMPLAZA: se pregunta antes (y Ctrl+Z lo recupera). Con el plan vacío —la pantalla de
               inicio— no hay nada que perder. Si dice que no, la ventana se queda abierta para elegir otro. */
            if (planTieneContenido(phases) && !(await pregunta({
              titulo: `¿Usar «${item.nombre}»?`,
              detalle: `Reemplaza el plan que tienes ahora. Con Ctrl+Z lo recuperas.${planRow ? ` Lo que ${t('el atleta')} ya anotó no se mezcla con el plan nuevo.` : ''}`,
              confirmar: 'Sí, usarlo',
              cancelar: 'Cancelar',
            }))) return;
            let datos;
            try { datos = await abrirItem(item); } catch (e) { setErr(e.message || 'No se pudo abrir'); setModal(null); return; }
            // Es una copia con fases de ids nuevos: lo que el atleta anote no se mezcla con nada anterior.
            const plan = item.tipo === 'programa' ? planDePrograma(datos) : planDeRutina(datos);
            setEstructura(plan.estructura);
            touch(() => plan.phases);
            setFotoPlan(plan.foto ?? '');
            setCienciaPlan(normalizaCiencia(plan.ciencia));
            setTitle(item.nombre);
            setWeekIdx(0);
            setActiveWeekday(diaParaSemana(plan.phases[0]?.weekData?.[0], 'Lun'));
            setNav({ level: 'phase', pi: 0 });
            setModal(null);
          }}
        />
      )}

      <style>{`
        .spin{animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
        /* !important porque los estilos van en linea y esos le ganan al CSS.
           Solo se toca el fondo: cambiar tambien el color le quitaria el rojo
           a los botones de borrar justo cuando el mouse esta encima. */
        .kp-pill,.kp-ico{transition:background .12s}
        .kp-pill:hover:not(:disabled),.kp-ico:hover:not(:disabled){background:${T.bg3} !important}
      `}</style>
    </PantallaCompleta>
    </PlegadasContext.Provider>
    </HistorialContext.Provider>,
    document.body,
  );
}
