import { useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Plus, Timer, Trash2 } from 'lucide-react';
import ListaDesplegable from '@/components/ListaDesplegable';
import { usePalabras } from '@/contexts/PalabrasContext';
import { useConfirmacion } from '@/components/Confirmacion';
import { useIsDesktop } from '@/lib/useViewport';
import Ventana from '@/features/misplanes/Ventana';
import { IconBtn, Pill, Contador } from '@/features/admin/piezas';
import {
  FORMATOS, IDS_DE_FORMATOS, ANOTA, formatoNuevo, comoPersonalizado, vistaDe, nombreDeFormato, limpiaFormato,
  segundosTotales, expande, pasoDeEscala, textoDeTiempo,
} from '@/lib/formatos';
import { perderiaCardio, perderiaLapsos, perderiaVueltas } from '@/lib/lapsos';
import { T, FONT, UI, KP, letraDeCampo } from '@/lib/theme';
import { ChipDeDescanso } from '@/features/admin/DescansoEntreSets';
import { useSesionDelEditor } from '@/features/admin/sesionDelEditor';
import { FAMILIAS } from '@/lib/fichaDelEjercicio';

/**
 * El formato de un Set en el editor: AMRAP, EMOM, Tabata, Fartlek… (ver `lib/formatos.js`).
 *
 * CÓMO SE METE SIN SATURAR EL EDITOR. Andrés, 5 oct 2026: «cómo vamos a meterle esa función al
 * editor que ya tenemos, para seguir con la línea de que sea intuitivo pero no se sature
 * visualmente». Se aprobó una maqueta con una regla: el formato REEMPLAZA el «Se repite N veces»,
 * no se suma a él.
 *
 *   · Un Set normal queda casi igual: «Se repite» lleva una flechita ▾, igual que el «REPS ▾» de
 *     los ejercicios. Al tocarla sale la lista de formatos. No hay ningún botón nuevo.
 *   · Con un formato elegido, una pastilla con su nombre ocupa el lugar de «Se repite N veces» y
 *     debajo sale UNA franja con sus números (los mismos − y + del editor).
 *   · Lo secundario —qué anota el atleta, si los ejercicios se turnan— está en «Más ▾».
 *   · «Lapsos personalizados» (8 oct 2026) es el último de la lista y NO lleva reloj de Set: cada ejercicio abre sus
 *     lapsos (cuánto · carga · descanso) dentro de su propia tarjeta. Reemplaza al viejo «Personalizado» de tramos, que ya
 *     no se puede crear; uno que ya existía en un plan se sigue viendo y editando (su ventana de tramos).
 *   · Ya no hay aviso de una vez: lo explica el recorrido del editor (lib/recorridoDelEditor.js, 9 nov 2026).
 *
 * LAS SERIES DE UN SET (Andrés, 6 oct 2026): el número de «Se repite N veces» se puede teclear —«12», o un rango como
 * «4-6»— y la lista trae «Sin series» para lo que no se repite (un calentamiento, unos drills). Es lo que su plan trae
 * y antes solo cabía en la casilla «Series» del editor de los días dobles. Ver `lib/setsDeUnaSesion.js`.
 */


// Los ejercicios que se repiten en cada Set de la vista: lo que decide si «Se turnan» tiene sentido.
const hayQueTurnar = (nEjercicios) => nEjercicios >= 2;

/* El botón de la lista de formatos. Primero iba sin caja, con el tamaño de una frase (como el «REPS ▾»), y
   Andrés, 5 oct 2026, dijo que «el botón casi no se ve»: nadie lo encontraba. Ahora es un botón de los suyos
   —blanco, borde sólido, azul—. SIN reloj: «Se repite» son las series de siempre, y el reloj se queda para lo
   que sí lo lleva (él mismo, horas después: «ahí no quiero que tenga un reloj, pero en las demás opciones sí»).
   Con un formato elegido es la pastilla azul, con su relojito. */
