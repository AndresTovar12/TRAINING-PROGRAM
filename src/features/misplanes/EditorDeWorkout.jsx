import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, Compass, CopyPlus, Loader2, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { useConfirmacion } from '@/components/Confirmacion';
import { useAviso } from '@/components/AvisoPasajero';
import { BotonesDeHistorial } from '@/features/admin/EditorBarra';
import { HistorialContext, enVentanaFlotante, useHistorial } from '@/lib/useHistorial';
import MenuDeAcciones from '@/features/admin/MenuDeAcciones';
import { PlegadasContext, usePlegadas } from '@/lib/usePlegadas';
import { mueveEn, propsDeArrastre } from '@/lib/arrastrar';
import { useRepertorioDelEditor } from '@/features/admin/useRepertorioDelEditor';
import { useIsWide } from '@/lib/useViewport';
import { SessionEditor, Pill } from '@/features/admin/PlanBuilder';
import { EVENTO_ETIQUETA, reetiqueta } from '@/lib/etiquetas';
import { actualizarItem, borrarItem, guardarItem } from '@/lib/misPlanes';
import { sesionesDeWorkout, workoutDeSesiones } from '@/lib/misPlanesDatos';
import { esClase as traeClase, sesionDeClase } from '@/lib/clases';
import { BotonAsignar, FranjaAsignar } from '@/features/misplanes/BotonAsignar';
import DialogoGuardar from '@/features/misplanes/DialogoGuardar';
import { campo, etiquetaChica } from '@/features/misplanes/estilos';
import { T, FONT, KP, UI } from '@/lib/theme';
import { familiaDelDia } from '@/lib/fichaDelEjercicio';
import { editorDeFamilia, esDeLista } from '@/lib/editorDeLaSesion';
import { pideElDelEditor } from '@/lib/recorridosEstado';
import { useRecorridoDePantalla } from '@/lib/useRecorridoDePantalla';
import PantallaCompleta, { ZonaDeLaHora } from '@/components/PantallaCompleta';

const clone = (o) => structuredClone(o);
// Lo que tapa la barra de arriba (título, Guardar): el recorrido acomoda las piezas debajo.
const FRANJA_DEL_RECORRIDO = { arriba: 72, abajo: 16 };
const sesionNueva = () => ({ day: 'Lun', name: 'Sesión', cat: 'gym', exercises: [] });

/**
 * El editor de un WORKOUT de Mis planes: el mismo panel del día que se usa dentro del plan de un atleta
 * (nombre y tipo de la sesión, sets, ejercicios, vista de tarjetas o lista), sin atleta ni plan alrededor
 * (Andrés, 2 oct 2026: «el editor quiero que se vea como el que ya uso normalmente»). Un workout puede traer
 * más de una sesión —mañana y tarde— con «Agregar otra sesión», igual que un día del plan.
 *
 * `catalogo`: { item, data } para uno que ya existe, o { carpetaId } para uno nuevo. Guardar un workout
 * nuevo pregunta primero nombre, descripción y carpeta; después solo actualiza.
 *
 * UNA CLASE (`catalogo.esClase`, o un item que ya lo es) se arma aquí mismo: es un workout cuya primera sesión trae el video de la clase (ver `lib/clases.js`).
 * Mientras no tiene video, la primera sesión enseña las acciones a la vista —subir, pegar liga— porque es lo único que hay que hacer; sin video no se guarda.
 */
