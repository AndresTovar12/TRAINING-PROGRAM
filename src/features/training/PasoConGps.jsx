import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, MapPin, Pause, Play, X } from 'lucide-react';
import { LT, FONT, NUM_STYLE } from '@/lib/theme';
import { agregaPunto, enVivo, fuenteDeUbicacion, textoDeRitmo } from '@/lib/ubicacion';
import { avanceDelPaso, estadoDeRitmo, pedidoEnUnaLinea, ritmoObjetivo, segundosDeMeta, sinSenal } from '@/lib/recorrido';
import { relojDeCronometro } from '@/lib/entrenoLibre';
import MapaDeCarrera from '@/features/libre/MapaDeCarrera';
import { AMBAR as AMBAR_OSCURO, BarraOscura, BotonOscuro, EnQueVa, HojaDePausa, NEGRO, NotaOscura, Numero, PastillaDelTramo, Sigue, TENUE, VERDE as VERDE_OSCURO } from '@/features/training/PantallaDeCardio';
import { AUTOMATICO, MANUAL, textoDelFinAutomatico } from '@/lib/finDeTramo';
import { relojDe } from '@/lib/entrenoDatos';
import { vibra } from '@/lib/avisosNativos';
import { pitido } from '@/lib/pitidos';
import { useSenalGps, useUbicacionActual } from '@/features/libre/useEntrenoLibre';
import { DENTRO } from '@/lib/capas';

/* EL CARDIO DEL PLAN, CON GPS (23 oct 2026). Un paso de 200 m o más (un sprint, un kilómetro, ver `lib/recorrido.js`) se hace con esta pantalla: la de la captura
   «Cardio» de la reestructura visual (`REESTRUCTURA VISUAL/USUARIO:ATLETA/TELEFONO/WORKOUT`). Andrés eligió ESTA y no la oscura del registro libre: «ayuda más a una persona
   que ya tiene una meta, que ya tiene una planificación»; la oscura es para quien entra gratis a registrar lo suyo (`PantallaDeCarrera`).
   El COLOR de la tarjeta de arriba es el del tipo de sesión que le puso el coach (`aspectoDelTipo`), no un rojo fijo.

   Qué lleva: la tarjeta con «Vuelta 3 de 10 · 400 m a 4:30 min/km» y «Te faltan 120 m», el medidor del ritmo CONTRA lo que pidió el coach (solo si lo pidió como ritmo),
   el mapita, la distancia y el tiempo (y el pulso si hay reloj), «Siguiente: …», y «Pausar» / «Próxima vuelta».
     1. Antes de salir: la meta y «Iniciar» (y «Sin GPS»).
     2. Corriendo: todo en vivo. «Pausar» congela el tiempo y deja de medir. «Próxima vuelta» termina con lo recorrido.
     3. Al llegar a la meta termina SOLA y enseña el resultado; pasa sola a lo que sigue. Si el GPS midió mal, «Cambiar el resultado».
     4. Sin señal 5 segundos: aviso en ámbar y que elija la persona (esperar, terminar con lo que lleva, anotarlo a mano o seguir sin mapa). No se borra nada.

   QUE LA APP GUÍE (Andrés: «pareciera que el humano está guiando el workout en lugar de que la app»). La regla: la app avanza sola cuando PUEDE saber que algo terminó;
   la persona toca solo lo que únicamente ella sabe. Por eso:
     · `arrancaSolo`: se llegó AVANZANDO (acabó el descanso o el paso anterior): en cuanto el GPS está listo corre el 3, 2, 1 y sale, sin otro «Iniciar».
       Si el GPS tarda, el botón «Iniciar» sigue ahí; nunca se espera una señal que no llega.
     · `sinCuenta`: quien lo usa ya dio su propio aviso (el reloj de lapsos cuenta 3, 2, 1 al terminar el descanso): sale corriendo en el instante en que se abre.
     · `sigueSolo`: al llegar a la meta se enseña el resultado `segResultado` segundos y pasa solo a lo que sigue. «Seguir» lo adelanta; «Cambiar el resultado» lo detiene.
       Con `segResultado={0}` no se enseña nada y pasa al instante: así en los kilómetros seguidos de unos lapsos, donde la persona sigue corriendo y el siguiente ya
       tiene que estar midiendo.

   No es una ventana: ocupa el lugar del paso (arriba queda la barra «Workout» del entreno). Quien lo use en otro sitio le pone su propia cabecera con `cabecera`.
   `paso`: `{ nombre, vuelta?, vueltas?, serieTexto? }`. `meta`: los metros. `carga`: lo que pide además («4:30 min/km», «100%»). `siguiente`: lo que viene, ya escrito.
   `color`: el del tipo de sesión. `pulso`: el del reloj, o `null` (sin reloj no sale el cuadrito).
   Lo que se manda al terminar: `onTermina({ metros, seg, fin })` (`fin`: la hora en que llegó, no la de cuando se toca «Seguir»). Sin `onAnotar` no se ofrece
   «Cambiar el resultado» ni «Anotar a mano» (en un lapso no hay a dónde anotarlo). */

const SEGUNDOS_DEL_RESULTADO = 4; // lo que se ve el resultado de un sprint antes de pasar solo al descanso

const BLANCO = '#FFFFFF';
const VERDE = LT.mint;
const AMBAR = LT.warning;

const caja = { background: LT.surface, borderRadius: 20, boxShadow: '0 1px 2px rgba(17,19,24,0.04)' };
const kmTexto = (m) => `${(Math.max(0, m) / 1000).toFixed(2)}`;

function Boton({ children, onClick, variante = 'claro', disabled = false, ancho = false }) {
  const estilos = {
    oscuro: { background: LT.text, color: BLANCO },
    claro: { background: LT.surface, color: LT.text, boxShadow: '0 1px 2px rgba(17,19,24,0.06)' },
    suave: { background: 'rgba(17,19,24,0.07)', color: LT.text },
  }[variante];
  return (
    <button
      type="button" onClick={onClick} disabled={disabled}
      style={{
        flex: ancho ? '1 1 100%' : 1, minHeight: 58, borderRadius: 18, border: 'none', cursor: disabled ? 'default' : 'pointer', fontFamily: FONT, fontSize: 17, fontWeight: 800,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 9, touchAction: 'manipulation', opacity: disabled ? 0.5 : 1, ...estilos,
      }}
    >
      {children}
    </button>
  );
}

function Cuadrito({ valor, etiqueta }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: 'rgba(17,19,24,0.05)', borderRadius: 16, padding: '10px 6px', textAlign: 'center' }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: LT.text, lineHeight: 1.1, ...NUM_STYLE }}>{valor}</div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: LT.text2, marginTop: 3 }}>{etiqueta}</div>
    </div>
  );
}

// El medidor del ritmo de ahora contra lo que pidió el coach: lento a la izquierda, rápido a la derecha, la zona buena en verde y un marcador.
function MedidorDeRitmo({ estado, objetivo, ritmoSKm }) {
  const dicho = { bien: ['Buen ritmo', VERDE], rapido: ['Baja el ritmo', AMBAR], lento: ['Sube el ritmo', AMBAR] }[estado?.estado];
  return (
    <div style={{ ...caja, padding: '14px 16px 12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: -1, lineHeight: 1, color: LT.text, ...NUM_STYLE }}>{textoDeRitmo(ritmoSKm)}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: LT.text2 }}>/km</span>
        </div>
        {dicho
          ? <span style={{ background: dicho[1], color: BLANCO, borderRadius: 99, padding: '6px 14px', fontSize: 14.5, fontWeight: 800 }}>{dicho[0]}</span>
          : <span style={{ color: LT.text3, fontSize: 14, fontWeight: 700 }}>Tomando ritmo…</span>}
      </div>
      {objetivo && (
        <>
          <div style={{ position: 'relative', height: 10, borderRadius: 5, background: 'rgba(17,19,24,0.08)', margin: '14px 0 8px' }}>
            {estado && <span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: `${estado.zona[0] * 100}%`, width: `${(estado.zona[1] - estado.zona[0]) * 100}%`, borderRadius: 5, background: VERDE }} />}
            {estado && <span aria-hidden="true" style={{ position: 'absolute', top: -5, width: 5, height: 20, borderRadius: 3, background: LT.text, left: `calc(${estado.pos * 100}% - 2px)`, transition: 'left .4s' }} />}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600, color: LT.text3, ...NUM_STYLE }}>
            <span>lento</span>
            <span>{textoDeRitmo(objetivo.min)} – {textoDeRitmo(objetivo.max)}</span>
            <span>rápido</span>
          </div>
        </>
      )}
    </div>
  );
}