const ESTILO_SIN_FORMATO = {
  width: 'auto', border: 'none', background: KP.blueSoft, minHeight: 30, gap: 6, borderRadius: 999,
  padding: '0 11px', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, color: T.accent,
};
const ESTILO_CON_FORMATO = {
  // Azul suave SÓLIDO (no translúcido): va sobre la banda azul de la cabecera del Set y ahí lo translúcido desaparece.
  width: 'auto', border: 'none', background: '#EEF2FF', minHeight: 0, gap: 6, borderRadius: 999,
  padding: '7px 12px', fontFamily: FONT, fontSize: 13, fontWeight: 800, color: T.accent,
};

/* UNA SOLA CÁPSULA: «Se repite ▾ │ − 3 + veces». Andrés, 9 oct 2026: «"se repite" está separado de la cantidad de veces
   que se repite, entonces uno no encuentra la relación». Antes la lista era una pastilla y el contador flotaba al lado; ahora
   la lista es la parte izquierda de la cápsula y el número con su «veces», la derecha, con una rayita entre las dos. Se lee
   como una frase. El estilo de la cápsula es el que tenía la lista sola (blanco con borde azul; azul suave con lapsos). */
const DENTRO_DE_LA_CAPSULA = (conFormato) => ({
  ...(conFormato ? ESTILO_CON_FORMATO : ESTILO_SIN_FORMATO),
  border: 'none', background: 'transparent', minHeight: 30, padding: '0 10px 0 11px',
});
/* En un teléfono, «⏱ Lapsos personalizados ▾ − 1 + vez» no cabe en un renglón: la cápsula se parte en dos (la lista arriba,
   las veces abajo) sin dejar de ser UNA caja. Con un solo renglón, el radio de 18 en una caja de 34 es la misma pastilla. */
const CAPSULA = (conFormato) => ({
  display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 2, borderRadius: 18, boxSizing: 'border-box',
  minHeight: 34, padding: '2px 10px 2px 0', maxWidth: '100%',
  ...(conFormato
    ? { border: 'none', background: '#EEF2FF' }
    : { border: 'none', background: KP.blueSoft }),
});

// Botón blanco con borde sólido azul: lo que no es la acción principal pero se busca a simple vista.
function BotonBlanco({ icon: Icon, children, onClick, expandido }) {
  return (
    <button
      type="button" onClick={onClick} className="kp-accion" aria-expanded={expandido}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 13px', borderRadius: 999,
        cursor: 'pointer', fontFamily: FONT, fontSize: 12.5, fontWeight: 800, flexShrink: 0,
        border: 'none', background: KP.blueSoft, color: T.accent, touchAction: 'manipulation',
      }}
    >
      {Icon && <Icon size={14} strokeWidth={2.6} />} {children}
    </button>
  );
}

const frase = { fontSize: 12.5, fontWeight: 700, color: T.text2 };

/**
 * El encabezado de un Set: su número, cómo se repite (o su formato), y los botones de siempre.
 * La franja de números y la ventana de tramos salen debajo, solo si hay formato.
 *
 * `bloque` es el Set tal como lo arma el editor (`{ members, rounds, formato }`); `onCambio`
 * recibe lo que cambia de él (`{ rounds }` o `{ formato }`).
 */