export default function EditorDeWorkout({ catalogo, onClose, onSaved, onDeleted, onAsignar }) {
  const { user } = useAuth();
  const { t } = usePalabras();
  const esAncha = useIsWide();
  const pregunta = useConfirmacion();
  const { avisa } = useAviso();
  const {
    repertoire, setRepertoire, setCategorias, masterIdCat, categoriasVisibles,
  } = useRepertorioDelEditor();
  const esClase = !!catalogo.esClase || catalogo.item?.tipo === 'clase';
  const [fila, setFila] = useState(catalogo.item ?? null);
  const [titulo, setTitulo] = useState(catalogo.item?.nombre ?? '');
  // El día de la semana no se guarda en un workout: aquí es solo un relleno que el editor del día pide.
  const [sesiones, setSesiones] = useState(() => (catalogo.data
    ? sesionesDeWorkout(catalogo.data).map((s) => ({ ...clone(s), day: 'Lun' }))
    : [esClase ? sesionDeClase() : { ...sesionNueva(), ...(catalogo.disciplina ? { disciplina: catalogo.disciplina } : null) }]));
  // EDITAR UNA ETIQUETA (3 dic 2026): las sesiones abiertas reciben la copia nueva, igual que las guardadas (ver `lib/etiquetas.js`).
  useEffect(() => {
    const alEditar = (e) => { if (e.detail) setSesiones((ss) => reetiqueta(ss, e.detail)); };
    window.addEventListener(EVENTO_ETIQUETA, alEditar);
    return () => window.removeEventListener(EVENTO_ETIQUETA, alEditar);
  }, []);
  // El mismo ancho que el día de un plan (Andrés, 19 nov: «usar esas proporciones para todas las opciones del editor»), en cualquier disciplina.
  const anchoDelWorkout = 1240;
  const [guardando, setGuardando] = useState(false);
  const [haGuardado, setHaGuardado] = useState(false);
  const [error, setError] = useState('');
  const [dialogo, setDialogo] = useState(false);
  /* LOS RECORRIDOS DE ESTA PANTALLA (10 nov 2026; rehechos el 27 dic: `lib/recorridos.js`): el del editor al crear un workout o una clase; «Sets y ejercicios» con el primer
     set; el de cardio al elegir una disciplina de cardio. Se vuelven a ver con la brújula de arriba. */
  const conSets = sesiones.some((s) => (s.exercises ?? []).length > 0);
  const conCardio = sesiones.some((s) => esDeLista(editorDeFamilia(familiaDelDia(s))));
  const recorrido = useRecorridoDePantalla(
    [...(catalogo.item ? [] : ['editor-workout']), ...(conSets ? ['sets'] : []), ...(conCardio ? ['editor-cardio'] : [])],
    {
      pedibles: ['editor-workout', 'sets', 'editor-cardio'], sinPrisa: ['sets', 'editor-cardio'], enVentana: true,
      comoEditor: conCardio ? 'editor-cardio' : conSets ? 'sets' : 'editor-workout',
      contexto: { enCatalogo: true, esClase }, franja: FRANJA_DEL_RECORRIDO,
    },
  );

  /* El historial (Ctrl/⌘+Z) y «¿hay algo sin guardar?», como en el editor del plan (ver `useHistorial`). */
  const raizRef = useRef(null);
  // Qué sesiones están plegadas (cosa de la pantalla): al deshacer vuelven como estaban.
  const plegadas = usePlegadas();
  const hist = useHistorial({
    raiz: raizRef,
    leer: () => ({ titulo, sesiones, lugar: { pl: plegadas.pl } }),
    aplicar: (foto) => { setTitulo(foto.titulo); setSesiones(foto.sesiones); plegadas.restaura(foto.lugar.pl); },
    alCambiar: (que) => avisa(que === 'deshacer' ? 'Cambio deshecho' : 'Cambio rehecho'),
  });
  const dirty = hist.sucio;
  const conAsignar = !!onAsignar && !!fila && haGuardado && !dirty && !guardando; // «Asignar» junto a «Guardado» (27 dic 2026)
  const ctxHistorial = useMemo(() => ({ deshacer: hist.deshacer }), [hist.deshacer]);
  // La pregunta de guardar (ver PlanBuilder): un workout que YA existe pregunta si se actualiza o se guarda otro: { ancla, … }.
  const [preguntaGuardar, setPreguntaGuardar] = useState(null);
  const botonGuardarRef = useRef(null);

  const cambia = (fn) => { hist.registra(); setSesiones(fn); };
  const cambiaTitulo = (v) => { hist.registra(); setTitulo(v); };
  const parchea = (i, patch) => cambia((prev) => prev.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  async function guardar() {
    if (!titulo.trim()) { setError(esClase ? 'Ponle un nombre a la clase' : 'Ponle un nombre al workout'); return; }
    if (esClase && !sesiones.some(traeClase)) { setError('Sube el video de la clase para guardarla'); return; }
    // Algo nuevo pregunta primero dónde guardarlo.
    if (!fila) { setDialogo(true); return; }
    // Lo que se guarda es ESTE estado: si se sigue escribiendo mientras tarda, eso queda sin guardar.
    const idAlGuardar = hist.idActual();
    setError('');
    setGuardando(true);
    try {
      const actualizada = await actualizarItem(fila, { nombre: titulo.trim(), data: workoutDeSesiones(sesiones) });
      setFila(actualizada);
      hist.marcaGuardado(idAlGuardar);
      setHaGuardado(true);
      onSaved?.(actualizada);
    } catch (e) {
      setError(e.message || 'Error al guardar');
    } finally {
      setGuardando(false);
    }
  }

  const pideGuardar = (ancla) => {
    if (fila) {
      setPreguntaGuardar({ ancla, alActualizar: () => guardar(), alNuevo: () => setDialogo(true) });
      return;
    }
    guardar();
  };
  // Ctrl/⌘+S = el botón «Guardar» (solo con algo sin guardar).
  const guardarConAtajo = useRef(null);
  useLayoutEffect(() => {
    guardarConAtajo.current = () => { if (dirty && !guardando) pideGuardar(botonGuardarRef.current); };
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

  async function cerrar() {
    if (dirty) {
      const va = await pregunta({
        titulo: 'Tienes cambios sin guardar', detalle: 'Si sales ahora se pierden.',
        confirmar: 'Salir sin guardar', cancelar: 'Seguir aquí', peligro: true,
      });
      if (!va) return;
    }
    onClose();
  }

  async function eliminar() {
    if (!fila) return;
    const va = await pregunta({
      titulo: `¿Eliminar «${fila.nombre}» de Mis planes?`,
      detalle: t('No se puede recuperar. Los atletas que ya lo recibieron lo conservan: lo que se les dio es una copia.'),
      confirmar: 'Sí, eliminarlo', peligro: true,
    });
    if (!va) return;
    try {
      await borrarItem(fila);
      hist.marcaGuardado();
      onDeleted?.();
    } catch (e) {
      setError(e.message || 'No se pudo eliminar');
    }
  }

  /* Varias sesiones en un workout (mañana y tarde): cada una se pliega, puede llevar AM o PM si el coach quiere y se
     reordenan arrastrándolas, igual que en un día del plan. */
  const variasSesiones = sesiones.length > 1;
  const llaves = sesiones.map((_, k) => `w:${k}`);
  const moverSesion = (de, a) => { plegadas.reordena(llaves, de, a); cambia((prev) => mueveEn(prev, de, a)); };
  const propiedadesDeLaSesion = (s, i) => ({
    ...(variasSesiones ? {
      plegable: true,
      plegada: !!plegadas.pl[llaves[i]],
      onPlegar: () => plegadas.alterna(llaves[i]),
      turno: s.turno ?? null,
      onTurno: (t) => parchea(i, { turno: t ?? undefined }),
      arrastre: propsDeArrastre({ lista: 'workout:sesiones', etiqueta: s.name || 'Sesión', agarraDeBotonesEn: '[data-cab-arrastre]', alMover: moverSesion }),
    } : null),
  });

  // De inmediato y con «Deshacer»: equivocarse se arregla con un toque (y con Ctrl+Z).
  const quitarSesion = (i) => {
    const nombre = sesiones[i].name || i + 1;
    cambia((prev) => prev.filter((_, k) => k !== i));
    avisa(`Se quitó la sesión «${nombre}»`, { accion: { texto: 'Deshacer', alTocar: hist.deshacer } });
  };

  return createPortal(
    <HistorialContext.Provider value={ctxHistorial}>
    <PlegadasContext.Provider value={plegadas.valor}>
    <PantallaCompleta capa="ventana" zonas="abajo" ref={raizRef} style={{ background: T.bg, fontFamily: FONT, display: 'flex', flexDirection: 'column' }}>
      {/* El color del encabezado sube detrás de la hora (antes la hora quedaba encima de «Workout»). */}
      <ZonaDeLaHora fondo="rgba(255,255,255,0.86)" />
      <header
        style={{
          background: 'rgba(255,255,255,0.86)', backdropFilter: 'saturate(180%) blur(16px)', WebkitBackdropFilter: 'saturate(180%) blur(16px)', borderBottom: `1px solid ${T.border}`,
          padding: esAncha ? '13px 18px' : '13px 12px', display: 'flex', alignItems: 'center', gap: esAncha ? 12 : 8, flexShrink: 0,
        }}
      >
        <button
          type="button" onClick={cerrar} aria-label="Volver"
          style={{ width: 36, height: 36, borderRadius: 11, border: 'none', cursor: 'pointer', background: UI.relleno, color: T.text, display: 'grid', placeItems: 'center', flexShrink: 0 }}
        >
          <ArrowLeft size={17} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Arriba va el nombre del workout (o «Workout nuevo» mientras no tiene); abajo, qué es y dónde vive. */}
          <div style={{ fontSize: 15, fontWeight: 800, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {titulo.trim() || (esClase ? 'Clase nueva' : 'Workout nuevo')}
          </div>
          <div style={{ fontSize: 12, color: T.text2, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {esClase ? 'Clase' : 'Workout'} · Mis planes{dirty ? ' · sin guardar' : (haGuardado ? ' · guardado' : '')}
          </div>
        </div>
        <BotonesDeHistorial
          celular={!esAncha} puedeDeshacer={hist.puedeDeshacer} puedeRehacer={hist.puedeRehacer}
          onDeshacer={hist.deshacer} onRehacer={hist.rehacer}
        />
        <button
          type="button" onClick={pideElDelEditor} aria-label="Ver el recorrido" title="Ver el recorrido"
          style={{ width: 36, height: 36, borderRadius: 11, border: 'none', cursor: 'pointer', background: UI.relleno, color: T.text2, display: 'grid', placeItems: 'center', flexShrink: 0 }}
        >
          <Compass size={17} />
        </button>
        {conAsignar && esAncha && <BotonAsignar onClick={() => onAsignar(fila)} />}
        <button
          ref={botonGuardarRef} type="button" data-recorrido="guardar" onClick={(ev) => pideGuardar(ev.currentTarget)} disabled={guardando || (!dirty && !!fila)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, padding: esAncha ? '11px 18px' : '11px 13px', borderRadius: 12, border: 'none',
            cursor: guardando || (!dirty && fila) ? 'default' : 'pointer',
            background: dirty || !fila ? T.accent : T.bg3,
            color: dirty || !fila ? '#fff' : (haGuardado ? KP.mint : T.text3), fontFamily: FONT, fontSize: 14, fontWeight: 800,
            boxShadow: dirty || !fila ? KP.shBtn : 'none', opacity: guardando ? 0.75 : 1, flexShrink: 0,
          }}
        >
          {guardando ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
          {!dirty && haGuardado ? 'Guardado' : 'Guardar'}
        </button>
        <button
          type="button" onClick={cerrar} aria-label="Cerrar"
          style={{ width: 36, height: 36, borderRadius: 11, border: 'none', cursor: 'pointer', background: UI.relleno, color: T.text2, display: 'grid', placeItems: 'center', flexShrink: 0 }}
        >
          <X size={17} />
        </button>
      </header>
      {conAsignar && !esAncha && <FranjaAsignar onClick={() => onAsignar(fila)} />}

      {error && (
        <div style={{ maxWidth: anchoDelWorkout, margin: '14px auto 0', width: 'calc(100% - 36px)', background: 'rgba(220,38,38,0.08)', color: T.danger, borderRadius: 12, padding: '11px 15px', fontWeight: 700, fontSize: 13.5 }}>
          {error}
        </div>
      )}

      <main style={{ flex: 1, overflowY: 'auto', padding: '20px 18px 60px' }}>
        {/* El Workout y la Clase usan el mismo ancho que el día de un plan (1,240 px), en cualquier disciplina
            (Andrés, 18 y 19 nov: «las proporciones están hechas para teléfono»; «usarlas para todas las opciones del editor»). */}
        <div style={{ maxWidth: anchoDelWorkout, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <label data-recorrido="nombre-workout" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={etiquetaChica}>{esClase ? 'Nombre de la clase' : 'Nombre del workout'}</span>
            <input
              value={titulo} onChange={(e) => cambiaTitulo(e.target.value)}
              style={campo}
            />
          </label>

          {sesiones.map((s, i) => (
            <SessionEditor
              key={i}
              day={s}
              {...propiedadesDeLaSesion(s, i)}
              repertoire={repertoire}
              categorias={categoriasVisibles}
              duenoId={user?.id}
              masterId={masterIdCat}
              onCategoriaCreada={(f) => setCategorias((prev) => [...prev, f])}
              onCategoriaBorrada={(id) => setCategorias((prev) => prev.filter((c) => c.id !== id))}
              onEjercicioCreado={(f) => setRepertoire((prev) => [...prev, { ...f, isMine: true, isBase: false }])}
              onPatch={(patch) => parchea(i, patch)}
              onDelete={sesiones.length > 1 ? () => quitarSesion(i) : undefined}
              claseObligatoria={esClase && i === 0 && !sesiones.some(traeClase)}
            />
          ))}

          {/* Sin contorno punteado (Andrés, 28 sep 2026): blanco, borde sólido y azul. */}
          <button
            type="button" data-recorrido="otra-sesion" onClick={() => cambia((prev) => [...prev, sesionNueva()])} className="kp-press"
            style={{
              minHeight: 46, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14,
              border: 'none', background: T.bg2, cursor: 'pointer', boxShadow: KP.shCard,
              fontFamily: FONT, fontSize: 14, fontWeight: 800, color: T.accent,
            }}
          >
            <Plus size={16} /> Agregar otra sesión
          </button>

          {fila && (
            <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
              <Pill icon={Trash2} danger onClick={eliminar}>Eliminar de Mis planes</Pill>
            </div>
          )}
        </div>
      </main>

      {preguntaGuardar && (
        <MenuDeAcciones
          etiqueta="Guardar" ancla={preguntaGuardar.ancla} onClose={() => setPreguntaGuardar(null)}
          acciones={[
            { icon: RefreshCw, texto: 'Actualizar avance', onClick: preguntaGuardar.alActualizar },
            { icon: CopyPlus, texto: 'Guardar nuevo', onClick: preguntaGuardar.alNuevo },
          ]}
        />
      )}

      {dialogo && (
        <DialogoGuardar
          tipo={esClase ? 'clase' : 'workout'} nombreInicial={titulo} carpetaInicial={catalogo.carpetaId ?? null}
          onGuardar={async ({ nombre, descripcion, carpetaId }) => {
            const creada = await guardarItem({
              tipo: esClase ? 'clase' : 'workout', nombre, descripcion, origen: 'Creado desde cero', carpetaId,
              data: workoutDeSesiones(sesiones), userId: user?.id,
            });
            setFila(creada);
            setTitulo(creada.nombre);
            hist.marcaGuardado();
            setHaGuardado(true);
            onSaved?.(creada);
          }}
          onCerrar={() => setDialogo(false)}
        />
      )}

      <style>{`
        .spin{animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
        .kp-pill,.kp-ico{transition:background .12s}
        .kp-pill:hover:not(:disabled),.kp-ico:hover:not(:disabled){background:${T.bg3} !important}
      `}</style>
      {recorrido.elemento}
    </PantallaCompleta>
    </PlegadasContext.Provider>
    </HistorialContext.Provider>,
    document.body,
  );
}