export default function PasoConGps({
  paso, meta, carga = '', siguiente = null, color = null, pulso = null, cabecera = null,
  arrancaSolo = false, sigueSolo = true, segResultado = SEGUNDOS_DEL_RESULTADO, sinCuenta = false,
  onTermina, onSinGps, onAnotar, onCerrar,
  // LA VERSIÓN NEGRA (22 nov 2026, la de la lista: Running, Cycling…): primero los números, el mapa en la esquina. `tiempoTotal`, `onLista`, `enQueVa`
  // y `sigue` ({ nombre, detalle }) son de la barra y del pie; `limiteSeg` el límite del sprint (regla 11).
  oscura = false, tiempoTotal = null, onLista = null, enQueVa = null, sigue = null, limiteSeg = null, kmTotalesAntes = 0,
  /* FIN DE CADA TRAMO (3 dic 2026, `lib/finDeTramo.js`). `fin`: 'manual' (toca «Llegué»; si se mide, ve «Llevas / Faltan») o 'auto' (sin «Llegué»: termina
     solo al completar y dice «Completado»); `null` = como antes. Para salir, «Empezar» (4 dic 2026: ya no «Arranco»). `pastilla`: { texto, onClick, gris } la de arriba.
     `alReloj(fn)`: aquí se registra lo que hace el «Listo» del reloj («Empezar» antes de salir, «Llegué» corriendo en manual). Reemplaza la regla 13 (el teléfono apoyado). */
  fin = null, pastilla = null, alReloj = null, sonido = false,
  /* LA INTERACTIVA (4 dic 2026, dibujo «Trabajos», `docs/plan-pantalla-del-tramo.md`): la pantalla clara del tramo cuando mide el reloj. Antes de salir:
     título, tramos, la meta en un círculo, la nota del coach y «Sigue»; en el tramo, solo el círculo con lo que falta (Automático) o el tiempo (Manual), tres
     datos chicos y los botones. PENDIENTE DE REVISIÓN: el dibujo dice que falta diseñarla bien.
     `metrosDelReloj`: los metros del entreno del reloj (le llegan cada 2 s); el tramo los resta desde que salió. Manda el reloj; si no avanza, el GPS del teléfono.
     `encabezado`, `titulo`, `notaCoach`, `sigueTexto`, `videoAntes` (un nodo): lo de antes de salir. */
  // `continua` (4 dic 2026, fila 8): la carrera continua se ve como el registro libre (tiempo de ESTA carrera, ritmo, kilómetros).
  continua = false,
  /* QUE NUNCA SE ATORE (4 dic 2026, fila 14; regla de Fable aprobada por Andrés). En Automático, si en 15 s seguidos sin pausa la distancia sube menos de
     10 m (caminadora, bici fija, teléfono en la banca, señal perdida), aparece «Llegué» en el teléfono y el reloj y se queda hasta acabar el tramo. El
     cierre automático sigue activo. Si el tramo se cerró con «Llegué», `alCerrarConLlegue()` avisa y los siguientes lo traen desde el inicio
     (`llegueDesdeElInicio`). Se guardan los metros medidos, no los planeados. 10 m y 15 s: por ajustar en campo. */
  llegueDesdeElInicio = false, alCerrarConLlegue = null,
  interactiva = false, metrosDelReloj = null, encabezado = '', titulo = '', notaCoach = null, sigueTexto = '', videoAntes = null,
  // La hoja de pausa (23 nov 2026): tramo anterior, saltar, sonido, el teléfono y terminar. Ver `HojaDePausa`.
  opciones = null,
}) {
  const [fase, setFase] = useState(sinCuenta ? 'corriendo' : 'antes'); // antes | cuenta | corriendo | llego
  const [cuenta, setCuenta] = useState(3);
  const [desde, setDesde] = useState(() => (sinCuenta ? Date.now() : null));
  const [ahora, setAhora] = useState(() => Date.now());
  const [muestras, setMuestras] = useState([]);
  const [final, setFinal] = useState(null); // { metros, seg, fin }
  const [esperando, setEsperando] = useState(false); // eligió «seguir esperando» la señal
  const [ultimoPunto, setUltimoPunto] = useState(() => (sinCuenta ? Date.now() : NaN)); // la hora del último punto bueno del GPS
  const [pausadoDesde, setPausadoDesde] = useState(null); // la hora en que se pausó, o `null`
  const [pausaAcum, setPausaAcum] = useState(0); // los milisegundos que ya estuvo en pausa (las pausas terminadas)
  const tras = useRef(false); // se reanudó una pausa y todavía no entra un punto: el primero que entre queda marcado
  const pausa = useRef({ desde: null, acum: 0 }); // lo mismo, para el GPS (que no debe volver a suscribirse en cada pausa); el dibujo usa el estado, no esto
  // Con `sinCuenta` (los lapsos) no hay pantalla de «antes», pero igual se oye la señal mientras no llega el primer punto: si no hay permiso, no se espera nada.
  const senal = useSenalGps(fase === 'antes' || (sinCuenta && fase === 'corriendo' && muestras.length === 0));
  const aqui = useUbicacionActual(fase === 'antes');
  useEffect(() => {
    if (sinCuenta && !interactiva && (senal === 'negado' || senal === 'no_hay')) onCerrar();
  }, [sinCuenta, senal, onCerrar, interactiva]);
  // El tiempo cuenta lo corrido: lo pausado no suma.
  const segDe = (hasta) => Math.max(0, (hasta - desde - pausaAcum - (pausadoDesde ? hasta - pausadoDesde : 0)) / 1000);
  const seg = desde ? (final ? final.seg : segDe(ahora)) : 0;
  const segEntero = Math.floor(seg);
  const vivo = useMemo(() => enVivo(muestras, segEntero), [muestras, segEntero]); // `segEntero`: sin puntos nuevos por un rato, el último ritmo ya no es de ahora
  /* QUIÉN MIDE (4 dic 2026, Andrés): primero el reloj; si los dos se mueven, el reloj; si solo se mueve el teléfono, el teléfono. Los metros del reloj son
     los de todo su entreno: aquí se resta lo que llevaba al salir y lo que avanzó en pausa. */
  const [relojAlSalir, setRelojAlSalir] = useState(null);
  const [relojPausa, setRelojPausa] = useState({ desde: null, acum: 0 });
  useEffect(() => {
    if (fase === 'corriendo' && relojAlSalir === null && metrosDelReloj !== null) setRelojAlSalir(metrosDelReloj);
  }, [fase, relojAlSalir, metrosDelReloj]);
  const relojM = relojAlSalir !== null && metrosDelReloj !== null
    ? Math.max(0, metrosDelReloj - relojAlSalir - relojPausa.acum - (relojPausa.desde !== null ? metrosDelReloj - relojPausa.desde : 0))
    : null;
  const mideElReloj = relojM !== null && relojM >= 5;
  const distancia = mideElReloj ? relojM : (vivo.distanciaM || 0);
  const avance = avanceDelPaso(distancia, meta);
  // La meta de tiempo del tramo («en menos de», o el ritmo pedido × la distancia) y si va tarde para ella.
  const metaS = useMemo(() => segundosDeMeta({ limiteSeg, carga, metros: meta }), [limiteSeg, carga, meta]);
  const ritmoDelTramo = distancia >= 20 && seg > 0 ? (seg / distancia) * 1000 : null;
  const vaTarde = !!metaS && fase === 'corriendo' && !pausadoDesde && distancia >= 20 && (seg * meta) / distancia > metaS;
  const perdido = fase === 'corriendo' && !pausadoDesde && !esperando && !(interactiva && metrosDelReloj !== null) && sinSenal(ultimoPunto, ahora);
  const objetivo = useMemo(() => ritmoObjetivo(carga), [carga]);
  const estado = estadoDeRitmo(vivo.ritmoSKm, objetivo);
  const serie = paso.serieTexto ?? (paso.vueltas > 1 ? `Vuelta ${paso.vuelta} de ${paso.vueltas}` : paso.nombre);
  const pedido = pedidoEnUnaLinea(`${meta} m`, carga);
  const colorDelTipo = color || LT.blue;

  // Se llegó avanzando: en cuanto el GPS está listo, empieza solo la cuenta. Con otra señal (buscando, negado…) no hace nada: se queda el botón.
  useEffect(() => {
    if (fase === 'antes' && arrancaSolo && (senal === 'lista' || interactiva)) { setCuenta(3); setFase('cuenta'); }
  }, [fase, arrancaSolo, senal, interactiva]);

  // Llegó a la meta: se ve el resultado unos segundos y sigue solo. Se guarda la función de hoy para que el temporizador no se reinicie en cada dibujo.
  const alTerminar = useRef(onTermina);
  useEffect(() => { alTerminar.current = onTermina; });
  useEffect(() => {
    if (fase !== 'llego' || !final || !sigueSolo) return undefined;
    const t = setTimeout(() => alTerminar.current(final), segResultado * 1000);
    return () => clearTimeout(t);
  }, [fase, final, sigueSolo, segResultado]);

  // La cuenta 3, 2, 1 antes de salir: nadie arranca en el mismo instante en que toca el botón.
  useEffect(() => {
    if (fase !== 'cuenta') return undefined;
    const t = setTimeout(() => {
      if (cuenta > 1) { setCuenta((c) => c - 1); return; }
      const t0 = Date.now();
      setDesde(t0); setUltimoPunto(t0); setAhora(t0); setFase('corriendo');
    }, 1000);
    return () => clearTimeout(t);
  }, [fase, cuenta]);

  // El reloj de la pantalla: solo avisa que se vuelva a dibujar (todo se cuenta con la hora).
  useEffect(() => {
    if (fase !== 'corriendo') return undefined;
    const id = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(id);
  }, [fase]);

  useEffect(() => { tras.current = false; }, [muestras]); // entró un punto (los que no sirven no cambian `muestras`)

  // Los puntos del GPS mientras corre (la misma fuente que el registro libre; en la app de la tienda, la del teléfono o el reloj). En pausa no se mide.
  useEffect(() => {
    if (fase !== 'corriendo' || !desde) return undefined;
    const fuente = fuenteDeUbicacion();
    if (!fuente.disponible()) return undefined;
    return fuente.sigue((p) => {
      if (pausa.current.desde) return;
      if (p.precision <= 30) { setUltimoPunto(Date.now()); setEsperando(false); }
      // El primer punto tras una pausa queda marcado: el ritmo de ahora no mide una ventana que cruce la pausa (`agregaPunto`).
      const t = (Date.now() - desde - pausa.current.acum) / 1000;
      const trasPausa = tras.current;
      setMuestras((m) => agregaPunto(m, p, t, null, { trasPausa }));
    }, () => {});
  }, [fase, desde]);

  // Llegó a la meta: termina solo.
  const termina = (metros) => {
    const fin = Date.now();
    setFinal({ metros: Math.round(metros), seg: Math.max(1, Math.round(segDe(fin))), fin });
    setFase('llego');
  };
  useEffect(() => {
    if (fase === 'corriendo' && !pausadoDesde && avance.llego && fin !== MANUAL) termina(distancia);
  });

  const alternaPausa = () => {
    const t = Date.now();
    if (pausa.current.desde) {
      pausa.current = { desde: null, acum: pausa.current.acum + (t - pausa.current.desde) };
      tras.current = true;
      setRelojPausa((r) => (r.desde === null || metrosDelReloj === null ? { desde: null, acum: r.acum } : { desde: null, acum: r.acum + (metrosDelReloj - r.desde) }));
      setPausaAcum(pausa.current.acum);
      setPausadoDesde(null);
      setUltimoPunto(t);
    } else {
      pausa.current = { ...pausa.current, desde: t };
      setPausadoDesde(t);
      setRelojPausa((r) => ({ ...r, desde: metrosDelReloj }));
    }
    setAhora(t);
  };

  // «Empezar»: sale YA (quien lo toca ya va saliendo). Tras un descanso sigue el 3, 2, 1 solo (`arrancaSolo`).
  const arranca = () => { const t0 = Date.now(); setDesde(t0); setUltimoPunto(t0); setAhora(t0); setFase('corriendo'); };
  const [atorado, setAtorado] = useState(llegueDesdeElInicio);
  const marcas = useRef([]);
  useEffect(() => {
    if (fin !== AUTOMATICO || fase !== 'corriendo' || atorado) return;
    if (pausadoDesde) { marcas.current = []; return; }
    const t = Date.now();
    marcas.current = [...marcas.current.filter((m) => t - m.t <= 16000), { t, d: distancia }];
    const primero = marcas.current[0];
    if (t - primero.t >= 15000 && distancia - primero.d < 10) setAtorado(true);
  }, [ahora, fin, fase, atorado, pausadoDesde, distancia]);
  const llegue = () => { if (fin === AUTOMATICO) alCerrarConLlegue?.(); termina(distancia); };
  // En Automático sin «Llegué» (lo normal) o con él (se atoró): los botones de Manual.
  const autoPuro = fin === AUTOMATICO && !atorado;
  // El «Listo» del reloj, aquí: «Empezar» antes de salir y «Llegué» corriendo (en manual).
  useEffect(() => {
    if (!alReloj) return undefined;
    // El texto del botón del reloj: el mismo que aquí. En automático, corriendo, no hay «Llegué» (vacío: el reloj no enseña el botón).
    // En la interactiva el reloj nunca se queda sin botón: «Empezar», «Llegué», o «Pausa» en Automático (y «Seguir» en pausa).
    const etiqueta = fase === 'antes' || fase === 'cuenta' ? 'Empezar' : fase === 'llego' ? 'Seguir'
      : interactiva && pausadoDesde ? 'Seguir' : (autoPuro ? (interactiva ? 'Pausa' : '') : 'Llegué');
    // Lo que el reloj enseña del tramo (solo la interactiva): «2/4», el tiempo contra la meta, la barra y lo que falta. Texto, para no redibujar de más.
    const delTramo = interactiva ? JSON.stringify({
      n: paso.vuelta ?? 1, de: paso.vueltas ?? 1, metaM: meta, metaS, fase, desdeMs: desde ? desde + pausaAcum : null, pausado: !!pausadoDesde,
      segFijo: pausadoDesde || fase === 'llego' ? Math.round(seg) : null, faltan: Math.round(avance.faltan / 10) * 10, parte: Math.round(avance.parte * 20) / 20, tarde: vaTarde,
    }) : null;
    alReloj(() => {
      if (fase === 'antes' || fase === 'cuenta') { if (interactiva || (senal !== 'no_hay' && senal !== 'negado')) arranca(); return; }
      if (fase === 'corriendo' && interactiva && (pausadoDesde || autoPuro)) { alternaPausa(); return; }
      if (fase === 'corriendo' && !autoPuro) llegue();
      if (fase === 'llego' && final) onTermina(final);
    }, etiqueta, delTramo, fase === 'corriendo' ? alternaPausa : null);
    return () => alReloj(null);
  });
  // «Llevas / Faltan» en manual solo si de verdad se está midiendo (un teléfono que se quedó en la banca no mide nada).
  const midiendo = fin !== MANUAL || distancia >= 15;
  const lleno = fase === 'llego' && !!final;
  const nSeg = paso.vueltas > 1 ? paso.vueltas : 1;
  const parteDeSeg = (i) => {
    const hecha = lleno ? 1 : avance.parte;
    if (nSeg === 1) return hecha;
    return i < paso.vuelta - 1 ? 1 : (i === paso.vuelta - 1 ? hecha : 0);
  };
  const antesDeSalir = fase === 'antes' || fase === 'cuenta';

  /* La tarjeta del color del tipo, arriba: en todas las fases. */
  const tarjetaDeColor = (
    <div style={{ position: 'relative', overflow: 'hidden', background: colorDelTipo, color: BLANCO, borderRadius: 22, padding: '14px 18px 16px', boxShadow: '0 8px 20px rgba(17,19,24,0.12)' }}>
      <span aria-hidden="true" style={{ position: 'absolute', right: -40, top: -50, width: 170, height: 170, borderRadius: '50%', background: 'rgba(255,255,255,0.13)' }} />
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', flexShrink: 0 }}>{serie}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 700, opacity: 0.92, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere', ...NUM_STYLE }}>{pedido}</span>
          {onCerrar && fase !== 'cuenta' && fase !== 'llego' && (
            <button type="button" onClick={onCerrar} aria-label="Cerrar el mapa" style={{ width: 30, height: 30, borderRadius: 15, border: 'none', background: 'rgba(255,255,255,0.22)', color: BLANCO, display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0 }}><X size={16} /></button>
          )}
        </div>
      </div>
      <div style={{ position: 'relative', fontSize: 15, fontWeight: 600, opacity: 0.9, marginTop: 6 }}>
        {lleno
          ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Check size={16} strokeWidth={3} /> {fin ? 'Completado' : 'Vuelta lista'}</span>
          : (antesDeSalir ? 'Lo que pidió tu coach' : (pausadoDesde ? 'En pausa' : 'Te faltan'))}
      </div>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'baseline', gap: 6, lineHeight: 1 }}>
        <span style={{ fontSize: 92, fontWeight: 800, letterSpacing: -3, ...NUM_STYLE }}>{antesDeSalir ? meta : (lleno ? final.metros : avance.faltan)}</span>
        <span style={{ fontSize: 28, fontWeight: 700, opacity: 0.9 }}>m</span>
      </div>
      <div style={{ position: 'relative', display: 'flex', gap: 5, marginTop: 12 }} aria-hidden="true">
        {Array.from({ length: nSeg }, (_, i) => (
          <span key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.28)', overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${Math.round(parteDeSeg(i) * 100)}%`, background: BLANCO, borderRadius: 3, transition: 'width .4s' }} />
          </span>
        ))}
      </div>
    </div>
  );

  const bolitaDeGps = (perdido || senal === 'sin_senal') ? AMBAR : '#22C38E';
  // El chip «GPS» va DEBAJO del mapa y no encima: el mapa nativo de Apple se pinta sobre la página y taparía lo que esté en su rectángulo.
  const mapita = (
    <div>
      <div style={{ position: 'relative', height: 150, borderRadius: 20, overflow: 'hidden', background: '#1A1F33' }}>
        <MapaDeCarrera muestras={muestras.length || !aqui ? muestras : [aqui]} sigue={fase !== 'llego'} alto="100%" redondo={false} puntoAzul />
      </div>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 8, padding: '3px 9px', borderRadius: 99, background: 'rgba(15,18,32,0.7)', color: BLANCO, fontSize: 12, fontWeight: 700 }}>
        <MapPin size={12} /> GPS
        <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 3, background: bolitaDeGps }} />
      </span>
    </div>
  );

  const ritmoPromedio = lleno && final.metros > 0 ? (final.seg / final.metros) * 1000 : null;
  const cuadritos = (
    <div style={{ display: 'flex', gap: 8 }}>
      <Cuadrito valor={`${kmTexto(lleno ? final.metros : vivo.distanciaM)} km`} etiqueta="Distancia" />
      <Cuadrito valor={relojDeCronometro(seg)} etiqueta="Tiempo" />
      {lleno ? <Cuadrito valor={textoDeRitmo(ritmoPromedio)} etiqueta="Ritmo /km" /> : (pulso != null && <Cuadrito valor={String(pulso)} etiqueta="Pulso" />)}
    </div>
  );

  let pie = null;
  if (fase === 'llego') {
    pie = (
      <>
        <button type="button" onClick={() => onTermina(final)} style={{ position: 'relative', overflow: 'hidden', flex: '1 1 100%', minHeight: 58, borderRadius: 18, border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 17, fontWeight: 800, color: BLANCO, background: LT.text, touchAction: 'manipulation' }}>
          {sigueSolo && segResultado > 0 && <span aria-hidden="true" style={{ position: 'absolute', left: 0, bottom: 0, height: 4, background: colorDelTipo, animation: `gps-sigue ${segResultado}s linear forwards` }} />}
          Seguir
        </button>
        {onAnotar && <Boton variante="suave" ancho onClick={() => onAnotar(final)}>Cambiar el resultado</Boton>}
      </>
    );
  } else if (fase === 'antes') {
    const sinGps = senal === 'no_hay' || senal === 'negado';
    pie = (
      <>
        {onSinGps && <Boton variante="claro" onClick={onSinGps}><MapPin size={18} /> Sin GPS</Boton>}
        <Boton variante="oscuro" disabled={sinGps} onClick={arranca}>
          <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: '50%', background: colorDelTipo, display: 'grid', placeItems: 'center' }}><Play size={15} fill="#fff" /></span> Empezar
        </Boton>
      </>
    );
  } else if (perdido) {
    pie = (
      <>
        <div role="alert" style={{ flex: '1 1 100%', padding: '10px 12px', borderRadius: 14, background: 'rgba(224,123,0,0.12)', color: '#8A4B00', fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
          Perdimos la señal. Llevas unos {vivo.distanciaM} m de {meta}. Lo recorrido se guardó.
        </div>
        <Boton variante="oscuro" ancho onClick={() => setEsperando(true)}>Seguir esperando la señal</Boton>
        <Boton variante="suave" onClick={() => termina(vivo.distanciaM)}>Terminar con lo que llevo</Boton>
        {onAnotar
          ? <Boton variante="suave" onClick={() => onAnotar({ metros: vivo.distanciaM, seg: Math.round(seg) })}>Anotar a mano</Boton>
          : <Boton variante="suave" onClick={onCerrar}>Seguir sin mapa</Boton>}
      </>
    );
  } else if (fase === 'corriendo') {
    pie = (
      <>
        <Boton variante="claro" onClick={alternaPausa}>{pausadoDesde ? <><Play size={18} fill="currentColor" /> Seguir</> : <><Pause size={18} fill="currentColor" /> Pausar</>}</Boton>
        {fin === MANUAL && <Boton variante="oscuro" onClick={llegue}><Check size={18} strokeWidth={3} /> Llegué</Boton>}
        {fin === AUTOMATICO && <div style={{ flex: '1 1 100%', textAlign: 'center', fontSize: 14, fontWeight: 600, color: LT.text2 }}>{textoDelFinAutomatico(paso.termina ? paso : { termina: { cantidad: meta, unidad: 'm' } })}</div>}
        {!fin && <Boton variante="oscuro" onClick={() => termina(vivo.distanciaM)}>
          <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: '50%', background: colorDelTipo, display: 'grid', placeItems: 'center' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: BLANCO }} /></span> Próxima vuelta
        </Boton>}
      </>
    );
  }

  /* ---------- LA VERSIÓN NEGRA ---------- */
  const [verMapa, setVerMapa] = useState(false);
  const [hojaPausa, setHojaPausa] = useState(false);
  const fueraAntes = useRef(false);
  const fuera = !!estado && estado.estado !== 'bien' && fase === 'corriendo' && !pausadoDesde;
  // Fuera de ritmo vibra al salirse (regla 5); se calla al volver.
  useEffect(() => {
    if (oscura && fuera && !fueraAntes.current) { vibra('toque'); setTimeout(() => vibra('toque'), 250); if (sonido) pitido(estado?.estado === 'rapido' ? 'rapido' : 'lento'); }
    fueraAntes.current = fuera;
  }, [oscura, fuera, sonido, estado?.estado]);
  // Faltan 100 m (en tramos de 300 m o más): un pitido corto, para que no lo agarre de sorpresa.
  const prontoAvisado = useRef(false);
  useEffect(() => {
    if (!oscura || prontoAvisado.current || fase !== 'corriendo' || meta < 300 || avance.faltan > 100) return;
    prontoAvisado.current = true;
    if (sonido) pitido('pronto');
    vibra('toque');
  }, [oscura, fase, meta, avance.faltan, sonido]);
  /* ---------- LA CARRERA CONTINUA, COMO EL REGISTRO LIBRE (4 dic 2026, fila 8) ----------
     Lo grande: el tiempo de esta carrera (rojo), el ritmo y los kilómetros, como `PantallaDeCarrera`. El tiempo de la sesión se ve antes de salir. La meta,
     chica abajo. Aquí sí va el ritmo, y avisa si vas lento contra lo que pidió el coach. */
  if (continua && fin && !verMapa) {
    const antesC = fase === 'antes';
    const auto = fin === AUTOMATICO;
    const ritmoAhora = mideElReloj ? ritmoDelTramo : (vivo.ritmoSKm ?? ritmoDelTramo);
    const estadoC = estadoDeRitmo(ritmoAhora, objetivo);
    const lentoC = !antesC && !pausadoDesde && estadoC?.estado === 'lento';
    const colorRitmo = antesC || !estadoC ? '#fff' : estadoC.estado === 'bien' ? VERDE_OSCURO : AMBAR_OSCURO;
    const metaTxt = meta >= 1000 ? `${meta / 1000} km` : `${meta} m`;
    const abrePausa = () => { if (!pausadoDesde) alternaPausa(); setHojaPausa(true); };
    const grandeC = (valor, etiqueta, color = '#fff') => (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 'clamp(64px, 22vw, 88px)', fontWeight: 800, letterSpacing: -3, lineHeight: 1, color, ...NUM_STYLE }}>{valor}</span>
        <span style={{ fontSize: 17, fontWeight: 500, color: '#8A8F9C' }}>{etiqueta}</span>
      </div>
    );
    let botonesC;
    if (antesC) botonesC = [{ t: '▶ Empezar', bg: '#2F5BFF', flex: 1, on: arranca }];
    else if (lleno) botonesC = [{ t: 'Seguir', bg: '#2F5BFF', flex: 1, on: () => onTermina(final) }];
    else if (auto && !atorado) botonesC = [{ t: pausadoDesde ? '▶ Seguir' : '❚❚ Pausar', bg: '#1C1D22', flex: 1, on: abrePausa }];
    else botonesC = [{ t: '❚❚ Pausar', bg: '#1C1D22', flex: 1, on: abrePausa }, { t: '✓ Llegué', bg: '#2F5BFF', flex: 1.5, on: llegue }];
    return (
      <div role="group" aria-label={paso.nombre} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 18px 20px', color: '#fff', background: '#000', fontFamily: FONT }}>
        {(hojaPausa || (pausadoDesde && fase === 'corriendo')) && opciones && (
          <HojaDePausa enPausa={!!pausadoDesde} seguir={pausadoDesde ? '▶ Seguir' : 'Volver'} titulo={`${pausadoDesde ? 'En pausa · ' : ''}${titulo || paso.nombre}`} tiempo={tiempoTotal}
            onSeguir={() => { if (pausadoDesde) alternaPausa(); setHojaPausa(false); }}
            opciones={{ ...opciones, onSaltar: () => { setHojaPausa(false); termina(distancia); }, onAnterior: () => { setHojaPausa(false); opciones.onAnterior?.(); }, onTerminar: () => { setHojaPausa(false); opciones.onTerminar?.(); } }} />
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button type="button" onClick={onLista} className="kp-press" style={{ height: 38, padding: '0 12px', borderRadius: 12, border: 'none', background: '#1C1D22', color: '#fff', display: 'inline-flex', alignItems: 'center', fontFamily: FONT, fontSize: 14, fontWeight: 800, cursor: 'pointer' }}>☰ Workout</button>
          {antesC && tiempoTotal ? <span style={{ fontSize: 16, fontWeight: 700, color: '#8A8F9C', ...NUM_STYLE }}>Sesión {tiempoTotal}</span> : <span />}
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setVerMapa(true)} aria-label="Ver el mapa" className="kp-press" style={{ width: 38, height: 38, borderRadius: 19, border: 'none', background: '#1C1D22', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><MapPin size={17} /></button>
            {opciones && <button type="button" onClick={() => setHojaPausa(true)} aria-label="Más opciones" className="kp-press" style={{ width: 38, height: 38, borderRadius: 19, border: 'none', background: '#1C1D22', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 16, fontWeight: 900, cursor: 'pointer' }}>···</button>}
          </span>
        </div>
        {lentoC && objetivo && <div role="alert" style={{ marginTop: 12, padding: '11px 13px', borderRadius: 16, background: '#FFB020', color: '#111318', fontSize: 15, fontWeight: 800 }}>Vas lento · sube a {textoDeRitmo(objetivo.min)}–{textoDeRitmo(objetivo.max)}</div>}
        {antesC && pastilla && (pastilla.texto || pastilla.gris) && (
          <button type="button" onClick={pastilla.onClick ?? undefined} disabled={!pastilla.onClick} className="kp-press" style={{ alignSelf: 'center', marginTop: 10, height: 30, padding: '0 12px', borderRadius: 999, border: 'none', background: '#1C1D22', color: pastilla.gris ? '#9AA0AE' : '#fff', fontFamily: FONT, fontSize: 13, fontWeight: 800, cursor: pastilla.onClick ? 'pointer' : 'default' }}>
            {pastilla.gris ?? `${pastilla.texto} ›`}
          </button>
        )}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
          {fase === 'cuenta' ? grandeC(String(cuenta), 'Prepárate') : (
            <>
              {grandeC(relojDe(Math.floor(seg)), lleno ? 'Completado' : pausadoDesde ? 'En pausa' : 'Tiempo', '#FF4D6A')}
              {grandeC(antesC ? '--:--' : textoDeRitmo(ritmoAhora), 'Ritmo /km', colorRitmo)}
              {grandeC((distancia / 1000).toFixed(2), 'Kilómetros')}
              {pulso != null && <span style={{ fontSize: 18, fontWeight: 800, color: '#FF4D6A', ...NUM_STYLE }}>♥ {pulso} lpm</span>}
            </>
          )}
        </div>
        <span style={{ alignSelf: 'center', marginBottom: 14, fontSize: 14, fontWeight: 700, color: '#8A8F9C', ...NUM_STYLE }}>Meta {metaTxt}</span>
        <div style={{ display: 'flex', gap: 10, paddingBottom: 'var(--zona-abajo)' }}>
          {botonesC.map((b) => (
            <button key={b.t} type="button" onClick={b.on} className="kp-press" style={{ flex: b.flex, height: 72, borderRadius: 36, border: 'none', background: b.bg, color: '#fff', fontFamily: FONT, fontSize: 20, fontWeight: 800, cursor: 'pointer' }}>{b.t}</button>
          ))}
        </div>
      </div>
    );
  }

  /* ---------- LA PANTALLA DEL TRAMO (4 dic 2026, tablero «Trabajos») ----------
     Una sola pieza, dos colores: la INTERACTIVA (clara; mide el reloj; pendiente de revisión) y la NEGRA (mide el teléfono). Antes de salir: título,
     tramos, la meta en un círculo, nota del coach y «Sigue». En el tramo, poca cosa: lo que falta (Automático, el círculo se llena) o el tiempo (Manual),
     tres datos chicos y los botones. La negra conserva el botón del mapa de la barra. */
  if ((interactiva || (oscura && fin)) && !verMapa) {
    const os = !interactiva;
    const T = os
      ? { fondo: 'transparent', tinta: '#fff', tenue: '#8A8F9C', caja: '#1C1D22', sombra: 'none', pista: '#24262D', pistaLlena: '#24262D', arco: '#FF4D6A', rotulo: '#8A8F9C',
        hecho: '#FF4D6A', actualBg: 'rgba(255,77,106,.20)', actualAro: '0 0 0 3px #FF4D6A, 0 0 0 7px rgba(255,77,106,.20)', falta: 'inset 0 0 0 2px rgba(255,255,255,.22)', // estilo-ok: el anillo de un tramo que falta, como en el dibujo
        azul: '#2F5BFF', gris: '#1C1D22', verde: '#2BD69A', ambar: '#FFB020', pulso: '#FF4D6A', pastilla: '#fff' }
      : { fondo: '#F4F5F8', tinta: '#111318', tenue: '#6B7280', caja: '#fff', sombra: '0 1px 3px rgba(17,19,24,.06)', pista: '#E5E7EB', pistaLlena: '#E8ECFD', arco: '#1E40E0', rotulo: '#6B6585',
        hecho: '#1E40E0', actualBg: '#E8ECFD', actualAro: '0 0 0 3px #1E40E0, 0 0 0 7px rgba(30,64,224,.14)', falta: 'inset 0 0 0 2px rgba(17,19,24,.16)', // estilo-ok: el anillo de un tramo que falta, como en el dibujo
        azul: LT.blue, gris: '#fff', verde: '#00A372', ambar: '#E07B00', pulso: '#DC2626', pastilla: '#1733B8' };
    const antesI = fase === 'antes';
    const auto = fin === AUTOMATICO;
    const caja = { background: T.caja, boxShadow: T.sombra };
    const tam = antesI ? (videoAntes ? 160 : notaCoach ? 190 : 224) : 288;
    const pct = lleno ? 100 : Math.round(avance.parte * 100);
    const llena = !antesI && auto;
    // En Manual sin nada que mida (el teléfono se quedó quieto), lo grande es el tiempo; con algo midiendo también se ve «llevas».
    let etiqueta; let numero; let unidad = '';
    if (fase === 'cuenta') { etiqueta = 'Prepárate'; numero = String(cuenta); }
    else if (antesI) { etiqueta = 'Tu meta'; numero = String(meta); unidad = 'm'; }
    else if (lleno) { etiqueta = 'Completado'; numero = relojDe(final.seg); }
    else if (auto) { etiqueta = pausadoDesde ? 'En pausa · faltan' : 'Faltan'; numero = String(avance.faltan); unidad = 'm'; }
    else { etiqueta = pausadoDesde ? 'En pausa · tiempo' : 'Tiempo'; numero = relojDe(Math.floor(seg)); }
    const cTramo = vaTarde ? T.ambar : (metaS && distancia >= 20 ? T.verde : T.tinta);
    const datoRitmo = { v: textoDeRitmo(ritmoDelTramo), l: 'ritmo /km', c: T.tinta };
    const datoMeta = metaS ? { v: relojDe(metaS), l: 'meta', c: T.tenue } : datoRitmo;
    const datos = antesI || fase === 'cuenta' ? [] : [
      auto ? { v: relojDe(Math.floor(seg)), l: 'este tramo', c: cTramo } : { v: `${Math.round(distancia)} m`, l: 'llevas', c: T.tinta },
      datoMeta,
      ...(pulso != null ? [{ v: `♥ ${pulso}`, l: 'pulso', c: T.pulso }] : []),
    ];
    const nAhora = paso.vuelta ?? 1; const deN = paso.vueltas ?? 1;
    const rotulo = paso.sprints ? 'Sprint' : 'Tramo';
    const circulos = Array.from({ length: deN }, (_, i) => ({ hecho: i < nAhora - 1 || (i === nAhora - 1 && lleno), actual: i === nAhora - 1 && !lleno }));
    const abrePausa = () => { if (!pausadoDesde) alternaPausa(); setHojaPausa(true); };
    // Los botones. Negra: redondos de 72 px (azul y gris). Clara: el grande y, en Manual, la pausa cuadrada.
    let grande; let ayuda = ''; let fondoG = T.azul; let tintaG = '#fff'; let sombraG = 'none'; let alTocar;
    if (antesI) { grande = '▶ Empezar'; ayuda = interactiva ? 'aquí o en tu reloj' : ''; alTocar = arranca; }
    else if (fase === 'cuenta') { grande = 'Cancelar'; fondoG = T.gris; tintaG = T.tinta; alTocar = () => setFase('antes'); }
    else if (lleno) { grande = 'Seguir'; alTocar = () => onTermina(final); }
    else if (auto && !atorado) { grande = '❚❚ Pausar'; fondoG = T.gris; tintaG = os ? '#fff' : '#111318'; sombraG = os ? 'none' : '0 1px 3px rgba(17,19,24,.08)'; alTocar = abrePausa; }
    else { grande = '✓ Llegué'; alTocar = llegue; }
    const pausaAparte = fase === 'corriendo' && (!auto || atorado) && !lleno;
    return (
      <div role="group" aria-label={paso.nombre} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12, padding: '0 18px 20px', background: T.fondo, color: T.tinta, fontFamily: FONT }}>
        {(hojaPausa || (pausadoDesde && fase === 'corriendo')) && opciones && (
          <HojaDePausa clara={!os} enPausa={!!pausadoDesde} seguir={pausadoDesde ? '▶ Seguir' : 'Volver'}
            titulo={`${pausadoDesde ? 'En pausa · ' : ''}${titulo || paso.nombre}${deN > 1 ? ` · ${rotulo} ${nAhora} de ${deN}` : ''}`} tiempo={tiempoTotal}
            onSeguir={() => { if (pausadoDesde) alternaPausa(); setHojaPausa(false); }}
            opciones={{ ...opciones, onSaltar: () => { setHojaPausa(false); termina(distancia); }, onAnterior: () => { setHojaPausa(false); opciones.onAnterior?.(); }, onTerminar: () => { setHojaPausa(false); opciones.onTerminar?.(); } }} />
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button type="button" onClick={onLista} className="kp-press" style={{ height: 36, padding: '0 12px', borderRadius: 12, border: 'none', ...caja, display: 'inline-flex', alignItems: 'center', gap: 7, fontFamily: FONT, fontSize: 14, fontWeight: 800, color: T.tinta, cursor: 'pointer' }}>☰ Workout</button>
          {antesI && tiempoTotal ? <span style={{ fontSize: os ? 16 : 20, fontWeight: os ? 700 : 800, color: os ? T.tenue : T.tinta, whiteSpace: 'nowrap', ...NUM_STYLE }}>{os ? `Sesión ${tiempoTotal}` : tiempoTotal}</span> : <span />}
          <span style={{ display: 'flex', gap: 8 }}>
            {os && <button type="button" onClick={() => setVerMapa(true)} aria-label="Ver el mapa" className="kp-press" style={{ width: 38, height: 38, borderRadius: 19, border: 'none', background: T.caja, color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><MapPin size={17} /></button>}
            {opciones && <button type="button" onClick={() => setHojaPausa(true)} aria-label="Más opciones" className="kp-press" style={{ width: 38, height: 38, borderRadius: 19, border: 'none', ...caja, display: 'grid', placeItems: 'center', fontSize: 16, fontWeight: 900, color: T.tinta, cursor: 'pointer' }}>···</button>}
          </span>
        </div>
        {antesI && (
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              {encabezado && <span style={{ fontSize: 13.5, fontWeight: 700, color: T.tenue }}>{encabezado}</span>}
              <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.05, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{titulo || paso.nombre}</span>
            </div>
            {pastilla && (pastilla.texto || pastilla.gris) && (
              <button type="button" onClick={pastilla.onClick ?? undefined} disabled={!pastilla.onClick} className="kp-press"
                style={{ flexShrink: 0, height: 30, padding: '0 11px', borderRadius: 999, border: 'none', ...caja, display: 'inline-flex', alignItems: 'center', color: pastilla.gris ? '#9AA0AD' : T.pastilla, fontFamily: FONT, fontSize: 12.5, fontWeight: 800, whiteSpace: 'nowrap', cursor: pastilla.onClick ? 'pointer' : 'default' }}>
                {pastilla.gris ?? `${pastilla.texto} ›`}
              </button>
            )}
          </div>
        )}
        {vaTarde && <div role="alert" style={{ padding: '11px 13px', borderRadius: 16, background: '#FFB020', color: '#111318', fontSize: 15, fontWeight: 800 }}>Vas tarde para {relojDe(metaS)} · sube</div>}
        {perdido && os && (
          <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ background: 'rgba(255,176,32,.14)', color: T.ambar, borderRadius: 14, padding: '10px 12px', fontSize: 14, fontWeight: 700, lineHeight: 1.35 }}>Perdimos la señal. Llevas unos {Math.round(distancia)} m de {meta}.</div>
            <div style={{ display: 'flex', gap: 8 }}><BotonOscuro onClick={() => setEsperando(true)}>Esperar señal</BotonOscuro><BotonOscuro azul ancho onClick={() => termina(distancia)}>Terminar el tramo</BotonOscuro></div>
            {onAnotar && <BotonOscuro onClick={() => onAnotar({ metros: distancia, seg: Math.round(seg) })}>Anotar a mano</BotonOscuro>}
          </div>
        )}
        {deN > 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: antesI ? 'flex-start' : 'center' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: T.rotulo }}>{rotulo}</span>
              <span style={{ fontSize: 30, fontWeight: 900, letterSpacing: -0.6, lineHeight: 1, ...NUM_STYLE }}>{nAhora}</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: T.rotulo }}>de {deN}</span>
            </div>
            <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 4 }}>
              {circulos.map((c, i) => (
                <span key={i} style={{ width: 26, height: 26, borderRadius: '50%', display: 'grid', placeItems: 'center', color: '#fff', fontSize: 13, fontWeight: 900, background: c.hecho ? T.hecho : c.actual ? T.actualBg : 'transparent', boxShadow: c.hecho ? 'none' : c.actual ? T.actualAro : T.falta }}>{c.hecho ? '✓' : ''}</span>
              ))}
            </div>
          </div>
        )}
        {antesI && videoAntes && <div style={{ borderRadius: 18, overflow: 'hidden', maxHeight: 120 }}>{videoAntes}</div>}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '4px 0 2px', ...(os ? { flex: 1, justifyContent: 'center' } : null) }}>
          <div style={{ position: 'relative', width: tam, height: tam, maxWidth: '78vw', maxHeight: '78vw' }}>
            <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
              <circle cx="50" cy="50" r="45" fill="none" stroke={llena ? T.pistaLlena : T.pista} strokeWidth={antesI ? 6 : 5} />
              {(llena || lleno) && pct > 0 && <circle cx="50" cy="50" r="45" fill="none" stroke={T.arco} strokeWidth={antesI ? 6 : 5} strokeLinecap="round" pathLength="100" strokeDasharray={`${pct} 100`} style={{ transition: 'stroke-dasharray .4s' }} />}
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <span style={{ fontSize: antesI ? 14 : 17, fontWeight: 700, color: T.tenue }}>{etiqueta}</span>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontSize: antesI ? (videoAntes ? 48 : notaCoach ? 56 : 66) : 92, fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 1, ...NUM_STYLE }}>{numero}</span>
                {unidad && <span style={{ fontSize: antesI ? 22 : 28, fontWeight: 700, color: T.tenue }}>{unidad}</span>}
              </span>
            </div>
          </div>
          {antesI && (
            <span style={{ fontSize: os ? 16 : 15, fontWeight: 600, color: T.tenue }}>
              {auto ? <>Termina <b style={{ color: T.tinta, fontWeight: 800 }}>solo</b></> : <>Termina cuando toques <b style={{ color: T.tinta, fontWeight: 800 }}>«Llegué»</b></>}
            </span>
          )}
          {datos.length > 0 && (
            <div style={{ display: 'flex', gap: 26, justifyContent: 'center', marginTop: 4 }}>
              {datos.map((d) => (
                <div key={d.l} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                  <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1, color: d.c, ...NUM_STYLE }}>{d.v}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: T.tenue, whiteSpace: 'nowrap' }}>{d.l}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {antesI && notaCoach && (
          <div style={{ padding: '10px 13px', borderRadius: 16, background: T.caja, fontSize: 14.5, fontWeight: 700, lineHeight: 1.35, boxShadow: os ? 'none' : '0 1px 2px rgba(17,19,24,.04)' }}>
            <span style={{ fontSize: 12, fontWeight: 800, opacity: 0.6 }}>Tu coach · </span>{notaCoach}
          </div>
        )}
        {antesI && sigueTexto && (os
          ? <span style={{ fontSize: 14, fontWeight: 600, color: T.tenue }}>Sigue: <b style={{ color: '#fff' }}>{sigueTexto}</b></span>
          : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 16px', borderRadius: 18, background: '#fff', boxShadow: '0 1px 2px rgba(17,19,24,.04)' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: T.tenue }}>Sigue</span>
              <span style={{ fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sigueTexto}</span>
            </div>
          ))}
        {!os && <div style={{ flex: 1 }} />}
        <div style={{ display: 'flex', gap: 10, alignItems: 'stretch', paddingBottom: 'var(--zona-abajo)' }}>
          {pausaAparte && (os
            ? <button type="button" onClick={abrePausa} className="kp-press" style={{ flex: 1, height: 72, borderRadius: 36, border: 'none', background: T.gris, color: '#fff', fontFamily: FONT, fontSize: 20, fontWeight: 800, cursor: 'pointer' }}>❚❚ Pausar</button>
            : <button type="button" onClick={abrePausa} aria-label="Pausar" className="kp-press" style={{ width: 72, height: 72, flex: 'none', borderRadius: 26, border: 'none', background: '#fff', display: 'grid', placeItems: 'center', fontFamily: FONT, fontSize: 18, fontWeight: 800, color: '#111318', boxShadow: '0 1px 3px rgba(17,19,24,.08)', cursor: 'pointer' }}>❚❚</button>)}
          <button type="button" onClick={alTocar} className="kp-press" style={{ flex: pausaAparte && os ? 1.5 : 1, minHeight: 72, borderRadius: os ? 36 : 26, border: 'none', background: fondoG, color: tintaG, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, boxShadow: sombraG, fontFamily: FONT, cursor: 'pointer' }}>
            <span style={{ fontSize: os ? 20 : 23, fontWeight: 800 }}>{grande}</span>
            {ayuda && <span style={{ fontSize: 12.5, fontWeight: 700, opacity: 0.85 }}>{ayuda}</span>}
          </button>
        </div>
      </div>
    );
  }
  if (oscura) {
    const ritmoTxt = textoDeRitmo(lleno ? ritmoPromedio : vivo.ritmoSKm);
    const colorRitmo = !estado || lleno ? '#fff' : estado.estado === 'bien' ? VERDE_OSCURO : AMBAR_OSCURO;
    const faltan = antesDeSalir ? meta : (lleno ? final.metros : avance.faltan);
    const enKm = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);
    const segFinal = lleno ? final.seg : null;
    const enSeg = (x) => (x < 60 ? `${Math.round(x * 10) / 10} seg` : relojDe(x));
    const senalTxt = { lista: 'GPS listo', buscando: 'Buscando GPS…', negado: 'Sin permiso de ubicación', sin_senal: 'Sin señal de GPS', no_hay: 'Sin GPS' }[senal];
    const logro = lleno && limiteSeg ? segFinal <= limiteSeg : null;
    const estadoTxt = { bien: '✓ En tu ritmo', lento: `Vas lento · sube a ${objetivo ? `${textoDeRitmo(objetivo.min)}–${textoDeRitmo(objetivo.max)}` : ''}`, rapido: `Vas rápido · baja a ${objetivo ? `${textoDeRitmo(objetivo.min)}–${textoDeRitmo(objetivo.max)}` : ''}` }[estado?.estado];
    const botones = (() => {
      if (fase === 'llego') return (<><BotonOscuro onClick={() => onAnotar?.(final)}>Cambiar</BotonOscuro><BotonOscuro azul ancho onClick={() => onTermina(final)}>Seguir</BotonOscuro></>);
      if (fase === 'antes') {
        const sinGps = senal === 'no_hay' || senal === 'negado';
        return (<>{onSinGps && <BotonOscuro onClick={onSinGps}><MapPin size={17} /> Sin GPS</BotonOscuro>}<BotonOscuro azul ancho onClick={() => { if (!sinGps) arranca(); }}><Play size={17} fill="#fff" /> {sinGps ? 'Sin señal' : 'Empezar'}</BotonOscuro></>);
      }
      if (perdido) return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
          <div role="alert" style={{ background: 'rgba(255,176,32,.14)', color: AMBAR_OSCURO, borderRadius: 14, padding: '10px 12px', fontSize: 14, fontWeight: 700, lineHeight: 1.35 }}>Perdimos la señal. Llevas unos {Math.round(vivo.distanciaM)} m de {meta}. Lo recorrido se guardó.</div>
          <div style={{ display: 'flex', gap: 8 }}><BotonOscuro onClick={() => setEsperando(true)}>Esperar señal</BotonOscuro><BotonOscuro azul ancho onClick={() => termina(vivo.distanciaM)}>Terminar el tramo</BotonOscuro></div>
          {onAnotar && <BotonOscuro onClick={() => onAnotar({ metros: vivo.distanciaM, seg: Math.round(seg) })}>Anotar a mano</BotonOscuro>}
        </div>
      );
      if (fase === 'cuenta') return (<BotonOscuro onClick={() => setFase('antes')}>Cancelar</BotonOscuro>);
      return (<><BotonOscuro azul ancho onClick={() => { if (!pausadoDesde) alternaPausa(); setHojaPausa(true); }}>{pausadoDesde ? <><Play size={17} fill="#fff" /> Seguir</> : <><Pause size={17} fill="#fff" /> Pausar</>}</BotonOscuro>{fin === MANUAL && <BotonOscuro azul ancho onClick={llegue}><Check size={17} strokeWidth={3} /> Llegué</BotonOscuro>}{!fin && <BotonOscuro onClick={() => termina(vivo.distanciaM)} label="Terminar este tramo y pasar al siguiente">Siguiente</BotonOscuro>}</>);
    })();
    if (verMapa) {
      return (
        <div style={{ position: 'relative', flex: 1, minHeight: 0, background: NEGRO, color: '#fff', fontFamily: FONT }}>
          <div style={{ position: 'absolute', inset: 0 }}><MapaDeCarrera muestras={muestras.length || !aqui ? muestras : [aqui]} sigue={fase !== 'llego'} alto="100%" redondo={false} puntoAzul /></div>
          <div style={{ position: 'absolute', left: 16, right: 16, top: 0 }}><BarraOscura tiempo={tiempoTotal} onLista={onLista} onMapa={() => setVerMapa(false)} mapaAbierto /></div>
          <div style={{ position: 'absolute', left: 12, right: 12, bottom: 82, background: '#0D0E12', borderRadius: 18, padding: '11px 14px' }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#9AA0AE' }}>{enQueVa?.titulo}{enQueVa?.detalle ? ` · ${enQueVa.detalle}` : ''}</div>
            <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 6, textAlign: 'center' }}>
              <div><div style={{ fontSize: 26, fontWeight: 800, ...NUM_STYLE }}>{faltan} m</div><div style={{ fontSize: 11.5, color: TENUE, fontWeight: 600 }}>{antesDeSalir ? 'La meta' : 'Te faltan'}</div></div>
              <div><div style={{ fontSize: 26, fontWeight: 800, color: colorRitmo, ...NUM_STYLE }}>{ritmoTxt}</div><div style={{ fontSize: 11.5, color: TENUE, fontWeight: 600 }}>Ritmo (/km)</div></div>
            </div>
          </div>
          <div style={{ position: 'absolute', left: 12, right: 12, bottom: 14, display: 'flex', gap: 8 }}>{botones}</div>
        </div>
      );
    }
    return (
      <div role="group" aria-label={paso.nombre} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '0 16px 14px', background: NEGRO, color: '#fff', fontFamily: FONT }}>
        {(hojaPausa || (pausadoDesde && fase === 'corriendo')) && opciones && (
          <HojaDePausa enPausa={!!pausadoDesde} seguir={pausadoDesde ? 'Seguir' : 'Volver'} titulo={pausadoDesde ? `En pausa · ${enQueVa?.titulo ?? paso.nombre}` : (enQueVa?.titulo ?? paso.nombre)} tiempo={tiempoTotal} onSeguir={() => { if (pausadoDesde) alternaPausa(); setHojaPausa(false); }}
            opciones={{ ...opciones, onSaltar: () => { setHojaPausa(false); termina(vivo.distanciaM); }, onAnterior: () => { setHojaPausa(false); opciones.onAnterior?.(); }, onTerminar: () => { setHojaPausa(false); opciones.onTerminar?.(); }, telefono: opciones.telefono ? { ...opciones.telefono, onCambia: () => { setHojaPausa(false); opciones.telefono.onCambia(); } } : null }} />
        )}
        {/* «···» (23 nov 2026): las opciones sin parar el tramo. «Pausar» sigue parándolo. */}
        <BarraOscura tiempo={tiempoTotal} onLista={onLista} onMapa={() => setVerMapa(true)} onMas={opciones ? () => setHojaPausa(true) : null} />
        {pastilla && <PastillaDelTramo {...pastilla} />}
        {fuera && estadoTxt && (
          <div role="alert" style={{ marginTop: 12, background: AMBAR_OSCURO, color: '#111318', borderRadius: 16, padding: '10px 12px', fontWeight: 800, fontSize: 15 }}>{estadoTxt}</div>
        )}
        {enQueVa && <EnQueVa {...enQueVa} parte={lleno ? 1 : avance.parte} />}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 18 }}>
          {fase === 'cuenta' ? <Numero valor={cuenta} etiqueta="Prepárate" tam={140} /> : lleno ? (
            <>
              {fin && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 17, fontWeight: 800, color: VERDE_OSCURO }}><Check size={18} strokeWidth={3} /> Completado</span>}
              <Numero valor={enSeg(segFinal)} etiqueta={limiteSeg ? `Límite: ${enSeg(limiteSeg)}` : `${final.metros} m`} tam={76} color={logro === false ? AMBAR_OSCURO : logro ? VERDE_OSCURO : '#fff'} />
              {logro !== null && <span style={{ fontSize: 13.5, fontWeight: 800, borderRadius: 99, padding: '6px 12px', background: logro ? 'rgba(43,214,154,.16)' : 'rgba(255,176,32,.16)', color: logro ? VERDE_OSCURO : AMBAR_OSCURO }}>{logro ? `Lo lograste · ${enSeg(limiteSeg - segFinal)} abajo` : `${enSeg(segFinal - limiteSeg)} arriba del límite`}</span>}
              {sigueSolo && segResultado > 0 && <span style={{ fontSize: 13, color: TENUE, fontWeight: 700 }}>Sigue solo en unos segundos</span>}
            </>
          ) : (
            <>
              {fin && !antesDeSalir && !midiendo
                ? <Numero valor={`${meta} m`} etiqueta={pausadoDesde ? 'En pausa · la meta' : 'La meta · toca «Llegué» al terminar'} tam={meta >= 1000 ? 64 : 76} />
                : <Numero valor={`${faltan} m`} etiqueta={antesDeSalir ? `${senalTxt ?? ''} · la meta` : (pausadoDesde ? 'En pausa · faltan' : fin ? 'Faltan' : 'Te faltan')} tam={faltan >= 1000 ? 64 : 76} />}
              {fin === AUTOMATICO && !antesDeSalir && <span style={{ fontSize: 13.5, color: TENUE, fontWeight: 700 }}>{textoDelFinAutomatico(paso.termina ? paso : { termina: { cantidad: meta, unidad: 'm' } })}</span>}
              {!antesDeSalir && (
                <Numero valor={ritmoTxt} etiqueta={objetivo ? `Ritmo (/km) · pedido ${textoDeRitmo(objetivo.min)}–${textoDeRitmo(objetivo.max)}` : 'Ritmo (/km)'} tam={54} color={colorRitmo}>
                  {estado && <span style={{ display: 'inline-block', marginTop: 7, fontSize: 12.5, fontWeight: 800, borderRadius: 99, padding: '4px 10px', background: estado.estado === 'bien' ? 'rgba(43,214,154,.16)' : 'rgba(255,176,32,.16)', color: colorRitmo }}>{estado.estado === 'bien' ? '✓ En tu ritmo' : estado.estado === 'lento' ? 'Más lento' : 'Más rápido'}</span>}
                </Numero>
              )}
              <div style={{ display: 'flex', gap: 26, justifyContent: 'center' }}>
                {fin && midiendo && !antesDeSalir && <Numero valor={`${Math.round(vivo.distanciaM || 0)} m`} etiqueta="llevas" tam={28} />}
                <Numero valor={enKm(kmTotalesAntes + (vivo.distanciaM || 0))} etiqueta="total" tam={28} />
                <Numero valor={relojDe(seg)} etiqueta="este tramo" tam={28} />
                {pulso != null && <Numero valor={pulso} etiqueta="pulso" tam={28} />}
              </div>
            </>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <NotaOscura texto={paso.nota} />
          {sigue && <Sigue titulo={paso.sinParar ? 'Sigue, sin parar' : 'Sigue'} nombre={sigue.nombre} detalle={sigue.detalle} />}
          <div style={{ display: 'flex', gap: 8 }}>{botones}</div>
        </div>
      </div>
    );
  }

  const textoDeSenal = { lista: 'GPS listo', buscando: 'Buscando GPS…', negado: 'Sin permiso de ubicación', sin_senal: 'Sin señal de GPS', no_hay: 'Sin GPS' }[senal];
  return (
    <div role="group" aria-label={paso.nombre} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', fontFamily: FONT, color: LT.text }}>
      {cabecera}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <div style={{ maxWidth: 520, margin: '0 auto', padding: '8px 18px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tarjetaDeColor}
          {!antesDeSalir && !lleno && <MedidorDeRitmo estado={estado} objetivo={objetivo} ritmoSKm={vivo.ritmoSKm} />}
          {mapita}
          {!antesDeSalir && cuadritos}
          {fase === 'antes' && (
            <div style={{ ...caja, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 14.5, fontWeight: 600, color: LT.text2 }}>
              {senal === 'buscando' ? <Loader2 size={16} className="spin" /> : <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 5, background: senal === 'lista' ? VERDE : AMBAR }} />}
              <span role="status">{textoDeSenal}{arrancaSolo && senal !== 'negado' && senal !== 'no_hay' ? ' · sales solo en cuanto esté listo' : ''}</span>
            </div>
          )}
          {siguiente && <div style={{ fontSize: 14, fontWeight: 600, color: LT.text2, padding: '0 2px' }}>Siguiente: <b style={{ color: LT.text }}>{siguiente}</b></div>}
        </div>
      </div>
      <div style={{ flexShrink: 0, padding: '8px 0 calc(12px + var(--zona-abajo))' }}>
        <div style={{ maxWidth: 520, margin: '0 auto', padding: '0 18px', display: 'flex', flexWrap: 'wrap', gap: 10 }}>{pie}</div>
      </div>
      {fase === 'cuenta' && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(244,245,248,0.82)', zIndex: DENTRO.medio }} aria-live="assertive">
          <div style={{ width: 190, height: 190, borderRadius: 95, background: colorDelTipo, color: BLANCO, display: 'grid', placeItems: 'center', fontSize: 104, fontWeight: 900, ...NUM_STYLE }}>{cuenta}</div>
        </div>
      )}
    </div>
  );
}