export function EncabezadoDelSet({
  numero, bloque, etiquetaDeTipo, onCambio, onAgregar, onSubir, onBajar, onEliminar, puedeSubir, puedeBajar, onLapsos,
  descansoVueltas = '', onDescansoVueltas = null,
}) {
  const pregunta = useConfirmacion();
  // La Disciplina de la sesión (9 nov 2026): ordena la lista de formatos y pone el descanso del primer toque.
  const { familia } = useSesionDelEditor();
  const disciplina = FAMILIAS[familia] ?? FAMILIAS.libre;
  // En la compu la cápsula cabe en un renglón y lleva la rayita; en el teléfono las veces bajan de renglón, sin rayita.
  const esCompu = useIsDesktop();
  const formato = bloque.formato ?? null;
  // En «Lapsos personalizados» sus ejercicios traen lapsos y no hay reloj de formato.
  const lapsos = !formato && !!bloque.lapsos;
  const nEjercicios = bloque.members.length;
  // Sin formato y sin número de series: no se repite («Sin series»). Un guion («—», lo que su plan pone en los ejercicios que van
  // dentro de un cluster) tampoco dice cuántas veces: el atleta no lee nada, así que aquí se lee igual. El guion se queda guardado
  // mientras nadie lo cambie.
  const sinSeries = !formato && (bloque.rounds == null || /^\s*[—–-]+\s*$/.test(String(bloque.rounds)));
  const vista = formato ? vistaDe(formato) : lapsos ? (bloque.cardio ? 'cardio' : 'lapsos') : sinSeries ? 'sin' : 'normal';
  // Las dos opciones con lapsos: «Intervalos de cardio» (8 nov 2026) y «Lapsos personalizados».
  const conLapsos = (id) => id === 'lapsos' || id === 'cardio';
  const [ventana, setVentana] = useState(false);
  // Un número entero se sube y baja con − y +; un rango («4-6») o texto solo se cambia tecleando.
  const seriesTexto = String(bloque.rounds ?? '');
  const esNumero = /^\d+$/.test(seriesTexto.trim());
  const nSeries = esNumero ? parseInt(seriesTexto, 10) : 0;
  // ¿Se repite? Un número mayor que 1 o un rango («4-6»).
  const seRepite = Math.max(0, ...(seriesTexto.match(/\d+/g) ?? []).map(Number)) > 1;

  const pon = (f) => onCambio({ formato: f, lapsos: false, cardio: false, rounds: String(f.vueltas) });

  const elige = async (id) => {
    // Elegir «Lapsos personalizados» otra vez también vuelve a señalar el «+ Lapso»: sale cada vez que se elige.
    if (conLapsos(id) && vista === id) { onLapsos?.(); return; }
    if (id === vista && id !== 'normal' && id !== 'sin') { if (id === 'custom') setVentana(true); return; }
    // Salir de los lapsos deja a cada ejercicio con su primero: si eso quita algo, se pregunta antes.
    if (lapsos && !conLapsos(id) && perderiaLapsos(bloque.members)) {
      const ok = await pregunta({
        titulo: '¿Salir de los lapsos?',
        detalle: 'Cada ejercicio se queda solo con su primer lapso. Lo puedes deshacer con la flecha de arriba.',
        confirmar: 'Sí, salir',
        peligro: true,
      });
      if (!ok) return;
    }
    // Entrar a lapsos con vueltas distintas («Por vuelta») deja solo la primera: se pregunta antes, como al salir.
    if (conLapsos(id) && !lapsos && perderiaVueltas(bloque.members)) {
      const ok = await pregunta({
        titulo: '¿Pasar a lapsos?',
        detalle: 'Algún ejercicio tiene reps o carga distintas en cada vuelta. Con lapsos se queda solo la vuelta 1. Lo puedes deshacer con la flecha de arriba.',
        confirmar: 'Sí, pasar a lapsos',
        peligro: true,
      });
      if (!ok) return;
    }
    // Entrar a «Intervalos de cardio» vacía lo que no es distancia ni tiempo (reps, %, RIR): nunca lo reetiqueta, y se pregunta antes.
    if (id === 'cardio' && vista !== 'cardio' && perderiaCardio(bloque.members)) {
      const ok = await pregunta({
        titulo: '¿Pasar a intervalos de cardio?',
        detalle: 'Aquí solo va distancia o tiempo, con ritmo, zona, vatios o RPE. Las reps, los % del 1RM y los RIR se quedan vacíos para que los escribas. Lo puedes deshacer con la flecha de arriba.',
        confirmar: 'Sí, pasar',
      });
      if (!ok) return;
    }
    if (id === 'normal') { onCambio({ formato: null, lapsos: false, cardio: false, ...(sinSeries ? { rounds: '3' } : null) }); return; }
    if (id === 'sin') { if (!sinSeries || lapsos) onCambio({ formato: null, lapsos: false, cardio: false, rounds: null }); return; }
    if (conLapsos(id)) {
      // Sin series, los lapsos corren una vez; con series, se repiten esas veces.
      onCambio({ formato: null, lapsos: true, cardio: id === 'cardio', ...(sinSeries ? { rounds: '1' } : null) });
      onLapsos?.();
      return;
    }
    if (id === 'custom') {
      // Solo se llega aquí desde un Personalizado que ya existía: sigue con sus tramos.
      pon(formato ? comoPersonalizado(formato) : formatoNuevo('custom'));
      setVentana(true);
      return;
    }
    pon(formatoNuevo(id));
  };

  const opcionesDeSiempre = [
    { valor: 'normal', etiqueta: 'Normal', corta: 'Se repite', detalle: 'Series de siempre' },
    { valor: 'sin', etiqueta: 'Sin series', corta: 'Sin series', detalle: 'Un calentamiento, unos drills' },
    // El «Personalizado» de tramos ya no se crea: solo aparece donde un plan viejo ya lo tiene.
    ...IDS_DE_FORMATOS.filter((id) => id !== 'custom' || vista === 'custom').map((id) => ({
      valor: id,
      etiqueta: FORMATOS[id].nombre,
      // Un Personalizado con nombre propio se llama así en la pastilla, no «Personalizado».
      corta: id === 'custom' && formato ? nombreDeFormato(formato) : undefined,
      detalle: FORMATOS[id].detalle,
    })),
    // Los dos últimos: cada ejercicio del Set abre sus lapsos. «Intervalos de cardio» solo con distancia o tiempo y cargas de cardio.
    { valor: 'cardio', etiqueta: 'Intervalos de cardio', corta: 'Intervalos de cardio', detalle: 'Distancia o tiempo, con ritmo, zona o vatios' },
    { valor: 'lapsos', etiqueta: 'Lapsos personalizados', corta: 'Lapsos personalizados', detalle: 'Cada ejercicio con sus lapsos: cuánto, carga, descanso' },
  ];
  /* Con Disciplina, sus formatos van primero, en su orden, y el primero dice que es lo habitual. Los demás siguen, como siempre: nada se quita. */
  const puesto = (v) => { const i = (disciplina.formatos ?? []).indexOf(v === 'portiempo' ? 'portiempo' : v); return i === -1 ? 99 : i; };
  const opciones = familia === 'libre' ? opcionesDeSiempre : opcionesDeSiempre
    .map((o, i) => ({ o, i }))
    .sort((a, b) => puesto(a.o.valor) - puesto(b.o.valor) || a.i - b.i)
    .map(({ o }, k) => (k === 0 && puesto(o.valor) === 0 ? { ...o, detalle: `Lo habitual en ${disciplina.nombre}` } : o));

  return (
    <>
      {/* Reestructura visual (15 oct 2026), como el editor de las capturas de Andrés: la cabecera del Set es una banda azul de lado a lado
          de la tarjeta (sale de su relleno de 14 con márgenes negativos). Los controles siguen siendo los mismos, en sus pastillas claras. */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '-14px -14px 12px', padding: '12px 14px',
        background: UI.azul, borderRadius: '20px 20px 0 0',
      }}>
        <span style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>Set {numero}</span>
        {formato ? (
          <ListaDesplegable
            etiqueta="Formato del set" valor={vista} onCambio={elige} opciones={opciones}
            icono={Timer} estilo={ESTILO_CON_FORMATO} colorFlecha={T.accent} anchoMinimo={270} alto={460}
          />
        ) : (
          <>
            {etiquetaDeTipo && (
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#fff', background: 'rgba(255,255,255,0.18)', padding: '3px 9px', borderRadius: 8 }}>
                {etiquetaDeTipo.charAt(0).toUpperCase() + etiquetaDeTipo.slice(1)}
              </span>
            )}
            {sinSeries ? (
              <ListaDesplegable
                etiqueta="Formato del set" valor={vista} onCambio={elige} opciones={opciones}
                estilo={ESTILO_SIN_FORMATO} colorFlecha={T.accent} anchoMinimo={270} alto={460}
              />
            ) : (
              /* La cápsula: la lista («Se repite ▾», o «⏱ Lapsos personalizados ▾») y las veces que se repite, juntas. */
              <span style={CAPSULA(lapsos)}>
                <ListaDesplegable
                  etiqueta="Formato del set" valor={vista} onCambio={elige} opciones={opciones}
                  icono={lapsos ? Timer : undefined} estilo={DENTRO_DE_LA_CAPSULA(lapsos)}
                  colorFlecha={T.accent} anchoMinimo={270} alto={460}
                />
                {/* Las veces, con una rayita que las separa de la lista (si bajan de renglón, la rayita baja con ellas). */}
                <span style={{
                  display: 'inline-flex', alignItems: 'center', minHeight: 28,
                  ...(esCompu ? { borderLeft: `1px solid ${T.accent}${lapsos ? '55' : '66'}`, paddingLeft: 8, marginLeft: 2 } : { paddingLeft: 11 }),
                }}>
                  <Contador
                    texto={seriesTexto} etiqueta="series" editable ancho={50} teclado="text"
                    alConfirmar={(t) => onCambio({ rounds: t })}
                    onMenos={() => onCambio({ rounds: String(Math.max(1, nSeries - 1)) })} menosApagado={!esNumero || nSeries <= 1}
                    onMas={() => onCambio({ rounds: String(nSeries + 1) })} masApagado={!esNumero}
                  />
                  <span style={{ ...frase, marginLeft: 6, flexShrink: 0 }}>{nSeries === 1 ? 'vez' : 'veces'}</span>
                </span>
              </span>
            )}
            {/* EL DESCANSO ENTRE VUELTAS va pegado a «Se repite N veces»: es parte de repetir (23 oct 2026, «cada descanso donde pasa»). Se guarda donde
                siempre: en el último ejercicio (o en su último lapso), que es lo que lee el modo entreno. Un Set que no se repite no tiene vueltas. */}
            {onDescansoVueltas && !sinSeries && seRepite && (
              <ChipDeDescanso
                sobreAzul valor={descansoVueltas} onCambio={onDescansoVueltas} nuevo={disciplina.descanso ?? '1 min'}
                // Siempre «vueltas», también con un solo ejercicio: «serie» se confundía con el siguiente Set (Andrés, 23 oct 2026).
                titulo="Al terminar la vuelta, antes de repetir el Set" textoAgregar="Descanso entre vueltas" textoValor={(v) => `${v} entre vueltas`}
              />
            )}
          </>
        )}
        <span style={{ flex: 1 }} />
        <span style={{ display: 'inline-flex', background: '#fff', borderRadius: 999 }}><Pill icon={Plus} primary onClick={onAgregar}>Agregar ejercicio</Pill></span>
        {/* Los íconos en una pastilla blanca: sobre el azul, el bote rojo solo no se leería. */}
        <span style={{ display: 'inline-flex', alignItems: 'center', background: '#fff', borderRadius: 12 }}>
          {/* Subir y bajar solo si quien lo usa no deja arrastrar el Set. */}
          {onSubir && <IconBtn icon={ChevronUp} onClick={onSubir} disabled={!puedeSubir} />}
          {onBajar && <IconBtn icon={ChevronDown} onClick={onBajar} disabled={!puedeBajar} />}
          <IconBtn icon={Trash2} danger onClick={onEliminar} />
        </span>
      </div>

      {formato && (
        <FranjaDeFormato
          formato={formato} nEjercicios={nEjercicios} onCambio={pon} onTramos={() => setVentana(true)}
        />
      )}
      {formato && ventana && (
        <VentanaDeTramos
          titulo={`Tramos del Set ${numero}`} formato={formato} nEjercicios={nEjercicios}
          onCambio={pon} onCerrar={() => setVentana(false)}
        />
      )}
    </>
  );
}

/** Los números del formato, en una sola franja debajo del encabezado. */
function FranjaDeFormato({ formato, nEjercicios, onCambio, onTramos }) {
  const { t } = usePalabras();
  const [mas, setMas] = useState(false);
  const vista = vistaDe(formato);
  const def = FORMATOS[vista];
  const total = segundosTotales(formato, nEjercicios);
  const nTramos = expande(formato, nEjercicios).length;

  const campo = (k) => {
    const c = def.campos[k];
    const v = c.lee(formato);
    const mueve = (dir) => {
      const sig = c.tipo === 'numero'
        ? v + dir
        : c.paso ? v + dir * c.paso : pasoDeEscala(v, dir, c.min, c.max);
      onCambio(c.pon(formato, Math.min(c.max, Math.max(c.min, sig))));
    };
    // El trabajo de un Intervalos puede ser «hasta que toque Listo»: no hay número que mover.
    if (v === null) return <span key={k} style={{ ...frase, color: T.text }}>hasta «Listo»</span>;
    // La meta de un «Por tiempo» siempre tiene un valor (11 dic 2026: ya no existe «sin tope»).
    const texto = c.tipo === 'numero' ? String(v) : (k === 'tope' && v === 0 ? 'sin tope' : textoDeTiempo(v));
    return (
      <Contador
        key={k} texto={texto} etiqueta={k}
        ancho={c.tipo === 'numero' ? 38 : k === 'tope' ? 62 : 50}
        editable={c.tipo === 'numero'}
        onEscribe={(txt) => {
          const n = parseInt(txt, 10);
          if (Number.isFinite(n)) onCambio(c.pon(formato, Math.min(c.max, Math.max(c.min, n))));
        }}
        onMenos={() => mueve(-1)} onMas={() => mueve(1)}
        menosApagado={v <= c.min} masApagado={v >= c.max}
      />
    );
  };

  const cambiaAnota = (anota) => onCambio({ ...formato, anota });
  const alTrabajo = vista === 'intervalos' ? (formato.pasos[0].seg === null ? 'listo' : 'fijo') : null;

  return (
    <div style={{ background: T.accentBg, borderRadius: 12, padding: '9px 12px', marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 10px' }}>
        {vista === 'custom' ? (
          <>
            <span style={frase}>{nTramos} {nTramos === 1 ? 'tramo' : 'tramos'}</span>
            <BotonBlanco icon={Pencil} onClick={onTramos}>Editar tramos</BotonBlanco>
          </>
        ) : def.frase.map((p, i) => (typeof p === 'string'
          ? <span key={i} style={frase}>{p}</span>
          : campo(p.campo)))}
        {/* Un «Por tiempo» ya dice su meta: «hasta que termines» sobraba (tablero «HibridoForTime»). */}
        {vista !== 'portiempo' && (
          <span style={{ ...frase, color: T.accent }}>
            {total === null ? 'hasta que termines' : `= ${textoDeTiempo(total)}`}
          </span>
        )}
        <span style={{ flex: 1 }} />
        <BotonBlanco onClick={() => setMas(!mas)} expandido={mas}>
          Más {mas ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </BotonBlanco>
      </div>

      {mas && (
        <div style={{
          display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 18px', marginTop: 9, paddingTop: 9,
          borderTop: `1px solid ${T.accent}33`,
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={frase}>{t('El atleta anota')}</span>
            <ListaDesplegable
              etiqueta="Qué anota" valor={formato.anota} onCambio={cambiaAnota}
              opciones={ANOTA.map((a) => ({ valor: a.id, etiqueta: a.etiqueta }))}
              estilo={{ width: 'auto', minHeight: 0, padding: '7px 11px', fontSize: 13, gap: 7 }} anchoMinimo={210} alto={330}
            />
          </span>
          {/* «Hasta Listo» ya no se ofrece al armar un Intervalos (el tiempo manda): solo aparece si el plan ya lo traía, para poder
              ponerle un tiempo. */}
          {alTrabajo === 'listo' && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={frase}>El trabajo dura</span>
              <ListaDesplegable
                etiqueta="Cuánto dura el trabajo" valor={alTrabajo}
                onCambio={(v) => onCambio({ ...formato, pasos: formato.pasos.map((p, i) => (i === 0 ? { ...p, seg: v === 'listo' ? null : 30 } : p)) })}
                opciones={[{ valor: 'fijo', etiqueta: 'Un tiempo fijo' }, { valor: 'listo', etiqueta: 'Hasta que toque «Listo»' }]}
                estilo={{ width: 'auto', minHeight: 0, padding: '7px 11px', fontSize: 13, gap: 7 }} anchoMinimo={220} alto={120}
              />
            </span>
          )}
          {/* Qué ejercicios van en cada tramo (11 dic 2026, texto confirmado por Andrés): «Todos en cada tramo» o «Uno distinto en cada tramo». Un «Por
              tiempo» no la lleva: siempre va ejercicio por ejercicio, en orden. */}
          {hayQueTurnar(nEjercicios) && vista !== 'portiempo' && (
            <ListaDesplegable
              etiqueta="Qué ejercicios van en cada tramo" valor={formato.turnan ? 'uno' : 'todos'}
              onCambio={(v) => onCambio({ ...formato, turnan: v === 'uno' })}
              opciones={[{ valor: 'todos', etiqueta: 'Todos en cada tramo' }, { valor: 'uno', etiqueta: 'Uno distinto en cada tramo' }]}
              estilo={{ width: 'auto', minHeight: 0, padding: '7px 11px', fontSize: 13, gap: 7 }} anchoMinimo={230} alto={120}
            />
          )}
          {/* Con turnos, cada ejercicio corre su propia pasada: el tiempo del Set se multiplica. Se dice (auditoría p71: 11 min pasaban a 22 sin avisar). */}
          {hayQueTurnar(nEjercicios) && vista !== 'portiempo' && formato.turnan && total !== null && (
            <span style={{ ...frase, fontWeight: 600, color: T.text2 }}>
              Cada uno de los {nEjercicios} ejercicios corre su pasada: el Set dura {textoDeTiempo(total)} en total.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

const CAMPO_DE_TEXTO = {
  border: 'none', borderRadius: 11, padding: '9px 12px', fontFamily: FONT, fontSize: letraDeCampo(14), fontWeight: 600,
  color: T.text, outline: 'none', background: UI.relleno, boxSizing: 'border-box', width: '100%',
};

/**
 * La ventana de los tramos: lo único que sale del renglón. Cada tramo es «trabajo» o «descanso»,
 * dura un tiempo o «hasta Listo», y puede llevar un nombre que el atleta ve en el reloj
 * («Fuerte», «Suave»). Abajo, cuántas veces se repite la lista y el tope opcional.
 */
function VentanaDeTramos({ titulo, formato, nEjercicios, onCambio, onCerrar }) {
  const g = limpiaFormato(formato) ?? formato;
  const pasos = g.pasos;
  const cambiaPaso = (i, cambios) => onCambio({ ...g, pasos: pasos.map((p, k) => (k === i ? { ...p, ...cambios } : p)) });
  const quita = (i) => { if (pasos.length > 1) onCambio({ ...g, pasos: pasos.filter((_, k) => k !== i) }); };
  const agrega = () => onCambio({ ...g, pasos: [...pasos, { tipo: 'trabajo', seg: 60 }] });
  const total = segundosTotales(g, nEjercicios);
  const plan = expande(g, nEjercicios);

  const segmentado = (valor, opciones, alCambiar) => (
    <span style={{ display: 'inline-flex', borderRadius: 10, border: 'none', overflow: 'hidden', flexShrink: 0 }}>
      {opciones.map(([v, texto]) => (
        <button
          key={v} type="button" onClick={() => alCambiar(v)} aria-pressed={valor === v}
          style={{
            border: 'none', cursor: 'pointer', padding: '6px 11px', fontFamily: FONT, fontSize: 12.5, fontWeight: 800,
            background: valor === v ? T.accent : T.bg2, color: valor === v ? '#fff' : T.text2, touchAction: 'manipulation',
          }}
        >{texto}</button>
      ))}
    </span>
  );

  return (
    <Ventana
      titulo={titulo} subtitulo="Cada tramo es un tiempo de trabajo o de descanso. La lista se repite las veces que digas."
      onCerrar={onCerrar} ancho={560}
      pie={<Pill solido onClick={onCerrar}>Listo</Pill>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ display: 'block' }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: T.text2, marginBottom: 6 }}>Nombre del formato (opcional)</div>
          <input
            value={g.nombre ?? ''} maxLength={40}
            onChange={(e) => onCambio({ ...g, nombre: e.target.value })} style={CAMPO_DE_TEXTO}
          />
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {pasos.map((p, i) => (
            <div
              key={i}
              style={{
                display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 10px', background: T.bg2,
                border: 'none', borderRadius: 12, padding: '9px 10px',
              }}
            >
              <span style={{ width: 20, fontSize: 12.5, fontWeight: 800, color: T.text3, textAlign: 'center' }}>{i + 1}</span>
              {segmentado(p.tipo, [['trabajo', 'Trabajo'], ['descanso', 'Descanso']], (v) => cambiaPaso(i, { tipo: v }))}
              {p.seg !== null && (
                <Contador
                  texto={textoDeTiempo(p.seg)} ancho={50} etiqueta="tiempo"
                  onMenos={() => cambiaPaso(i, { seg: pasoDeEscala(p.seg, -1, 5, 21600) })}
                  onMas={() => cambiaPaso(i, { seg: pasoDeEscala(p.seg, 1, 5, 21600) })}
                />
              )}
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', ...frase }}>
                <input
                  type="checkbox" checked={p.seg === null} onChange={(e) => cambiaPaso(i, { seg: e.target.checked ? null : 60 })}
                  style={{ width: 16, height: 16, accentColor: T.accent, margin: 0 }}
                />
                Hasta «Listo»
              </label>
              <input
                value={p.etiqueta ?? ''} maxLength={30} placeholder="Nombre (opcional)" aria-label="Nombre del tramo"
                onChange={(e) => cambiaPaso(i, { etiqueta: e.target.value })}
                style={{ ...CAMPO_DE_TEXTO, flex: '1 1 130px', width: 'auto', minWidth: 110, padding: '7px 10px', fontSize: letraDeCampo(13) }}
              />
              <IconBtn icon={Trash2} danger onClick={() => quita(i)} disabled={pasos.length <= 1} title="Quitar el tramo" />
            </div>
          ))}
          <div><BotonBlanco icon={Plus} onClick={agrega}>Agregar tramo</BotonBlanco></div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px 22px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, ...frase }}>
            Repetir toda la lista
            <Contador
              editable texto={String(g.vueltas)} ancho={38} etiqueta="veces"
              onEscribe={(txt) => { const n = parseInt(txt, 10); if (Number.isFinite(n)) onCambio({ ...g, vueltas: Math.min(99, Math.max(1, n)) }); }}
              onMenos={() => onCambio({ ...g, vueltas: Math.max(1, g.vueltas - 1) })}
              onMas={() => onCambio({ ...g, vueltas: Math.min(99, g.vueltas + 1) })}
              menosApagado={g.vueltas <= 1}
            />
            {g.vueltas === 1 ? 'vez' : 'veces'}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, ...frase }}>
            Tope total
            <Contador
              texto={g.tope ? textoDeTiempo(g.tope) : 'sin tope'} ancho={62} etiqueta="tope"
              onMenos={() => onCambio({ ...g, tope: g.tope && g.tope > 60 ? g.tope - 60 : null })}
              onMas={() => onCambio({ ...g, tope: Math.min(21600, (g.tope ?? 0) + 60) })}
              menosApagado={!g.tope}
            />
          </span>
        </div>

        {/* El mismo orden que va a correr el reloj, de un vistazo: azul = trabajo, vacío = descanso. */}
        <div>
          <div style={{ display: 'flex', gap: 2, height: 16 }}>
            {plan.map((t) => (t.seg === null
              ? <i key={t.n} style={{ flex: 45, border: `1.5px dashed ${T.accent}`, /* estilo-ok: tramo de descanso en la línea del tiempo */ borderRadius: 3, minWidth: 3 }} />
              : <i key={t.n} style={{
                flex: t.seg, borderRadius: 3, minWidth: 3,
                background: t.tipo === 'trabajo' ? T.accent : T.bg2, border: t.tipo === 'trabajo' ? 'none' : `1px solid ${T.borderHi}`, /* estilo-ok: tramo de descanso en la línea del tiempo */
              }}
              />))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: 6, ...frase }}>
            <span>Azul: trabajo · Vacío: descanso</span>
            <span style={{ color: T.text }}>{total === null ? 'Hasta que termines' : `Total ${textoDeTiempo(total)}`}</span>
          </div>
        </div>
      </div>
    </Ventana>
  );
}
