import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { calientaVideosDeFuera, ligaExterna } from '@/lib/videos';
import { createPortal } from 'react-dom';
import { AnotaTiempo, DescansoOscuro, NEGRO, PantallaDeCardio, TardoClaro } from '@/features/training/PantallaDeCardio';
import { PasoDeLejos } from '@/features/training/PasoDeLejos';
import { caraDelPaso, esDeNumeros, pantallaDelPaso, pantallaDelTramo } from '@/lib/caraDelPaso';
import { conHibrido } from '@/lib/hibridoAlAtleta';
import { cuentaDelPaso, descansoDelPaso } from '@/lib/enQueVas';
import { LT, FONT } from '@/lib/theme';
import { useCuerpoQuieto } from '@/lib/useCuerpoQuieto';
import { usePantallaEncendida } from '@/lib/pantallaEncendida';
import {
  abreAjustes, avisaCuandoTermine, permisoDeAvisos, pidePermisoDeAvisos, quitaAviso, vibra, AVISO_DE_DESCANSO, AVISO_DE_CRONOMETRO,
} from '@/lib/avisosNativos';
import { escuchaPantallaBloqueada, leePendientes, muestraEnPantallaBloqueada, quitaDePantallaBloqueada, terminaConResumen } from '@/lib/pantallaBloqueada';
import {
  aplicaAcciones, avisoDelDescanso, colaDeLaTarjeta, ejerciciosDistintos, tarjetaDeDescanso, tarjetaDeSerie, tarjetaDeTerminado, tarjetaEnPausa, tiemposAlPausar,
} from '@/lib/tarjetaEnVivo';
import {
  accionesGuardadasDelReloj, confirmaAccionesDelReloj, elRelojTiene, enviaAlReloj, escuchaReloj, mandaSesionAlReloj, ponGuiaAbierta, recibiElToque, reenviaAlReloj, sueltaElReloj, terminaEnReloj,
} from '@/lib/relojApple';
import { MAX_PASOS_DE_LA_GUIADA, sesionParaElReloj } from '@/lib/relojSinTelefono';
import { SENAL_AL_EMPEZAR, avisosDelReloj, cuentaDesde, llegoSenal, noAbrio, revisaSenal } from '@/lib/avisosDelReloj';
import { anotaFalla } from '@/lib/fallasDeLaApp';
import { aplicaLoDelReloj, colaDelReloj, descansoAlReloj, leeToqueDelReloj, listoEnElReloj, pasaSoloPorTiempo, ultimaMarcada } from '@/lib/relojGuiado';
import { preparaAudio, pitido } from '@/lib/pitidos';
import { isLoadedExercise, sinDuracion } from '@/lib/training-utils';
import { aKilos, desdeKilos, etiquetaUnidad } from '@/lib/unidades';
import { FORMATOS, textoDeResultado, tramosDeTrabajo, vistaDe } from '@/lib/formatos';
import { anotadoEnVuelta } from '@/lib/porVuelta';
import { textoDeHecho } from '@/lib/medidas';
import { palabrasDelEntreno } from '@/lib/entrenoPalabras';
import { FUNCIONES } from '@/lib/funciones';
import { relojAMedias } from '@/lib/relojGuardado';
import { AMBOS, SOLO_TELEFONO, entrenasCon, useRelojEmparejado } from '@/lib/entrenasCon';
import { AUTOMATICO, MANUAL, esTramoLargo, finDeTramoDeLaSesion, finDeTramoGuardado, finDelTramo, guardaFinDeTramo, opcionesDeLaHoja, pastillaDelTramo } from '@/lib/finDeTramo';
import HojaDeOpciones from '@/components/ui/HojaDeOpciones';
import {
  cuentaDe, cuentaDelLimite, empiezaPaso, siguesEnElPaso, pausaPaso, esElUltimoPaso, iniciaEntreno, alEntrarAlPrimerPaso, pausaEntreno, reanudaEntreno, entrenoEnPausa, latidoDelEntreno, fechaDelFinal, salidaDelEntreno, sinAvance, marcaListo, masDescanso as sumaDescanso, pausaDescanso, pasosDeLaSesion, quitaCronometro, saltaPaso, terminaEntreno, vistaDelEntreno, vuelveAtras,
} from '@/lib/entreno';
import { useAviso } from '@/components/AvisoPasajero';
import {
  camposDeCambiar, cantidadPlaneada, cifrasConExplicacion, exDataTrasListo, queEsLaCifra, puntosDeVueltas, resumenDeLaSerie, segmentosDeAvance, tarjetasDeLaLista, textoDeLoPlaneado,
  tiempoTotal,
  relojDe,
} from '@/lib/entrenoDatos';
import Portada from '@/components/Portada';
import RelojDelBloque from '@/features/training/RelojDelBloque';
import ResultadoDelBloque from '@/features/training/ResultadoDelBloque';
import TarjetaDeVideo from '@/features/training/TarjetaDeVideo';
import PasoConGps from '@/features/training/PasoConGps';
import PasoPorTiempo from '@/features/training/PasoPorTiempo';
import { useRecorrido } from '@/features/training/useRecorrido';
import { kilosDelPaso as kilosDelPlan } from '@/lib/fichaDeSeries';
import { cantidadEnUnidad, esPasoConGps, METROS_PARA_GPS, metrosDelPaso, pedidoEnUnaLinea, sesionConCardio } from '@/lib/recorrido';
import { fuenteDeUbicacion } from '@/lib/ubicacion';
import { claseDe } from '@/lib/clases';
import PantallaCompleta from '@/components/PantallaCompleta';
import { useRecorridoDePantalla } from '@/lib/useRecorridoDePantalla';
import {
  AvisoDeAvisosApagados, BarraDelEntreno, CronometroDelPaso, HojaDeCambiar, HojaDeLista, HojaDeQueEs, HojaDeTecnica, PantallaAntesDeEmpezar, PantallaDeDescanso, PantallaDePaso,
  PantallaDeReloj,
} from '@/features/training/PantallasDelEntreno';

/**
 * El MODO ENTRENO a pantalla completa: «Iniciar» → un paso a la vez → descansos → el final.
 *
 * Andrés, 9 oct 2026 (EXPERIENCIA DE WORKOUTS): hacer un workout era hacer scroll por una lista. Aquí la sesión del día es una
 * secuencia: el ejercicio que toca, con su video y sus cifras, un solo botón («Listo») y, si el coach lo escribió, el descanso.
 *
 * ESTE ARCHIVO NO SABE DE PLANES NI DE BASE DE DATOS: recibe el día, el registro del atleta y funciones para escribirlo. Todo lo que
 * decide el entreno (qué paso toca, cuánto queda de un descanso, qué cuenta como hecho) lo calcula `lib/entreno.js`; lo que se dice
 * de cada paso, `lib/entrenoDatos.js`; lo que se dibuja, `PantallasDelEntreno.jsx`. Aquí solo se pegan, con tres cuidados:
 *
 *   · EL AVANCE ES UN DATO, NO UNA PANTALLA. Cada «Listo» se escribe al instante en `sesión.entreno`; no hay nada que «guardar al
 *     salir». Una llamada, el teléfono bloqueado o iOS matando la pestaña no pierden nada: al volver se calcula todo de nuevo.
 *   · «LISTO» DA POR HECHO LO PLANEADO y escribe también el registro de siempre (`exercises[idx]`: peso y reps hechas) para que el
 *     progreso, los récords y la IA sigan leyendo lo mismo. «Cambiar» solo trae lo que salió distinto (ver `exDataTrasListo`).
 *   · EL RELOJ SIRVE Y NO TE DEJA PERDIDO. Los avisos son sonidos opcionales y el tiempo total va chico y callado. Un ejercicio siempre espera tu «Listo»; lo único
 *     que sigue solo es lo que la app mide por ti: un descanso que llega a cero (avisa y pasa a lo que sigue) y un reloj al que llegas avanzando (ver abajo).
 *   · UN SOLO «EMPEZAR» POR INTENCIÓN. Andrés (9 oct 2026): «si ya le piqué a iniciar entrenamiento y se supone que tú me guías, ¿por qué no
 *     inicias el reloj?». Cuando la persona AVANZA (`llegando`: «Iniciar entreno», «Continuar entreno», «Listo», «Seguir», «Saltar») y el
 *     paso al que llega es un reloj, el reloj se abre y corre solo, con un 3, 2, 1 que se cancela (ver `conCuenta` en `RelojDelBloque`). Volver atrás,
 *     tocar un paso en «Ver todo» o recargar la app NUNCA arrancan nada: ahí sí está la pantalla del Set con su «Empezar».
 *
 * `onGrabarTecnica(paso)` (opcional) es quien graba la técnica: mientras `FUNCIONES.grabarTecnica` esté apagada, la cámara de cada paso solo dice «Pronto».
 * `medios(ex)` dice la foto y los videos de un ejercicio (`{ portada, videos }`), `oneRMs` los máximos del atleta (para pasar «78 %» a
 * kilos) y `salud` que es un paciente (sin 1RM). `sesionId` y `userId` son la llave con la que el reloj de un Set recuerda dónde iba.
 */

// La grabadora de técnica se carga solo cuando se pide (ver `features/stickers` y `features/mensajes`).
const GrabaTecnica = lazy(() => import('@/features/mensajes/GrabaTecnica'));

// La misma preferencia que el reloj de un Set: quien silenció uno, silenció los dos.
const LLAVE_DEL_SONIDO = 'tl:reloj:sonido';
// Los ejercicios para los que se eligió «Sin GPS» (pista techada, caminadora): se recuerdan en este teléfono.
const LLAVE_SIN_GPS = 'tl:sin-gps';
// Que ya abrió una vez «¿qué es?» de una cifra de esfuerzo: el globo de «Toca para saber qué es» ya no sale.
const LLAVE_QUE_ES = 'tl:que-es-visto';
const leeSonido = () => {
  try { return window.localStorage.getItem(LLAVE_DEL_SONIDO) !== 'no'; } catch { return true; }
};

// Un límite sin GPS en la pantalla de Gym («20 reps en menos de 60 seg»): su cuenta se ve en vivo (regla 19). Un sprint «de lejos» no: su ✓ llega al volver caminando.
const conLimite = (p) => !!p && p.tipo === 'ejercicio' && Number(p.limiteSeg) > 0 && caraDelPaso(p) === 'gym' && !esPasoConGps(p);

export default function EntrenoDelDia({
  dia: diaDado, aspecto, registro, onRegistro, onFormato, sesionId, userId, unidadDePeso = 'kg', oneRMs, salud = false, medios, alCerrar, alTerminado = null, destinoDeTecnica = null, idDelReloj = null,
}) {
  // Un Híbrido llega con sus ejercicios de Gym (ver `lib/hibridoAlAtleta.js`): `dia.exercises[idx]` vale igual que en Gym.
  const dia = conHibrido(diaDado);
  // La página de atrás se queda quieta mientras el entreno está abierto (ver `useCuerpoQuieto`).
  useCuerpoQuieto();
  // La pantalla no se apaga entre series: con las manos llenas de magnesio nadie la quiere tocar para despertarla.
  usePantallaEncendida(true);

  const plan = useMemo(() => pasosDeLaSesion(dia), [dia]);
  const palabras = palabrasDelEntreno(salud);
  const entreno = registro?.entreno;
  const [ahora, setAhora] = useState(() => Date.now());
  // Un paso que se tocó en la lista («Tu entreno»): se ve ese en vez del que sigue. `null` = seguir el orden.
  const [enfoque, setEnfoque] = useState(null);
  const [hoja, setHoja] = useState(null);
  /* «¿QUÉ ES?» (Andrés, 30 oct 2026): la cifra de esfuerzo (carga, RIR, RPE, zona…) se toca y una hojita dice qué significa. La primera vez que alguien ve una en
     este teléfono, un globo le dice que se puede tocar; al abrir una explicación ya no vuelve a salir. */
  const [queEs, setQueEs] = useState(null);
  const [queEsVisto, setQueEsVisto] = useState(() => { try { return window.localStorage.getItem(LLAVE_QUE_ES) === '1'; } catch { return false; } });
  const { avisa } = useAviso();
  // La técnica que se está grabando (el paso, congelado al tocar la cámara) y la última que se mandó de cada paso: `{ [clave]: idDeLaTécnica }`.
  const [grabandoTecnica, setGrabandoTecnica] = useState(null);
  const [tecnicasMandadas, setTecnicasMandadas] = useState({});
  // `reloj`: la persona tocó «Empezar» en la pantalla del Set (corre ya). `llegando`: lo último que hizo fue AVANZAR; empieza en `true` porque este entreno solo
  // se abre con el botón «Iniciar entreno» o «Continuar entreno» del día. `cerradoEn`: el Set cuyo reloj cerró a mano, para que no se vuelva a abrir solo.
  const [reloj, setReloj] = useState(false);
  const [llegando, setLlegando] = useState(true);
  // `avanzo`: lo último fue un «Listo», un «Saltar» o un descanso que acabó solo (no abrir o retomar la sesión). Regla 19: solo así el reloj de lo que sigue arranca solo.
  const [avanzo, setAvanzo] = useState(false);
  const [cerradoEn, setCerradoEn] = useState(null);
  const [anotando, setAnotando] = useState(false);
  const [sonido, setSonido] = useState(leeSonido);
  // «Antes de empezar»: las notas de la sesión y su clase, solo si hay y todavía no se ha hecho nada.
  // Lo que el coach dejó para TODA la sesión. Deporte (23 nov 2026) trae además «Lo que necesita» y su nota: van aquí, en «Antes de empezar».
  const notasDeLaSesion = useMemo(() => [
    ...(Array.isArray(dia.notes) ? dia.notes : []),
    dia.deporte?.necesita ? `Lo que necesitas: ${dia.deporte.necesita}` : null,
    dia.deporte?.nota ?? null,
    dia.claseExtra?.necesita ? `Lo que necesitas: ${dia.claseExtra.necesita}` : null,
    dia.claseExtra?.nota ?? null,
  ].map((n) => String(n ?? '').trim()).filter(Boolean), [dia]);
  const claseDeLaSesion = claseDe(dia);
  // EL GPS (23 oct 2026, ver `lib/recorrido.js`): el recorrido en silencio (siempre, desde el 3 dic 2026), y los pasos de 200 m o más con mapa. `cerradoGps`: el paso en
  // que cerró el mapa (se ve el paso normal); `sinGps`: los ejercicios para los que eligió «Sin GPS» (se recuerda en este teléfono); `medidoGps`: lo que midió el
  // GPS cuando pidió anotarlo a mano (arranca ahí).
  // ¿La sesión trae cardio (de cualquier tipo)? Decide si una línea de menos de 200 m se guarda (ver `rutaDelEntreno`).
  const conCardio = useMemo(() => sesionConCardio(plan), [plan]);
  const [cerradoGps, setCerradoGps] = useState(null);
  const [sinGps, setSinGps] = useState(() => { try { return JSON.parse(window.localStorage.getItem(LLAVE_SIN_GPS) ?? '{}') ?? {}; } catch { return {}; } });
  const [medidoGps, setMedidoGps] = useState(null);
  /* EL GPS VIVO TODO EL ENTRENO (auditoría del GPS, 27 oct 2026): si la sesión tiene pasos de 200 m o más o lapsos por distancia, se queda una escucha
     abierta mientras el entreno está en curso (`hayEntreno`, 16 dic 2026; antes desde que se abría). Así el teléfono no apaga el GPS en los descansos ni entre un sprint y otro, y cada uno arranca con señal.
     Los puntos de esta escucha no se usan. */
  /* ¿Nada hecho todavía? (16 dic 2026, `sinAvance` en `lib/entreno.js`): además de los pasos, un reloj de bloque que quedó a medias cuenta como avance. */
  const relojesAMedias = () => plan.pasos.some((p) => p.tipo === 'reloj' && relojAMedias(`${userId}:${sesionId}:${p.claveFormato}`));
  const sinAvanceAqui = (e) => sinAvance(e, { relojAMedias: relojesAMedias() });
  const sesionConGps = useMemo(() => plan.pasos.some((p) => esPasoConGps(p)
    || (p.tipo === 'reloj' && p.deLapsos && (p.tramos ?? []).some((t) => t.tipo === 'trabajo' && t.seg == null && Number(t.metros) >= METROS_PARA_GPS))
    || (p.tipo === 'reloj' && (p.miembros ?? []).some((m) => Number(m?.metros) >= METROS_PARA_GPS))), [plan]);
  /* FIN DE CADA TRAMO (3 dic 2026, `lib/finDeTramo.js`): reemplaza «¿Llevas el teléfono contigo?» y «Tu teléfono no se está moviendo» (regla 13).
     Una sesión con tramos de 200 m o más pregunta UNA vez, al empezar, si cada tramo termina Manual («Llegué») o Automático. Se recuerda en el teléfono;
     se cambia con la pastilla de arriba. Las líneas grises dependen de con qué entrena (`entrenasCon`). */
  const relojEmparejado = useRelojEmparejado();
  /* RELOJ APAGADO A MITAD (4 dic 2026, fila 4): si el reloj mandaba pulso o metros y deja de hacerlo 30 s, se sigue «Solo teléfono» y en Manual, con aviso. */
  const [relojApagado, setRelojApagado] = useState(false);
  // El paso de cardio por tiempo al que se le quitó el tiempo desde «···»: vuelve a la pantalla de Gym y se marca con «Listo».
  const [sinTiempoDe, setSinTiempoDe] = useState(null);
  // Fila 14: un tramo automático se cerró con «Llegué» (se atoró): en esta sesión los siguientes traen «Llegué» desde el inicio.
  const [llegueSiempre, setLlegueSiempre] = useState(false);
  // Cuándo se supo del reloj (`lib/avisosDelReloj.js`): decide los avisos de «no responde», «conectado» y «se perdió la conexión».
  const senalDelReloj = useRef(SENAL_AL_EMPEZAR);
  const eligioReloj = entrenasCon(sesionId) !== SOLO_TELEFONO && relojEmparejado;
  const aparato = !eligioReloj || relojApagado ? 'telefono' : 'ambos';
  const finSesion = useMemo(() => finDeTramoDeLaSesion(plan), [plan]);
  const [finElegido, setFinElegido] = useState(finDeTramoGuardado);
  const elegido = finElegido ?? MANUAL;
  // La hoja: 'inicio' (la primera vez, con «Iniciar entreno») o 'cambiar' (desde la pastilla, con «Listo»). `marcado`: lo que lleva marcado mientras elige.
  const [hojaFin, setHojaFin] = useState(() => (finSesion.pregunta && finDeTramoGuardado() === null && sinAvanceAqui(entreno) ? 'inicio' : null));
  const [marcado, setMarcado] = useState(elegido);
  const abreHojaFin = () => { setMarcado(elegido); setHojaFin('cambiar'); };
  const eligeFin = () => { guardaFinDeTramo(marcado); setFinElegido(marcado); setHojaFin(null); };
  const [antes, setAntes] = useState(() => (notasDeLaSesion.length > 0 || !!claseDeLaSesion) && sinAvanceAqui(entreno));

  const vista = vistaDelEntreno(plan, entreno, ahora);
  // El entreno está en curso: tiene `inicio` (se pone al entrar al primer paso, ver abajo) y no está completo. Solo así escucha el GPS.
  const hayEntreno = !!entreno?.inicio && !vista.completo;
  // En pausa el recorrido no graba puntos (16 dic 2026).
  /* LA SEÑAL DE VIDA (17 dic 2026, `latidoDelEntreno`): el GPS avanzando, un reloj corriendo o el Apple Watch midiendo dicen que el entreno sigue vivo, aunque
     no se marque nada en horas (un Ironman). Como mucho una escritura cada 5 min. Sin señal, a las 6 h la cápsula ya no lo enseña y a las 12 h se cierra solo. */
  const entrenoVivo = useRef(entreno);
  entrenoVivo.current = entreno;
  const escribeVivo = useRef(onRegistro);
  escribeVivo.current = onRegistro;
  const latido = useCallback(() => {
    const t = Date.now();
    if (latidoDelEntreno(entrenoVivo.current, t) === entrenoVivo.current) return;
    escribeVivo.current((prev) => ({ ...prev, entreno: latidoDelEntreno(prev?.entreno, t) }));
  }, []);
  const recorrido = useRecorrido({ sesionId, rutaGuardada: registro?.ruta, conCardio, activo: hayEntreno && !vista.enPausa, alPunto: latido });
  // La escucha que deja el GPS prendido en una sesión con tramos de 200 m o más (ver `sesionConGps`).
  useEffect(() => {
    if (!sesionConGps || !hayEntreno || vista.enPausa) return undefined;
    const fuente = fuenteDeUbicacion();
    if (!fuente.disponible()) return undefined;
    return fuente.sigue(() => {}, () => {}, { enCurso: true }); // entreno en curso: el GPS sigue con la app en el fondo (10 dic 2026)
  }, [sesionConGps, hayEntreno, vista.enPausa]);
  const enfocado = enfoque ? plan.pasos.find((p) => p.clave === enfoque && p.tipo !== 'descanso') : null;
  const paso = enfocado && vista.estados[enfocado.i] !== 'hecho' ? enfocado : vista.actual;
  const enDescanso = !!paso && paso.tipo === 'descanso';
  const cuenta = paso && paso.tipo !== 'descanso' ? cuentaDe(paso, entreno, ahora) : null;
  // La foto y los videos se piden UNA vez por paso (no en cada tic del reloj): con una lista nueva cada vez, el video se reiniciaría.
  // Un paso de la lista (Running, Cycling…) no tiene `idx`: su video sale del ejercicio del repertorio que eligió el coach, si eligió uno.
  const ejercicioDe = useCallback((p) => {
    if (!p || p.tipo !== 'ejercicio') return null;
    if (p.idx !== undefined) return dia.exercises[p.idx] ?? null;
    return p.exercise_id ? { name: p.nombre, exercise_id: p.exercise_id } : null;
  }, [dia]);
  const mediosDelPaso = useMemo(() => { const ex = ejercicioDe(paso); return ex ? (medios?.(ex) ?? null) : null; }, [paso, medios, ejercicioDe]);
  /* VER EL OTRO EJERCICIO DE LA BI-SERIE (2 dic 2026, «la lista de antes, mejorada»): tocar un renglón de la lista A/B enseña ese ejercicio (su video, sus
     cifras, su nota) SIN marcar nada; ✓ se vuelve «Volver a A». `asomado` es la clave del paso que se ve; todo lo demás (✓, saltar, el reloj, la tarjeta
     en vivo) sigue actuando sobre `paso`, el que de verdad toca. Al cambiar el paso que toca, se deja de ver el otro. */
  const [asomo, setAsomo] = useState(null); // { clave: la que se ve, desde: la que tocaba al asomarse }
  const asomado = asomo && asomo.desde === paso?.clave ? asomo.clave : null;
  const setAsomado = (clave) => setAsomo(clave ? { clave, desde: paso?.clave } : null);
  const pasoVisto = asomado ? (plan.pasos.find((p) => p.clave === asomado && p.tipo === 'ejercicio') ?? paso) : paso;
  const mirandoDelPar = !!paso && pasoVisto !== paso;
  const mediosDelVisto = useMemo(() => {
    if (!mirandoDelPar) return mediosDelPaso;
    const ex = ejercicioDe(pasoVisto); return ex ? (medios?.(ex) ?? null) : null;
  }, [mirandoDelPar, pasoVisto, mediosDelPaso, medios, ejercicioDe]);
  /* Regla 19: tras un descanso con tiempo, el Set con reloj arranca solo. Sus videos se ven DURANTE el descanso: uno por ejercicio, cada 8 s (como «Antes de
     empezar»). Un ejercicio suelto enseña el suyo. */
  const giroDelSiguiente = enDescanso && vista.siguiente?.tipo === 'reloj' && vista.siguiente.miembros.length > 1 ? Math.floor(ahora / 8000) % vista.siguiente.miembros.length : 0;
  const idxDelGiro = vista.siguiente?.tipo === 'reloj' ? (vista.siguiente.miembros[giroDelSiguiente]?.idx ?? -1) : null;
  const mediosDelSiguiente = useMemo(() => { const ex = ejercicioDe(vista.siguiente); return ex ? (medios?.(ex) ?? null) : null; }, [vista.siguiente, medios, ejercicioDe]);
  const exDelGiro = idxDelGiro !== null ? (dia.exercises[idxDelGiro] ?? null) : null;
  const mediosDelGiro = useMemo(() => (exDelGiro ? (medios?.(exDelGiro) ?? null) : null), [exDelGiro, medios]);
  const delSiguiente = idxDelGiro !== null ? { ex: exDelGiro, m: mediosDelGiro } : { ex: ejercicioDe(vista.siguiente), m: mediosDelSiguiente };
  /* YOUTUBE LISTO ANTES (7 dic 2026, `lib/calientaVideos.js`): al abrir el entreno y en cada paso se calienta la caché del primer ejercicio con YouTube
     y de este y el siguiente. Solo descarga si la red lo permite (`redPermiteAdelantar`). */
  const paraCalentar = useMemo(() => {
    const urlsDe = (m) => (m?.videos ?? []).map((v) => v?.url).filter(Boolean);
    const primero = (dia.exercises ?? []).find((ex) => ex && !ex.isNote && urlsDe(medios?.(ex)).some((u) => ligaExterna(u)?.de === 'YouTube'));
    return [...(primero ? urlsDe(medios?.(primero)) : []), ...urlsDe(mediosDelPaso), ...urlsDe(mediosDelSiguiente)].join('\n');
  }, [dia, medios, mediosDelPaso, mediosDelSiguiente]);
  useEffect(() => { if (paraCalentar) calientaVideosDeFuera(paraCalentar.split('\n')); }, [paraCalentar]);

  /* REGLA 19 (Andrés, 23 nov 2026): lo que hay JUSTO ANTES de un reloj o un límite decide cómo arranca. Un descanso con tiempo que acabó → corre ya, sin
     botón ni 3, 2, 1 (el descanso contó hacia atrás y enseñó los videos). Cualquier otra cosa → espera «Empezar» (normal: 3, 2, 1; por marca: al tocar). */
  const iDelPaso = paso ? plan.pasos.findIndex((p) => p.clave === paso.clave) : -1;
  const pasoDeAntes = iDelPaso > 0 ? plan.pasos[iDelPaso - 1] : null;
  // Decisión de Andrés (23 nov 2026): «Cuando no hay descanso, simplemente que el atleta oprima el botón… lo digo por experiencia». Solo un descanso con
  // tiempo que acabó hace arrancar solo lo que sigue; si no (lo primero, un ✓ sin descanso, un descanso «cuando estés listo»), espera «Empezar».
  const trasDescansoConTiempo = pasoDeAntes?.tipo === 'descanso' && pasoDeAntes.seg !== null;
  const cuentaLimite = conLimite(paso) ? cuentaDelLimite(paso, entreno, ahora) : null;

  /* ---------- La hora: el tic solo avisa a la pantalla que se vuelva a dibujar; todo se calcula con la hora ---------- */
  const necesitaTic = enDescanso || !!cuenta || !!(cuentaLimite && !cuentaLimite.vencido);
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), necesitaTic ? 250 : 1000);
    const alVolver = () => { if (document.visibilityState === 'visible') setAhora(Date.now()); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
  }, [necesitaTic]);

  // El aviso al llegar a cero (un descanso o un cronómetro): suena UNA vez, y solo si se vio llegar; al volver con el tiempo ya vencido, no.
  /* LA CUENTA REGRESIVA (1 dic 2026, «pitidos al final del descanso»): en los últimos 3 segundos, un pitido corto y una vibración por segundo (3, 2, 1) y el largo
     de siempre en el cero, para notarlo sin ver el teléfono. Solo si se vio bajar (al volver con el tiempo casi vencido no suena de golpe) y respeta el interruptor
     de sonido; la vibración va siempre. Con el teléfono bloqueado lo hace el aviso de 3 segundos (ver abajo). */
  const previo = useRef({ clave: null, vencido: false, restan: null });
  useEffect(() => {
    const ahoraMismo = enDescanso && vista.descanso
      ? { clave: vista.descanso.paso.clave, vencido: vista.descanso.vencido, restan: vista.descanso.fin ? vista.descanso.restan : null }
      : (cuenta ? { clave: `c.${paso.clave}`, vencido: cuenta.vencido, restan: cuenta.fin ? cuenta.restan : null } : null);
    const p = previo.current;
    if (ahoraMismo && ahoraMismo.clave === p.clave && ahoraMismo.vencido && !p.vencido) {
      if (sonido) pitido('fin');
      vibra('fin');
    } else if (ahoraMismo && ahoraMismo.clave === p.clave && !ahoraMismo.vencido && ahoraMismo.restan >= 1 && ahoraMismo.restan <= 3
      && p.restan !== null && ahoraMismo.restan < p.restan) {
      if (sonido) pitido('cuenta');
      vibra('toque');
    }
    previo.current = ahoraMismo ?? { clave: null, vencido: false, restan: null };
  });

  /* Con el teléfono bloqueado el JavaScript se congela y nada de lo de arriba suena: se deja un AVISO del teléfono para la hora exacta en que termina el descanso (o el
     cronómetro del paso), y se quita si el atleta avanza antes. En la web no hace nada. */


  /* ---------- Lo que se sabe de un paso ---------- */
  const exDe = useCallback((p) => (p && p.idx !== undefined ? dia.exercises[p.idx] : null), [dia]);

  // Los kilos del plan para ese paso, en la unidad del atleta: de su 1RM (si el plan dice «78 %») o un peso fijo. Los pacientes no tienen 1RM.
  // Los kilos de un paso: la misma cuenta que la ficha del ejercicio (`kilosDelPaso`, `lib/fichaDeSeries.js`).
  const kilosDe = useCallback((p) => kilosDelPlan(p, exDe(p), { oneRMs, salud, unidad: unidadDePeso }), [exDe, oneRMs, salud, unidadDePeso]);

  const conPeso = (p) => !!exDe(p) && isLoadedExercise(exDe(p));
  // Los kilos de un paso como los quiere la tarjeta y el aviso (`{ valor, unidad, aprox, kg }`), o `null`. Un paso de la lista no lleva kilos.
  const kilosParaAviso = (p) => (p && p.tipo === 'ejercicio' && !p.deLaLista ? kilosDe(p) : null);
  // Un solo aviso, 3 s antes del fin: sus 3 pitidos y el largo, SIN globo (2 dic 2026: lo que pasa ya se ve en la tarjeta en vivo).
  const finDelDescanso = enDescanso && vista.descanso && !vista.descanso.vencido ? vista.descanso.fin : null;
  const siguienteNombre = vista.siguiente?.nombre ?? '';
  const avisoDescanso = finDelDescanso ? avisoDelDescanso(vista.siguiente, kilosParaAviso(vista.siguiente)) : null;
  const tituloDescanso = avisoDescanso?.titulo ?? '';
  const cuerpoDescanso = avisoDescanso?.cuerpo ?? '';
  useEffect(() => {
    if (!finDelDescanso) { quitaAviso(AVISO_DE_DESCANSO); return undefined; }
    avisaCuandoTermine({ id: AVISO_DE_DESCANSO, fin: finDelDescanso });
    return () => { quitaAviso(AVISO_DE_DESCANSO); };
  }, [finDelDescanso, tituloDescanso, cuerpoDescanso]);
  const finDeLaCuenta = cuenta && !cuenta.vencido ? cuenta.fin : null;
  // Un reloj corriendo (la cuenta de un paso, el reloj de un Set o un paso con GPS en pantalla) también es señal de vida: un latido por minuto, que `latido` deja en
  // una escritura cada 5 min. Sin nada corriendo no cuenta: la guía abierta sola no mantiene vivo un entreno abandonado.
  const midiendo = hayEntreno && !vista.enPausa && !!paso && (!!finDeLaCuenta || esPasoConGps(paso)
    || (paso.tipo === 'reloj' && relojAMedias(`${userId}:${sesionId}:${paso.claveFormato}`)));
  useEffect(() => {
    if (!midiendo) return undefined;
    latido();
    const id = setInterval(latido, 60000);
    return () => clearInterval(id);
  }, [midiendo, latido]);
  useEffect(() => {
    if (!finDeLaCuenta) { quitaAviso(AVISO_DE_CRONOMETRO); return undefined; }
    avisaCuandoTermine({ id: AVISO_DE_CRONOMETRO, fin: finDeLaCuenta });
    return () => { quitaAviso(AVISO_DE_CRONOMETRO); };
  }, [finDeLaCuenta]);
  /* La pantalla bloqueada y la isla dinámica (Live Activity). TARJETA EN VIVO (1 dic 2026): la tarjeta de color de `lib/tarjetaEnVivo.js` (azul serie, verde
     descanso, naranja vencido, gris al final) y, junto, la COLA de los próximos pasos para que «✓», «+15» y «›» funcionen con el teléfono bloqueado sin despertar la
     página (ver `TarjetaNativa` en EntrenoLiveActivity.swift). Se actualiza solo al cambiar de paso o de descanso; los tiempos son horas y el teléfono los cuenta.
     Al cerrar el entreno se quita; al terminarlo, se queda unos minutos la del final (ver `terminarSesion`). El reloj recibe lo de siempre. */
  const enPausaAhora = enDescanso ? !!vista.descanso?.pausado : !!cuenta?.pausado;
  const nombreDePaso = paso?.nombre ?? '';
  const claveDePaso = paso?.clave ?? '';
  const serieTexto = paso?.vueltas > 1 ? `Serie ${paso.vuelta} de ${paso.vueltas}` : '';
  const ultimoAhora = !!paso && paso.tipo !== 'descanso' && esElUltimoPaso(plan, entreno, paso);
  const nombreDelEntreno = plan?.nombre || dia?.name || 'Entreno';
  // El «Listo» del reloj dentro de un tramo: «Empezar» o «Llegué», lo que toque en la pantalla (la registra `PasoConGps` o `PantallaDeCardio`).
  // Con la acción llega el texto que debe llevar el botón del reloj («Empezar», «Llegué», «Pausa» o «Seguir»).
  const accionDelTramo = useRef(null);
  const [botonDelReloj, setBotonDelReloj] = useState(null);
  // Lo que el reloj enseña del tramo en la interactiva (texto JSON: «2/4», tiempo contra la meta, lo que falta). Ver `PasoConGps`.
  const [tramoDelReloj, setTramoDelReloj] = useState(null);
  const pausaDelTramo = useRef(null);
  // Lo que el reloj de pulsera enseña en un «Por tiempo» (11 dic 2026, `RelojDelBloque`): el ejercicio, la ronda, el tiempo del Set y la alerta de la meta.
  const [datosDelSet, setDatosDelSet] = useState(null);
  const registraAccionDelTramo = useCallback((fn, etiqueta, tramo, pausa) => { accionDelTramo.current = fn; pausaDelTramo.current = fn ? (pausa ?? null) : null; setBotonDelReloj(fn ? (etiqueta ?? 'Listo') : null); setTramoDelReloj(fn ? (tramo ?? null) : null); }, []);
  /* CON QUÉ ENTRENA (3 dic 2026, `lib/entrenasCon.js`): lo eligió en Home, junto a «Empezar». Con «Solo teléfono» el reloj no se abre ni recibe nada.
     Con «Teléfono y reloj» el reloj se abre EN CUANTO se abre el entreno (al tocar «Empezar»), no hasta el primer «Listo»: así la primera serie también
     se mide. Antes de empezar recibe el primer paso, sin tiempo. */
  const conElReloj = entrenasCon(sesionId) === AMBOS;
  // «Antes de empezar» o la hoja «Fin de cada tramo»: el botón del reloj hace lo mismo que el de aquí (24 dic 2026; antes marcaba la primera serie sin haberla hecho).
  /* «TU PRIMER ENTRENO» (27 dic 2026, docs/recorridos.md): sale ya con el primer paso a la vista y el tiempo espera a que termine o se cierre. Solo en las pantallas claras con sus
     botones; un tramo con GPS o un Set con reloj no lo llevan. */
  const primeraVez = useRecorridoDePantalla(['primer-entreno'], {
    activo: !antes && hojaFin !== 'inicio' && !hayEntreno && !vista.completo && !registro?.completed && ['gym', 'lejos'].includes(caraDelPaso(paso)) && !esPasoConGps(paso),
    enVentana: true, conEntreno: true,
  });
  const conRecorrido = primeraVez.esperando || !!primeraVez.abierto;
  const esperaEmpezar = antes || hojaFin === 'inicio' || conRecorrido;
  // Un tramo o un Set en pausa: esa pausa vive en su pantalla, no en el avance. Se guarda cuándo cambió, para que el reloj sepa cuál fue la última.
  const tramoEnPausa = tramoDelReloj ? !!JSON.parse(tramoDelReloj).pausado : datosDelSet?.tipo === 'pausa';
  const pausaPropia = useRef({ en: false, t: 0 });
  const ultimoAlReloj = useRef(null); // lo último que se le mandó al reloj (texto), para no reenviar lo mismo
  useEffect(() => {
    if (!paso || vista.completo) return;
    if (!hayEntreno) {
      if (conElReloj && !enDescanso) {
        enviaAlReloj({
          nombre: nombreDelEntreno, tipo: tramoDelReloj ? 'tramo' : 'trabajo', titulo: nombreDePaso, detalle: serieTexto,
          ...(tramoDelReloj ? { tramo: tramoDelReloj } : null), ...(esperaEmpezar ? { boton: 'Empezar' } : botonDelReloj !== null ? { boton: botonDelReloj } : null), deporte: plan?.deporte ?? 'otro',
        });
      }
      return;
    }
    const nombre = nombreDelEntreno;
    /* LA PAUSA DEL ENTRENO (16 dic 2026): el reloj y la pantalla bloqueada cuentan el tiempo del entreno desde el inicio corrido por lo que duraron las pausas;
       en pausa se quedan quietos en ámbar con «En pausa» (como un descanso en pausa: `tipo: 'pausa'` con `fijoS`). */
    const inicioVivo = entreno.inicio + (Number(entreno.msEnPausa) || 0);
    let datos = null;
    let tarjeta = null;
    // En pausa (24 dic 2026): la tarjeta se arma como iba al pausar; no se enseña, se deja lista para el botón ▶ (`alSeguir`, abajo).
    const alPausar = vista.enPausa || enPausaAhora ? tiemposAlPausar(plan, entreno, enDescanso ? vista.descanso.paso : paso) : null;
    const cuentaDeLaTarjeta = alPausar ? alPausar.cuenta : finDeLaCuenta ? { desde: cuenta.desde, fin: finDeLaCuenta } : null;
    if (enDescanso) {
      // EN PAUSA (3 dic 2026): el reloj también se queda quieto, en ámbar y con lo que faltaba. Antes, sin hora de fin, recibía la hora de inicio del entreno
      // y se ponía a contar hacia arriba el tiempo total, en verde y diciendo «Descanso».
      // 11 dic 2026: al reloj, un descanso con tiempo lleva SIEMPRE su hora de fin, aunque ya venció (`descansoAlReloj`). La tarjeta de abajo no cambia.
      datos = descansoAlReloj(vista.descanso, { nombre, siguiente: siguienteNombre, inicioEntreno: inicioVivo });
      const d = vista.descanso;
      const anterior = plan.pasos.slice(0, d.paso.i).reverse().find((p) => p.tipo === 'ejercicio' || p.tipo === 'reloj') ?? null;
      tarjeta = tarjetaDeDescanso(plan, d.paso, {
        anterior, siguiente: vista.siguiente, kilosSiguiente: kilosParaAviso(vista.siguiente),
        descanso: alPausar?.descanso ?? (finDelDescanso ? { fin: finDelDescanso, desde: d.desde } : { desde: d.desde }),
      });
      if (finDelDescanso) tarjeta.aviso = { titulo: tituloDescanso, cuerpo: cuerpoDescanso };
    } else if (paso.tipo === 'ejercicio' && paso.deLaLista) {
      // La lista (Running, Cycling…): en qué tramo va y qué pide («Tramo 3 de 8» · «1 km · 4:20–4:30 min/km»).
      const titulo = paso.tramos > 1 ? `Tramo ${paso.tramo} de ${paso.tramos}` : paso.sprints > 1 ? `${paso.pieza === 'int:series' ? 'Serie' : 'Sprint'} ${paso.sprint} de ${paso.sprints}` : (paso.nombreDeLaPieza ?? nombreDePaso);
      datos = {
        nombre, tipo: esPasoConGps(paso) ? 'cardio' : 'trabajo', titulo, detalle: [paso.texto?.split(' · ')[0], paso.meta?.texto].filter(Boolean).join(' · '),
        ...(finDeLaCuenta ? { finMs: finDeLaCuenta } : { inicioMs: inicioVivo }),
      };
      tarjeta = tarjetaDeSerie(plan, paso, { kilos: null, conPeso: true, ultimo: ultimoAhora, cuenta: cuentaDeLaTarjeta });
      if (paso.tramos > 1 || paso.sprints > 1) {
        const total = paso.tramos > 1 ? paso.tramos : paso.sprints;
        const k = paso.tramos > 1 ? paso.tramo : paso.sprint;
        tarjeta.pie = titulo;
        tarjeta.barritas = cuentaDeLaTarjeta ? { total, hechas: k - 1, llena: true } : { total, hechas: k, llena: false };
      }
    } else if (paso.tipo === 'reloj') {
      // Un Set con reloj: lo que toca y su botón en la muñeca (lo registra el reloj del Set con `alReloj`). Con su reloj sin abrir, «Empezar» (24 dic 2026).
      datos = datosDelSet ? { nombre, ...datosDelSet } : { nombre, tipo: 'trabajo', titulo: paso.resumen || 'Tu Set', detalle: '', inicioMs: inicioVivo, ...(registro?.formatos?.[paso.claveFormato] ? null : { boton: 'Empezar' }) };
    } else if (paso.tipo === 'ejercicio') {
      datos = {
        nombre, tipo: 'trabajo', titulo: nombreDePaso, detalle: serieTexto,
        ...(finDeLaCuenta ? { finMs: finDeLaCuenta } : { inicioMs: inicioVivo }),
      };
      tarjeta = tarjetaDeSerie(plan, paso, {
        kilos: kilosDe(paso), conPeso: conPeso(paso), ultimo: ultimoAhora, cuenta: cuentaDeLaTarjeta,
      });
    }
    if (!datos) return;
    // Un paso con tiempo en pausa (una plancha de 60 s): igual que el descanso, el reloj se queda quieto con lo que faltaba.
    if (!enDescanso && cuenta?.pausado) datos = { ...datos, tipo: 'pausa', detalle: datos.detalle ? `En pausa · ${datos.detalle}` : 'En pausa', finMs: undefined, inicioMs: undefined, fijoS: Math.max(0, cuenta.restan) };
    // El entreno completo en pausa (un paso sin cuenta): quieto, con el tiempo del entreno donde se quedó. Sin la tarjeta de la serie, que seguiría contando.
    if (vista.enPausa && datos.tipo !== 'pausa') datos = { ...datos, tipo: 'pausa', detalle: datos.detalle ? `En pausa · ${datos.detalle}` : 'En pausa', finMs: undefined, inicioMs: undefined, fijoS: Math.round((vista.transcurrido ?? 0) / 1000) };
    // La tarjeta que sigue al tocar ▶ en la pantalla bloqueada: la de ahora, con las horas de cuando se pausó. Se enseña la misma, quieta y en gris (25 dic 2026).
    const alSeguir = alPausar && tarjeta ? tarjeta : null;
    const enGris = alSeguir ? tarjetaEnPausa(alSeguir, datos, alPausar) : null;
    if (vista.enPausa || alSeguir) tarjeta = null;
    // El reloj recibe lo de siempre, más el deporte (para medir el pulso con el tipo de entreno correcto).
    // La interactiva: el reloj enseña el tramo (tiempo contra la meta, la barra y lo que falta), no el reloj del entreno.
    if (tramoDelReloj && !enDescanso) datos = { ...datos, tipo: 'tramo', tramo: tramoDelReloj, finMs: undefined, inicioMs: undefined };
    /* EL RELOJ SIGUE AUNQUE LA PÁGINA DUERMA (8 dic 2026, `lib/relojGuiado.js`): con cada paso va su clave y LO QUE SIGUE. Así, con el iPhone bloqueado, el reloj
       pasa solo al acabar un descanso o un paso que pasa solo (`sigueSolo`), y en un paso simple (`local`) avanza con su «Listo». Cada toque vuelve con su clave
       y su hora; al despertar, `ponteAlDia` deja la página en el mismo paso. En pausa, nada avanza solo. */
    const pasoDelReloj = enDescanso ? vista.descanso.paso : paso;
    claveDelReloj.current = pasoDelReloj?.clave ?? null;
    const quieto = datos.tipo === 'pausa';
    /* EN QUÉ PUNTO VA (24 dic 2026): si está en pausa y desde cuándo, lo que falta, y lo que lleva el paso. Con esto el reloj lo sigue igual si el iPhone se va, también
       en pausa, y al volver los dos quedan con la última pausa que tocó la persona. */
    const enPausaPropia = !!tramoEnPausa;
    if (pausaPropia.current.en !== enPausaPropia) pausaPropia.current = { en: enPausaPropia, t: Date.now() };
    const enPausa = quieto || enPausaPropia;
    const pausaMs = Math.max(Number(entreno.pausaT) || 0, pausaPropia.current.t);
    const empezo = !enDescanso ? Number(entreno.empezados?.[paso.clave]) || 0 : 0;
    const paradoEn = Number(entreno.pausas?.[paso.clave]) || 0;
    const restaS = enDescanso ? (vista.descanso?.pausado ? vista.descanso.restan : null) : (cuenta?.pausado ? cuenta.restan : null);
    const enQuePunto = {
      enPausa, ...(pausaMs ? { pausaMs } : null), ...(Number.isFinite(restaS) && restaS !== null ? { restaS: Math.max(0, restaS) } : null),
      ...(empezo ? (paradoEn ? { pasoLlevaMs: Math.max(0, paradoEn - empezo) } : { pasoDesdeMs: empezo }) : null),
    };
    const esSet = paso.tipo === 'reloj';
    const alReloj = conElReloj && pasoDelReloj ? {
      clave: pasoDelReloj.clave, inicioEntrenoMs: inicioVivo,
      // Cómo conoce el reloj esta sesión: si el iPhone se va, la sigue él solo, en este mismo paso (11 dic 2026).
      ...(idDelReloj ? { sesion: idDelReloj, ...ultimaMarcada(plan, entreno) } : null),
      ...enQuePunto,
      // Dentro de un Set lo que sigue lo sabe su reloj: sin cola, si la página duerme el reloj toma el Set entero (no brinca al ejercicio de después).
      cola: JSON.stringify(esSet ? [] : colaDelReloj(plan, pasoDelReloj.i, { kilosDe: kilosParaAviso, conPesoDe: conPeso })),
      sigueSolo: esSet ? !!datosDelSet?.sigueSolo : !quieto && !enDescanso && pasaSoloPorTiempo(paso) && !!finDeLaCuenta,
      local: !quieto && (enDescanso || (listoEnElReloj(paso) && !tramoDelReloj && botonDelReloj === null)),
    } : null;
    if (conElReloj) {
      // Lo mismo que ya va en el reloj no se reenvía (11 dic 2026): al vencer el descanso este efecto corre otra vez, pero al reloj no le cambia nada.
      const alRelojAhora = { ...datos, ...alReloj, ...(datosDelSet?.pasoLlevaMs != null ? { pasoLlevaMs: datosDelSet.pasoLlevaMs } : datosDelSet?.pasoDesdeMs ? { pasoDesdeMs: datosDelSet.pasoDesdeMs } : null), ...(botonDelReloj !== null && !enDescanso ? { boton: botonDelReloj } : null), deporte: plan?.deporte ?? 'otro' };
      const texto = JSON.stringify(alRelojAhora);
      if (texto !== ultimoAlReloj.current) { ultimoAlReloj.current = texto; enviaAlReloj(alRelojAhora); }
    }
    if (esSet && !(datosDelSet && vistaDe(paso.formato) === 'portiempo')) return; // la pantalla bloqueada, como siempre: de un Set solo enseña el «Por tiempo»
    const armada = tarjeta ?? alSeguir;
    if (armada && armada.estado === 'serie' && !armada.finMs) armada.inicioMs = inicioVivo; // la isla chica cuenta el tiempo del entreno
    const iActual = enDescanso ? vista.descanso.paso.i : paso.i;
    const pasosHechos = plan.pasos.filter((p) => vista.estados[p.i] === 'hecho');
    const hechas = pasosHechos.filter((p) => p.tipo === 'ejercicio').length;
    const cola = armada && Number.isInteger(iActual)
      ? colaDeLaTarjeta(plan, iActual, { kilosDe: kilosParaAviso, conPesoDe: conPeso, nombre, hechas, pasosHechos })
        .map((t) => (t.estado === 'serie' && !t.finMs ? { ...t, inicioMs: inicioVivo } : t))
      : null;
    // `conReloj`: solo con «Teléfono y reloj» la parte nativa le avisa al reloj lo que se toca en la tarjeta.
    const paraLosBotones = { cola, inicioEntrenoMs: inicioVivo, sesion: String(sesionId ?? ''), conReloj: conElReloj };
    muestraEnPantallaBloqueada(tarjeta ? { ...datos, ...tarjeta, ...paraLosBotones } : enGris ? { nombre, ...enGris, alSeguir, pausadaEnMs: alPausar.pausadaEn, ...paraLosBotones } : datos);
    // Solo cuando cambia algo de lo que se ve; el resto (el entreno entero, el plan) cambia en cada tic y no debe mandar una actualización por segundo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hayEntreno, enDescanso, claveDePaso, nombreDePaso, serieTexto, siguienteNombre, finDelDescanso, finDeLaCuenta, ultimoAhora, cuerpoDescanso, enPausaAhora, botonDelReloj, tramoDelReloj, datosDelSet, vista.enPausa, esperaEmpezar, entreno?.pausaT]);
  // Al terminar, la del final la deja `terminarSesion`; aquí solo se quita al cerrar sin terminar.
  // Solo cuando el entreno DEJA de estar en marcha (se deshizo); al abrirlo sin empezar, el reloj ya está abierto con el primer paso y no se cierra.
  const habiaEntreno = useRef(hayEntreno);
  useEffect(() => {
    if (habiaEntreno.current && !hayEntreno && !vista.completo) { quitaDePantallaBloqueada(); terminaEnReloj(idDelReloj); ultimoAlReloj.current = null; }
    habiaEntreno.current = hayEntreno;
  }, [hayEntreno, vista.completo, idDelReloj]);
  /* AL CERRAR LA GUÍA (24 dic 2026). Terminado, descartado o sin haber hecho nada: el reloj también cierra. A medias: el entreno SIGUE EN EL RELOJ; antes salir de la guía
     lo apagaba, aunque la persona siguiera entrenando con él. */
  const terminando = useRef(false);
  const seTermina = useCallback(() => { terminando.current = true; }, []);
  const alSalir = useRef({ sigue: false, id: null });
  useEffect(() => { alSalir.current = { sigue: hayEntreno && !sinAvanceAqui(entreno), id: idDelReloj }; });
  useEffect(() => () => {
    quitaDePantallaBloqueada();
    const { sigue, id } = alSalir.current;
    if (sigue && !terminando.current) sueltaElReloj(id); else terminaEnReloj(id);
  }, []);
  // Con la guía abierta, lo que se toca en el reloj lo aplica ella; cerrada, la cápsula (`useAlDiaConElReloj`).
  useEffect(() => { ponGuiaAbierta(idDelReloj ?? 'guia'); return () => ponGuiaAbierta(null); }, [idDelReloj]);
  /* LA SESIÓN, EN EL RELOJ (24 dic 2026): sin ella el reloj no puede seguir solo. Va con el plan del día; si no iba (otro día, no cupo), se manda al empezar, y otra vez si
     el reloj la pide (`alFaltaSesion`). */
  const mandaLaSesion = useRef(null);
  useEffect(() => {
    mandaLaSesion.current = () => {
      if (!idDelReloj) return;
      const corte = idDelReloj.indexOf('|');
      mandaSesionAlReloj(sesionParaElReloj({
        almacen: idDelReloj.slice(0, corte), llave: idDelReloj.slice(corte + 1), nombre: dia.name || '', dia: diaDado, deporte: plan?.deporte ?? 'otro',
      }, { oneRMs, unidad: unidadDePeso, salud, maximo: MAX_PASOS_DE_LA_GUIADA }));
    };
  });
  const porMandar = hayEntreno && conElReloj && eligioReloj && !!idDelReloj;
  useEffect(() => { if (porMandar && !elRelojTiene(idDelReloj)) mandaLaSesion.current?.(); }, [porMandar, idDelReloj]);

  /* LO QUE SE TOCÓ CON EL TELÉFONO BLOQUEADO (1 dic 2026). La parte nativa anota cada «✓», «+15» y «›» con su hora; aquí se aplican al volver (al abrir, al
     regresar a la app o en cuanto avisa, si la página está despierta). Cada serie queda hecha a la hora en que se tocó. Solo las de ESTA sesión. */
  const aplicaLoDeLaTarjeta = useRef(null);
  const alDia = useRef(null); // la última puesta al día con el reloj (una promesa)
  useEffect(() => {
    aplicaLoDeLaTarjeta.current = async () => {
      const acciones = (await leePendientes()).filter((a) => !a?.sesion || a.sesion === String(sesionId ?? ''));
      if (!acciones.length) return;
      // ▶ en la tarjeta: primero lo que se tocó en el reloj, por si la pausa fue de allá.
      if (acciones.some((a) => a.accion === 'seguir')) { try { await alDia.current; } catch { /* sin reloj */ } }
      const opciones = { kilosDe: kilosParaAviso, conPesoDe: conPeso };
      const siguio = acciones.some((a) => a.accion === 'seguir');
      onRegistro((prev) => {
        const nuevo = aplicaAcciones(plan, prev, acciones, opciones);
        // Siguió de la pausa con el teléfono bloqueado: lo que venció desde entonces se cierra a SU hora, como lo hizo el reloj.
        return siguio ? aplicaLoDelReloj(plan, nuevo, [], Date.now(), opciones).registro : nuevo;
      });
      setEnfoque(null);
      setAhora(Date.now());
    };
  });
  /* AL DESPERTAR, EN EL MISMO PASO QUE EL RELOJ (8 dic 2026, `lib/relojGuiado.js`). Primero, al instante (antes que el «termina solo» de 350 y 600 ms): lo que
     venció mientras la página dormía se cierra a SU hora (un descanso, un paso que pasa solo), como lo hizo el reloj. Luego, los toques del reloj guardados en
     disco, cada uno a su hora y una sola vez. Los de antes de que empezara este entreno se tiran. */
  const ponteAlDia = useRef(null);
  // Mientras se pone al día, el «termina solo» de 350 y 600 ms espera: si no, cerraría el descanso con la hora de ahora y le mandaría al reloj un paso de atrás.
  const despertando = useRef(false);
  // Los toques que ya se aplicaron (por su id): «+15 s» dos veces sí sumaría dos.
  const toquesVistos = useRef(new Set());
  // Cuándo avanzó por un toque del reloj: un toque de aquí justo después era para el paso que ya se marcó.
  const avanzoElReloj = useRef(0);
  useEffect(() => {
    ponteAlDia.current = async () => {
      const opciones = { kilosDe: kilosParaAviso, conPesoDe: conPeso };
      const inicio = entreno?.inicio ?? null;
      const aplica = (acciones) => {
        if (!inicio || vista.completo) return false;
        const ahoraMs = Date.now();
        const { registro: nuevo } = aplicaLoDelReloj(plan, registro, acciones, ahoraMs, opciones);
        if (nuevo === registro) return false;
        onRegistro((prev) => aplicaLoDelReloj(plan, prev, acciones, Date.now(), opciones).registro);
        setEnfoque(null);
        setLlegando(true);
        setAvanzo(true);
        setAhora(ahoraMs);
        // La espera cuenta desde que se tocó el RELOJ. Al despertar el teléfono esos toques ya son viejos: solo quedan 0.4 s, lo que tarda la pantalla en cambiar bajo el dedo.
        const avances = acciones.filter((x) => x.accion === 'listo' || x.accion === 'siguiente').map((x) => Number(x.t) || 0);
        if (avances.length && document.visibilityState === 'visible') avanzoElReloj.current = Math.min(ahoraMs, Math.max(ahoraMs - 500, ...avances));
        return true;
      };
      if (!conElReloj) { aplica([]); return; }
      despertando.current = true;
      try {
        // Lo del reloj y lo que venció, juntos y en una sola vez (cada cosa a su hora).
        const guardadas = await accionesGuardadasDelReloj();
        // Solo los de ESTA sesión (24 dic 2026): los de otra que sigue en curso se quedan guardados para ella.
        const suyas = guardadas.filter((x) => !x.sesion || !idDelReloj || x.sesion === idDelReloj);
        const deEste = suyas.filter((x) => !toquesVistos.current.has(x.id) && inicio && Number(x.t) >= inicio - 1000 && Number(x.t) <= Date.now() + 60000);
        deEste.forEach((x) => toquesVistos.current.add(x.id));
        aplica(deEste);
        const viejas = guardadas.filter((x) => Date.now() - Number(x.t) > 12 * 3600 * 1000);
        const listas = [...new Set([...suyas, ...viejas].map((x) => x.id).filter(Boolean))];
        if (listas.length && inicio) confirmaAccionesDelReloj(listas);
      } finally {
        despertando.current = false;
      }
    };
  });
  useEffect(() => {
    alDia.current = ponteAlDia.current?.();
    const alVolver = () => { if (document.visibilityState === 'visible') alDia.current = ponteAlDia.current?.(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, []);
  useEffect(() => {
    aplicaLoDeLaTarjeta.current?.();
    const alVolver = () => { if (document.visibilityState === 'visible') aplicaLoDeLaTarjeta.current?.(); };
    document.addEventListener('visibilitychange', alVolver);
    const deja = escuchaPantallaBloqueada((accion) => { if (accion === 'cola') aplicaLoDeLaTarjeta.current?.(); });
    return () => { document.removeEventListener('visibilitychange', alVolver); deja(); };
  }, []);

  /* EL PERMISO DE AVISOS (1 dic 2026; sin hoja desde el 3 dic 2026). Los pitidos con la pantalla prendida no piden nada. Con el teléfono bloqueado son un aviso
     del iPhone: se pide el permiso del iPhone DIRECTO, una vez, al llegar al primer descanso con tiempo (ya no la hoja «¿Te avisamos al acabar el descanso?»).
     Si dice que no, con el teléfono bloqueado no suena. Si ya estaba negado de antes, un aviso arriba lleva a Ajustes. Al volver de Ajustes se revisa otra vez. */
  const conTiempos = useMemo(() => plan.pasos.some((p) => (p.tipo === 'descanso' && p.seg) || (p.tipo === 'ejercicio' && p.termina?.por === 'tiempo')), [plan]);
  const [permisoAvisos, setPermisoAvisos] = useState(null);
  const [avisosContestado, setAvisosContestado] = useState(false);
  useEffect(() => {
    if (!conTiempos) return undefined;
    let vivo = true;
    const revisa = () => { permisoDeAvisos().then((r) => { if (vivo) setPermisoAvisos(r); }); };
    revisa();
    const alVolver = () => { if (document.visibilityState === 'visible') revisa(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { vivo = false; document.removeEventListener('visibilitychange', alVolver); };
  }, [conTiempos]);
  const activaAvisos = async () => { setAvisosContestado(true); setPermisoAvisos(await pidePermisoDeAvisos()); };
  const descansoConTiempo = enDescanso && vista.descanso?.seg != null;
  useEffect(() => {
    if (!descansoConTiempo || permisoAvisos !== 'preguntar' || avisosContestado) return undefined;
    // Un instante después: que primero se vea el descanso y luego salga el permiso del iPhone encima.
    const t = setTimeout(activaAvisos, 600);
    return () => clearTimeout(t);
  }, [descansoConTiempo, permisoAvisos, avisosContestado]);

  // Lo que ya quedó anotado hoy de este ejercicio (en esta vuelta): «6 reps · 107.5 kg».
  const anotadoDe = (p) => {
    if (!p || p.tipo !== 'ejercicio' || p.lapsos > 1) return '';
    const exData = registro?.exercises?.[p.idx];
    const hay = p.vueltas > 1 ? anotadoEnVuelta(exData, p.vuelta - 1) : (exData ?? {});
    return [
      textoDeHecho(hay.repsHechas, hay.unidadHecha),
      hay.weight ? `${desdeKilos(hay.weight, unidadDePeso)} ${etiquetaUnidad(unidadDePeso)}` : null,
    ].filter(Boolean).join(' · ');
  };

  const videoDe = (ex, m, opciones) => {
    if (!ex || !m || (!m.portada && !(m.videos?.length))) return null;
    return <TarjetaDeVideo key={ex.name} videos={m.videos ?? []} portada={m.portada} nombre={ex.name} {...opciones} />;
  };
  // La miniatura de un renglón de la lista A/B (`ListaDelPar`): `{ nodo, cuantos }` (cuántos videos tiene), o `null`.
  const miniaturaDelPar = (idx) => {
    const ex = dia.exercises[idx];
    const m = ex && !ex.isNote ? medios?.(ex) : null;
    const v = m?.videos?.[0];
    if (!m || (!m.portada && !v)) return null;
    return { nodo: <Portada foto={m.portada} video={v?.url} desde={v?.inicio} hasta={v?.fin} style={{ position: 'absolute', inset: 0 }} />, cuantos: m.videos?.length ?? 0 };
  };
  // La foto o el video de un ejercicio, para su fila en «Ver todo»: `{ nodo, conVideo }`, o `null` si no tiene (entonces va su número).
  const miniaturaDeFila = (fila) => {
    const ex = dia.exercises[fila.idx];
    const m = ex && !ex.isNote ? medios?.(ex) : null;
    const v = m?.videos?.[0];
    if (!m || (!m.portada && !v)) return null;
    return { nodo: <Portada foto={m.portada} video={v?.url} desde={v?.inicio} hasta={v?.fin} style={{ position: 'absolute', inset: 0 }} />, conVideo: !!m.videos?.length };
  };
  // Lo que quedó anotado de un Set con reloj («8 rondas»), o `null`.
  const resultadoDe = (p) => {
    const r = registro?.formatos?.[p.claveFormato];
    return r ? textoDeResultado(r, p.deLapsos ? 'lapso' : undefined) : null;
  };

  /* ---------- Las acciones: cada una escribe en el registro al instante ---------- */
  const escribe = (cambio) => onRegistro(cambio);
  /* EL TIEMPO EMPIEZA AL ENTRAR AL PRIMER PASO (16 dic 2026, `alEntrarAlPrimerPaso`): una vez por apertura, cuando ya no se ve «Antes de empezar» ni la hoja
     «Fin de cada tramo» del inicio. Sin `inicio`, o con uno que quedó sin avance (la app se cerró sola), `inicio` = ahora. Con eso arranca el GPS (`hayEntreno`). */
  const entroAlPaso = useRef(false);
  const completa = vista.completo || !!registro?.completed;
  useEffect(() => {
    if (entroAlPaso.current || esperaEmpezar || completa) return;
    entroAlPaso.current = true;
    const t = Date.now();
    const aMedias = relojesAMedias();
    // Con avance no cambia nada: ni se escribe.
    if (alEntrarAlPrimerPaso(entreno, t, plan, { relojAMedias: aMedias }) === entreno) return;
    escribe((prev) => ({ ...prev, entreno: alEntrarAlPrimerPaso(prev?.entreno, t, plan, { relojAMedias: aMedias }) }));
  });

  // Lo que ya quedó anotado de un paso (de esta vuelta): `{ repsHechas, weight }`, o `{}`.
  const guardadoDe = (p) => {
    if (!p || p.tipo !== 'ejercicio' || p.lapsos > 1) return {};
    const exData = registro?.exercises?.[p.idx];
    return (p.vueltas > 1 ? anotadoEnVuelta(exData, p.vuelta - 1) : exData) ?? {};
  };

  /* LA PAUSA DEL ENTRENO COMPLETO (16 dic 2026, `pausaEntreno` en `lib/entreno.js`): desde la cápsula «En curso» o la barra de «Tu entreno». Marcar un paso, saltarlo
     o arrancar su cronómetro estando en pausa la quita: si ya está entrenando, el tiempo vuelve a correr. */
  const sigueSiPausado = (e, t) => reanudaEntreno(plan, e, t);
  const alternaPausa = () => {
    vibra('listo');
    const t = Date.now();
    setAhora(t);
    escribe((prev) => ({ ...prev, entreno: (entrenoEnPausa(prev?.entreno) ? reanudaEntreno : pausaEntreno)(plan, prev?.entreno, t) }));
  };
  /* EL TELÉFONO Y EL RELOJ, CASI AL MISMO TIEMPO (24 dic 2026): si el reloj acaba de marcar la serie, el toque de aquí era para esa misma. No cuenta en la que sigue. Lo que
     trae datos (lo que midió el GPS, un resultado) nunca se tira. */
  const yaLoMarcoElReloj = () => Date.now() - avanzoElReloj.current < 900;
  const listo = (real, { solo = false } = {}) => {
    if (!solo && !real && yaLoMarcoElReloj()) return;
    vibra('listo');
    const t = Date.now();
    setAhora(t);
    preparaAudio();
    const objetivo = paso;
    if (!objetivo) return;
    // QUE SE NOTE EL CAMBIO DE SERIE: la vibración va arriba; «✓ Serie 1 hecha» lo dice la tarjeta de la serie (2 dic 2026: el aviso flotante tapaba el nombre).
    // Si de este paso se mandó una técnica, su id queda ligado a esta vuelta (`hechos[clave].tecnica`).
    const tecnica = tecnicasMandadas[objetivo.clave];
    if (tecnica) real = { ...(real ?? {}), tecnica };
    const clave = enfocado && objetivo === enfocado ? enfocado.clave : undefined;
    const kilos = kilosDe(objetivo);
    const ex = exDe(objetivo);
    /* Volver con «Anterior» y dar «Listo» sin tocar nada deja lo que ya estaba anotado; pero la marca tiene que decir que es de él, no «lo del
       plan»: si lo anotado difiere de lo planeado, viaja en la marca igual que cuando lo escribió. */
    if (objetivo.tipo === 'ejercicio' && real?.reps === undefined && real?.kg === undefined) {
      const g = guardadoDe(objetivo);
      const extra = {};
      if (g.repsHechas !== undefined && String(g.repsHechas).trim() !== '' && String(g.repsHechas) !== String(cantidadPlaneada(objetivo) ?? '')) extra.reps = String(g.repsHechas);
      if (g.weight !== undefined && String(g.weight).trim() !== '' && String(g.weight) !== String(kilos?.kg ?? '')) extra.kg = String(g.weight);
      if (Object.keys(extra).length) real = { ...(real ?? {}), ...extra };
    }
    escribe((prev) => {
      // El paso que se veía al tocar ya se marcó (un segundo toque, o el reloj): no se marca el que sigue.
      if (!clave && prev?.entreno && !siguesEnElPaso(plan, prev.entreno, objetivo.clave)) return prev;
      const siguiente = { ...prev, entreno: marcaListo(plan, sigueSiPausado(prev?.entreno, t), t, real, clave) };
      if (objetivo.tipo !== 'ejercicio' || objetivo.idx === undefined) return siguiente;
      const dato = exDataTrasListo({
        paso: objetivo, exData: prev?.exercises?.[objetivo.idx], kgPlaneados: kilos?.kg ?? null, conPeso: !!ex && isLoadedExercise(ex), real,
      });
      return dato ? { ...siguiente, exercises: { ...(prev?.exercises || {}), [objetivo.idx]: dato } } : siguiente;
    });
    setEnfoque(null);
    setLlegando(true);
    setAvanzo(true);
  };
  const saltar = ({ solo = false } = {}) => {
    if (!solo && yaLoMarcoElReloj()) return;
    vibra('listo');
    const visto = paso?.clave;
    const t = Date.now();
    setAhora(t);
    const clave = enfocado && paso === enfocado ? enfocado.clave : undefined;
    escribe((prev) => (!clave && prev?.entreno && visto && !siguesEnElPaso(plan, prev.entreno, visto) ? prev
      : { ...prev, entreno: saltaPaso(plan, sigueSiPausado(prev?.entreno, t), t, clave) }));
    setEnfoque(null);
    setLlegando(true);
    setAvanzo(true);
  };
  // Mirando un paso que se tocó en «Ver todo», «Anterior» regresa a donde iba: asomarse a otro ejercicio no deshace lo hecho.
  const mirandoOtro = !!enfocado && paso === enfocado;
  const anterior = () => {
    setLlegando(false);
    setAvanzo(false);
    setCerradoEn(null);
    if (mirandoOtro) { setEnfoque(null); return; }
    escribe((prev) => ({ ...prev, entreno: vuelveAtras(plan, prev?.entreno) }));
    setEnfoque(null);
  };
  const seguirDelDescanso = ({ solo = false } = {}) => { preparaAudio(); listo(undefined, { solo }); };

  /* Lo que llega del Apple Watch: el pulso en vivo, y «Listo» / «Siguiente» tocados en la muñeca. Las funciones cambian en cada dibujo; se guardan en una referencia para que
     el oyente (que se arma una sola vez) siempre llame a la de ahora. */
  const [pulsoDelReloj, setPulsoDelReloj] = useState(null);
  // Los metros de todo el entreno del reloj (le llegan cada 2 s): la interactiva los resta por tramo.
  const [metrosDelReloj, setMetrosDelReloj] = useState(null);
  const accionesDelReloj = useRef({});
  // El paso que el reloj tiene en pantalla (su clave): un toque del reloj de ESTE paso, con la página despierta, va por el camino de siempre.
  const claveDelReloj = useRef(null);
  const idDelRelojAhora = useRef(idDelReloj);
  useEffect(() => { idDelRelojAhora.current = idDelReloj; });
  /* LOS AVISOS DEL RELOJ (24 dic 2026, `lib/avisosDelReloj.js`). Informan: no piden tocar nada ni detienen el entreno. Solo con «Teléfono y reloj». */
  const senal = useRef(null);
  useEffect(() => {
    senal.current = (paso_) => {
      if (!eligioReloj) return;
      const { estado, aviso } = paso_(senalDelReloj.current, Date.now());
      senalDelReloj.current = estado;
      setRelojApagado(estado.apagado);
      if (!aviso) return;
      avisa(avisosDelReloj()[aviso], { arriba: true, ms: 7000, error: aviso !== 'conectado' });
      anotaFalla({ tipo: 'aviso', que: `reloj: ${aviso}`, pantalla: 'entreno' });
    };
  });
  useEffect(() => escuchaReloj({
    // Un toque con clave (el reloj nuevo, 8 dic 2026): si es del paso que va y la página está a la vista, como siempre (y se borra del disco); si no (venía de
    // cuando la página dormía, o el reloj ya iba en otro paso), se aplica a su hora con todo lo demás (`ponteAlDia`). Sin clave (reloj viejo): como siempre.
    alAccion: (a, e) => {
      /* UN TOQUE EN VIVO (24 dic 2026): el reloj espera 2.5 s a que se le conteste «lo recibí»; si no, lo hace él. Por eso uno que llega tarde aquí ya no se hace: sería dos
         veces. Uno repetido, o de un paso que ya no toca, se contesta y se le reenvía en qué paso va. */
      if (e?.vivo) {
        if (e.sesion && idDelRelojAhora.current && e.sesion !== idDelRelojAhora.current) return;
        if (Date.now() - Number(e.t) > 2200) return;
        recibiElToque(e.id);
        if (toquesVistos.current.has(e.id)) return;
        toquesVistos.current.add(e.id);
        const deMarcar = a === 'listo' || a === 'siguiente';
        if (deMarcar && e.clave && e.clave !== claveDelReloj.current) { reenviaAlReloj(); return; }
        accionesDelReloj.current[a]?.();
        return;
      }
      if (!e?.clave) { accionesDelReloj.current[a]?.(); return; }
      // Si en el reloj cambió reps o kilos, también va por `ponteAlDia`: es el que los anota.
      const conDatos = !!leeToqueDelReloj(e)?.real;
      if (!conDatos && document.visibilityState === 'visible' && e.clave === claveDelReloj.current && (a === 'listo' || a === 'siguiente')) {
        if (e.id && toquesVistos.current.has(e.id)) return;
        if (e.id) toquesVistos.current.add(e.id);
        accionesDelReloj.current[a]?.();
        if (e.id) confirmaAccionesDelReloj([e.id]);
        return;
      }
      ponteAlDia.current?.();
    },
    // Si el reloj vuelve a mandar datos, se regresa a «Teléfono y reloj» (auditoría del 4 dic).
    // El reloj midiendo también es señal de vida del entreno (`latido`).
    alPulso: (b) => { senal.current?.(llegoSenal); setPulsoDelReloj(b); latido(); },
    alMetros: (m) => { senal.current?.(llegoSenal); setMetrosDelReloj(m); latido(); },
    // Cualquier otro mensaje también cuenta (24 dic 2026): sin permiso del pulso y sin metros, el reloj se daba por perdido aunque se estuviera usando.
    alSenal: () => senal.current?.(llegoSenal),
    alFaltaSesion: (id) => { if (!id || id === idDelRelojAhora.current) mandaLaSesion.current?.(); },
    alNoAbrir: () => senal.current?.(noAbrio),
  }), [latido]);
  /* Solo cuenta con la app a la vista y desde que se ve el primer paso: mientras el teléfono duerme no llega nada y no es que el reloj no esté. Al volver, se cuenta de nuevo. */
  const seEsperaAlReloj = eligioReloj && !relojApagado && hayEntreno && !esperaEmpezar;
  useEffect(() => {
    if (!seEsperaAlReloj) return undefined;
    const desdeAhora = () => { senalDelReloj.current = cuentaDesde(senalDelReloj.current, Date.now()); };
    desdeAhora();
    const alVolver = () => { if (document.visibilityState === 'visible') desdeAhora(); };
    document.addEventListener('visibilitychange', alVolver);
    const id = setInterval(() => { if (document.visibilityState === 'visible') senal.current?.(revisaSenal); }, 1000);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', alVolver); };
  }, [seEsperaAlReloj]);

  /* UN DESCANSO QUE LLEGA A CERO TERMINA SOLO: el pitido avisa y la app pasa a lo que sigue (un instante después, para que se oiga). Andrés (9 oct 2026,
     «Experiencia de workout 2.0»): el «+0:09» que seguía contando de más «podría perder el punto de que la app guíe en el entrenamiento y podría ser
     redundante con el botón de +30 s». «Seguir» lo adelanta; «+30 s» lo alarga antes de que acabe. Un descanso escrito con palabras no cuenta: espera «Seguir». */
  const descansoVencido = enDescanso && !!vista.descanso?.vencido;
  const sigueDelDescanso = useRef(null);
  useEffect(() => { sigueDelDescanso.current = seguirDelDescanso; });
  useEffect(() => {
    if (!descansoVencido) return undefined;
    let t;
    const intenta = () => { if (despertando.current) t = setTimeout(intenta, 300); else sigueDelDescanso.current?.({ solo: true }); };
    t = setTimeout(intenta, 350);
    return () => clearTimeout(t);
  }, [descansoVencido]);
  /* POR TIEMPO, PASA SOLO (regla 4 del entreno del atleta, 22 nov 2026): un paso de la lista que es por tiempo (Trote 10 min, un intervalo de 4 min en
     la bici) arranca su cuenta al llegar avanzando y, al llegar a cero, se marca solo y pasa al siguiente. Volver a él con «Anterior» no lo arranca. */
  const pasoSolo = !antes && !conRecorrido && !!paso && paso.tipo === 'ejercicio' && !!paso.pasaSola && paso.termina?.por === 'tiempo' && !mirandoOtro;
  const empezadoSolo = pasoSolo && !!entreno?.empezados?.[paso.clave];
  useEffect(() => {
    if (!pasoSolo || empezadoSolo || !llegando) return;
    const t = Date.now();
    escribe((prev) => ({ ...prev, entreno: empiezaPaso(plan, prev?.entreno, t) }));
  });
  // Regla 19 en un límite: llegó con algo que ya pasó → su cuenta arranca sola. Si no, espera «Empezar» (arranca al tocar: va por una marca, sin 3, 2, 1).
  const limiteSolo = !antes && conLimite(paso) && !mirandoOtro && avanzo && llegando && trasDescansoConTiempo && !entreno?.empezados?.[paso.clave];
  useEffect(() => {
    if (!limiteSolo) return;
    escribe((prev) => ({ ...prev, entreno: empiezaPaso(plan, prev?.entreno, Date.now()) }));
  });
  const vencidoSolo = pasoSolo && !!cuenta?.vencido;
  const listoSolo = useRef(null);
  useEffect(() => { listoSolo.current = () => listo(undefined, { solo: true }); });
  useEffect(() => {
    if (!vencidoSolo) return undefined;
    let t;
    const intenta = () => { if (despertando.current) t = setTimeout(intenta, 300); else listoSolo.current?.(); };
    t = setTimeout(intenta, 600);
    return () => clearTimeout(t);
  }, [vencidoSolo]);
  const masDescanso = () => escribe((prev) => ({ ...prev, entreno: sumaDescanso(plan, prev?.entreno, 30) }));
  // El botón grande del descanso pausa y reanuda la cuenta (30 oct 2026); en pausa no avanza sola ni deja aviso del teléfono (su `fin` es `null`).
  const pausarDescanso = () => {
    const t = Date.now();
    setAhora(t);
    escribe((prev) => ({ ...prev, entreno: pausaDescanso(plan, prev?.entreno, t) }));
  };
  const empezarCronometro = () => {
    const t = Date.now();
    setAhora(t);
    preparaAudio();
    const clave = enfocado && paso === enfocado ? enfocado.clave : undefined;
    escribe((prev) => ({ ...prev, entreno: empiezaPaso(plan, sigueSiPausado(prev?.entreno, t), t, clave) }));
  };
  const detenerCronometro = () => {
    // Si lo detuvo, no vuelve a arrancar solo (ver «POR TIEMPO, PASA SOLO»).
    setLlegando(false);
    const clave = enfocado && paso === enfocado ? enfocado.clave : undefined;
    escribe((prev) => ({ ...prev, entreno: quitaCronometro(plan, prev?.entreno, clave) }));
  };
  const alternaSonido = () => {
    const nuevo = !sonido;
    setSonido(nuevo);
    if (nuevo) preparaAudio();
    try { window.localStorage.setItem(LLAVE_DEL_SONIDO, nuevo ? 'si' : 'no'); } catch { /* sin almacenamiento */ }
  };
  /* TERMINAR ES UN SOLO PASO (botones de la sesión, 29 oct 2026): ya no hay pantalla de «Entrenamiento terminado» con su «Terminar sesión». En el último paso, «Listo» es «Mantén para
     terminar» (`terminarManteniendo`), y desde «Ver todo» está «Terminar ahora». Guarda, cierra y abre la página del workout, que pone su celebración (`PaginaDeSesionGlobal`). */
  const terminarSesion = ({ conElActual = false } = {}) => {
    if (terminando.current) return;
    seTermina();
    const t = Date.now();
    // La tarjeta del final en la pantalla bloqueada: «9 ejercicios · 52 min», unos minutos, y se quita sola. Los que hizo, no los planeados.
    const hechos = plan.pasos.filter((p) => vista.estados[p.i] === 'hecho' || (conElActual && p.i === paso?.i));
    const series = hechos.filter((p) => p.tipo === 'ejercicio').length;
    // Lo que duró, sin las pausas (y cerrando la que esté abierta, como `terminaEntreno`). Sin actividad en más de 6 h, termina en su última actividad (`fechaDelFinal`).
    const cuando = fechaDelFinal(registro, t);
    const duro = vistaDelEntreno(plan, terminaEntreno(entreno, cuando), cuando).transcurrido ?? 0;
    terminaConResumen({ nombre: nombreDelEntreno, tipo: 'trabajo', titulo: nombreDelEntreno, detalle: '', ...tarjetaDeTerminado(nombreDelEntreno, { minutos: Math.round(duro / 60000), series, ejercicios: ejerciciosDistintos(hechos) }) });
    const ruta = recorrido.ruta();
    recorrido.limpia();
    escribe((prev) => ({
      ...prev,
      ...(ruta ? { ruta } : null),
      entreno: terminaEntreno(prev?.entreno, cuando),
      completed: true,
      completedAt: prev?.completed && prev?.completedAt ? prev.completedAt : new Date(cuando).toISOString(),
    }));
    alCerrar();
    // Fase 6 (29 oct 2026): «Terminar» ya no regresa al plan, lleva a la página de este workout con «Tus stickers están listos».
    alTerminado?.();
  };
  /* Ya no queda ningún paso y la sesión no está terminada: se termina de una vez. Pasa con datos viejos (un entreno que quedó completo antes de este cambio) y cuando lo último
     que se hizo no fue un «Listo» sino «Saltar» el último paso, «Anotar resultados» o el resultado de un reloj: si no, la pantalla se quedaría sin paso que enseñar. */
  const yaCompleto = vista.completo && !registro?.completed;
  useEffect(() => { if (yaCompleto) terminarSesion(); });  // `terminarSesion` se cuida sola de correr una vez
  // El último paso: marca «Listo» (con lo real que haya) y termina.
  const terminarManteniendo = (real) => { listo(real, { solo: true }); terminarSesion({ conElActual: true }); };
  /* Salir sin terminar: la línea del recorrido también se pasa a la sesión (así no depende solo de este teléfono). Sin avance (16 dic 2026, `salidaDelEntreno`):
     no pasó nada: se quita `inicio`, no se guarda línea, se borra la copia del recorrido de este teléfono y no hay aviso. La tarjeta de la pantalla bloqueada y
     el reloj se quitan al cerrar la pantalla (el efecto que corre al desmontar, junto al de `habiaEntreno`). */
  const cerrar = () => {
    const aMedias = relojesAMedias();
    const salida = salidaDelEntreno(entreno, { ruta: recorrido.ruta(), relojAMedias: aMedias });
    if (salida.borraCopia) {
      recorrido.limpia();
      escribe((prev) => (sinAvance(prev?.entreno, { relojAMedias: aMedias }) ? { ...prev, entreno: salidaDelEntreno(prev?.entreno).entreno } : prev));
    } else if (salida.ruta) escribe((prev) => ({ ...prev, ruta: salida.ruta }));
    // Sin aviso «Tu avance se guardó» (17 dic 2026, Andrés: «no me gustan esos avisos»): la cápsula del entreno en curso ya lo dice.
    alCerrar();
  };
  // La cámara de «grabar técnica» (también en la web): sale si la función está prendida y hay a quién mandársela (quien puso el ejercicio); apagada, solo explica que viene.
  const tecnicaActiva = FUNCIONES.grabarTecnica && !!destinoDeTecnica?.id;
  // La guía completa («Ver todo», el par A/B, el cronómetro de cada paso) es de la app descargable; la web va con la básica (ver `lib/funciones.js`).
  const completo = FUNCIONES.entrenoCompleto;
  const abreTecnica = () => { if (tecnicaActiva) setGrabandoTecnica(paso); else setHoja('tecnica'); };
  const nombreDelDestino = (destinoDeTecnica?.nombre ?? '').trim().split(/\s+/)[0] || 'tu coach';
  // Lo que se le pasa a las pantallas del paso: prendida, la cámara con su ✓ si ya se mandó una de esta serie; apagada, su «Pronto» (solo en la guía completa).
  const tecnicaDelPaso = FUNCIONES.grabarTecnica
    ? (tecnicaActiva && paso ? { activa: true, etiqueta: `Grabar técnica para ${nombreDelDestino}`, onClick: abreTecnica, enviada: !!tecnicasMandadas[paso.clave] } : null)
    : (completo ? { activa: false, etiqueta: palabras.tecnicaTitulo, onClick: abreTecnica } : null);

  // El último paso que queda (contando los opcionales): ahí «Listo» se termina manteniendo el botón (ver `terminarManteniendo`).
  const esUltimo = !!paso && esElUltimoPaso(plan, entreno, paso);

  /* ---------- Un Set con reloj ---------- */
  const resultadoDelReloj = paso?.tipo === 'reloj' ? (registro?.formatos?.[paso.claveFormato] ?? null) : null;
  const guardaResultado = (r) => {
    onFormato(paso.claveFormato, r);
    setReloj(false);
    setAnotando(false);
    listo(undefined, { solo: true });
  };

  // Lo que se dice bajo el título de un Set con reloj: lo que es el formato, o las rondas de unos lapsos.
  const detalleDelReloj = (p) => (p.deLapsos ? (p.rondas > 1 ? `${p.rondas} rondas` : '') : FORMATOS[vistaDe(p.formato)]?.detalle);

  /* ---------- QUÉ PANTALLA TOCA (ver `lib/caraDelPaso.js`) ----------
     Cada paso DICE su pantalla (`paso.cara`); aquí ya no se adivina por la sesión. Andrés, 23 nov 2026: «la pantalla negra solo es para cuando se
     necesita» (regla 18). `conNumeros`: la sesión trae algún paso de la pantalla negra; de eso dependen la pregunta del teléfono, los avisos que se
     oyen y los metros que lleva, no el color de lo que se ve. */
  const conNumeros = useMemo(() => plan.pasos.some(esDeNumeros), [plan]);
  const { pantalla: queSeVe, negra: oscuro } = pantallaDelPaso({
    antes, paso, siguiente: enDescanso ? vista.siguiente : null, anterior: enDescanso ? plan.pasos[(vista.descanso?.paso?.i ?? 0) - 1] : null,
  });
  const pausarPaso = () => {
    const t = Date.now();
    setAhora(t);
    const clave = enfocado && paso === enfocado ? enfocado.clave : undefined;
    escribe((prev) => ({ ...prev, entreno: pausaPaso(plan, prev?.entreno, t, clave) }));
  };
  // Lo que se toca en el reloj (aquí abajo: ya existen las pausas).
  useEffect(() => { accionesDelReloj.current = {
    listo: () => {
      if (antes) { preparaAudio(); setAntes(false); return; }
      // Con la hoja «Fin de cada tramo» abierta en el teléfono, el «Empezar» del reloj la cierra Y empieza el tramo (24 dic 2026: antes había que tocarlo dos veces).
      if (hojaFin === 'inicio') { eligeFin(); accionDelTramo.current?.(); return; }
      if (conRecorrido) return; // con el recorrido a la vista, el reloj no marca nada
      if (accionDelTramo.current) { accionDelTramo.current(); return; }
      // Un Set con reloj sin abrir: su «Empezar» lo abre (antes lo daba por hecho).
      if (paso?.tipo === 'reloj' && !resultadoDelReloj) { setReloj(true); return; }
      avanzoElReloj.current = Date.now();
      listo(undefined, { solo: true });
    },
    siguiente: () => { if (esperaEmpezar) return; avanzoElReloj.current = Date.now(); saltar({ solo: true }); },
    // «Seguir» en el reloj quita la pausa que se puso en el teléfono: la del entreno completo, la del descanso, la del cronómetro o la del tramo.
    seguir: () => {
      if (vista.enPausa) alternaPausa();
      else if (enDescanso && vista.descanso?.pausado) pausarDescanso();
      else if (!enDescanso && cuenta?.pausado) pausarPaso();
      else if (pausaDelTramo.current) { if (tramoEnPausa) pausaDelTramo.current(); } else accionDelTramo.current?.();
    },
    // Los controles del reloj al deslizar (fila 15): pausa y terminar. «Pausa» solo pausa: si ya está en pausa, no la quita. En una serie de reps, pausa el entreno completo.
    pausa: () => {
      if (vista.enPausa || esperaEmpezar) return;
      if (enDescanso && vista.descanso?.seg != null) { if (!vista.descanso.pausado) pausarDescanso(); return; }
      if (!enDescanso && cuenta) { if (!cuenta.pausado) pausarPaso(); return; }
      if (pausaDelTramo.current) { if (!tramoEnPausa) pausaDelTramo.current(); return; }
      alternaPausa();
    },
    terminar: () => terminarSesion(),
  }; });
  // En qué va: «Tramo 3 de 8 · 1 km · 4:20–4:30 min/km», «Sprint 2 de 4 · Al máximo», o el nombre de la parte con su intensidad.
  const enQueVaDe = (p) => {
    const base = enQueVaSinCuenta(p);
    const cuenta = cuentaDelPaso(p);
    // Con la cuenta a la vista («Tramo 3 de 8»), debajo solo va qué es: la distancia y la intensidad.
    const linea = !cuenta ? null : p.tramos > 1 ? base.detalle : p.sprints > 1 ? (p.meta?.texto ?? null) : null;
    return { ...base, cuenta, linea };
  };
  const enQueVaSinCuenta = (p) => {
    if (!p) return { titulo: '' };
    const meta = p.meta?.texto ?? null;
    if (p.tramos > 1) return { titulo: `Tramo ${p.tramo} de ${p.tramos}`, detalle: [p.texto?.split(' · ')[0], meta].filter(Boolean).join(' · '), n: p.tramos, hechas: p.tramo - 1 };
    // «En series» (doble revisión, 23 nov 2026): «Sprint 2 de 4 · serie 1 de 3».
    if (p.sprints > 1) return { titulo: `${p.pieza === 'int:series' ? 'Serie' : 'Sprint'} ${p.sprint} de ${p.sprints}`, detalle: [p.bloques > 1 ? `serie ${p.bloque} de ${p.bloques}` : null, meta].filter(Boolean).join(' · ') || null, n: p.sprints, hechas: p.sprint - 1 };
    if (p.vueltas > 1) return { titulo: p.nombreDeLaPieza, detalle: `vuelta ${p.vuelta} de ${p.vueltas}`, n: p.vueltas, hechas: p.vuelta - 1 };
    return { titulo: p.nombreDeLaPieza ?? p.nombre, detalle: meta };
  };
  // «Sigue …»: lo que viene, dicho como en los dibujos («1 km · 5:45–6:15 min/km»).
  const sigueDe = (s) => {
    if (!s) return null;
    // Otro sprint u otra serie de la misma pieza: «Sprint 2 de 4».
    if (s.sprints > 1) return { nombre: `${s.pieza === 'int:series' ? 'Serie' : 'Sprint'} ${s.sprint} de ${s.sprints}`, detalle: [s.texto?.split(' · ')[0], s.meta?.texto].filter(Boolean).join(' · ') || null, deporteDeLaParte: s.deporteDeLaParte };
    if (s.tramos > 1 && s.pieza === paso?.pieza && s.serie === paso?.serie) return { nombre: s.texto?.split(' · ')[0] || s.nombre, detalle: s.meta?.texto ?? null, deporteDeLaParte: s.deporteDeLaParte };
    // Lo que se repite dice QUÉ serie viene (2 dic 2026): «Sigue · A Skips · serie 3» (en una bi-serie, «vuelta 2»).
    if (s.vueltas > 1 && !(s.tramos > 1)) return { nombre: s.nombre, detalle: `${s.ejerciciosEnSerie > 1 ? 'vuelta' : 'serie'} ${s.vuelta}`, deporteDeLaParte: s.deporteDeLaParte };
    return { nombre: s.tramos > 1 || s.sprints > 1 ? s.nombreDeLaPieza : s.nombre, detalle: [s.texto?.split(' · ')[0], s.meta?.texto].filter(Boolean).join(' · ') || null, deporteDeLaParte: s.deporteDeLaParte };
  };
  // El paso de antes de un descanso: para anotar el tiempo de un sprint corto (regla 9) o decir cuánto tardó una serie de nado (regla 7).
  const sigueDelPaso = vista.descansoDespues
    ? { nombre: 'Descanso', detalle: vista.descansoDespues.texto || null }
    : sigueDe(vista.siguiente && vista.siguiente !== paso ? vista.siguiente : null);
  const pasoAntes = enDescanso && vista.descanso ? plan.pasos[vista.descanso.paso.i - 1] : null;
  const marcaAntes = pasoAntes ? entreno?.hechos?.[pasoAntes.clave] : null;
  const corto = !!pasoAntes && pasoAntes.deLaLista && pasoAntes.sprints > 0 && pasoAntes.deporteDeLaParte !== 'nado' && pasoAntes.termina?.por === 'distancia' && Number(pasoAntes.termina.min) < METROS_PARA_GPS && !!marcaAntes;
  const anotable = corto ? { clave: pasoAntes.clave, titulo: `¿Te midieron el ${pasoAntes.pieza === 'int:series' ? 'tramo' : 'sprint'} ${pasoAntes.sprint}?`, seg: marcaAntes.seg ?? null } : null;
  const anotaTiempo = (seg) => {
    if (!anotable) return;
    escribe((prev) => {
      const e = prev?.entreno ?? {};
      const m = e.hechos?.[anotable.clave];
      if (!m) return prev;
      const { seg: _quitado, ...resto } = m;
      return { ...prev, entreno: { ...e, hechos: { ...e.hechos, [anotable.clave]: seg ? { ...resto, seg } : resto } } };
    });
  };
  const tardo = (() => {
    // Un límite que contó en vivo: al terminar, si lo logró («✓ 47 seg · lo lograste») o cuánto se pasó. Igual que el sprint con GPS (regla 11).
    if (conLimite(pasoAntes) && marcaAntes?.seg > 0) {
      const s = marcaAntes.seg;
      const lim = Number(pasoAntes.limiteSeg);
      const bien = s <= lim;
      return { titulo: pasoAntes.vueltas > 1 ? `Tu serie ${pasoAntes.vuelta} · límite ${relojDe(lim)}` : `Límite ${relojDe(lim)}`, valor: relojDe(s), bien, estado: bien ? '✓ lo lograste' : `${s - lim} seg de más` };
    }
    if (!pasoAntes || !marcaAntes || pasoAntes.deporteDeLaParte !== 'nado' || pasoAntes.termina?.por !== 'distancia') return null;
    const antesDe = plan.pasos[pasoAntes.i - 1];
    const desde = (antesDe && entreno?.hechos?.[antesDe.clave]?.t) || entreno?.inicio;
    if (!desde) return null;
    const s = Math.round((marcaAntes.t - desde) / 1000);
    if (!(s > 0)) return null;
    const m = pasoAntes.meta;
    const por100 = Number(pasoAntes.termina.min) / 100;
    const bien = m?.tipo === 'nado' && m.min ? s >= m.min * por100 - 2 && s <= m.max * por100 + 2 : null;
    return { titulo: `Tu ${pasoAntes.pieza === 'int:series' ? 'serie' : 'tramo'} ${pasoAntes.sprint ?? ''}`.trim(), valor: relojDe(s), bien, estado: bien === null ? null : bien ? '✓ en tu ritmo' : 'fuera de tu ritmo' };
  })();
  // Los metros que ya llevas de esta sesión (lo que midió el GPS en los tramos de antes), para el «total» de la pantalla del GPS.
  const metrosAntes = conNumeros && paso ? plan.pasos.slice(0, paso.i).reduce((suma, p) => {
    const m = entreno?.hechos?.[p.clave];
    if (!m || p.termina?.por !== 'distancia') return suma;
    const r = parseFloat(m.reps ?? p.termina.cantidad);
    return suma + (Number.isFinite(r) ? r * ({ km: 1000, m: 1, yd: 0.9144 }[p.termina.unidad] ?? 1) : 0);
  }, 0) : 0;

  // Cómo termina el tramo que toca ('manual' | 'auto'), o `null` (no es un tramo por distancia, o la sesión no los tiene: como siempre).
  const finDelPaso = (finSesion.pregunta || finSesion.fija) && paso && !enDescanso ? finDelTramo(paso, { elegido: relojApagado ? MANUAL : elegido, aparato }) : null;
  const pastillaDelPaso = finSesion.pregunta && finDelPaso
    ? (relojApagado && esTramoLargo(paso) ? { gris: avisosDelReloj().sinConexion }
      : pastillaDelTramo(paso, elegido) ? { gris: pastillaDelTramo(paso, elegido) } : { texto: elegido === AUTOMATICO ? 'Automático' : 'Manual', onClick: abreHojaFin })
    : null;

  // LOS AVISOS QUE SE OYEN (la lista): al empezar otro tramo, dos pitidos y vibra; a 10 seg de acabar un tramo por tiempo, uno corto.
  const avisoDeTramo = useRef({ clave: null, pronto: null });
  useEffect(() => {
    if (!conNumeros || !paso || antes) return;
    const r = avisoDeTramo.current;
    if (paso.tipo === 'ejercicio' && r.clave && r.clave !== paso.clave && llegando) { if (sonido) pitido('tramo'); vibra('toque'); }
    r.clave = paso.clave;
    if (cuenta && !cuenta.pausado && cuenta.restan === 10 && cuenta.seg > 20 && r.pronto !== paso.clave) { r.pronto = paso.clave; if (sonido) pitido('pronto'); }
  });

  /* ---------- Qué se dibuja ---------- */
  /* El fondo va teñido del color del tipo en TODA la sesión (reestructura visual, 15 oct 2026: «Fuerza» morado clarito, «Cardio» rojo clarito, como en las
     capturas de Andrés); antes solo en el descanso. */
  const fondo = aspecto?.fondo ? `${aspecto.fondo}, ${LT.bg}` : LT.bg;
  const colorDelTipo = aspecto?.fuerte ?? null; // oscurecido lo justo para la letra blanca encima
  const segmentos = segmentosDeAvance(plan, vista.estados);
  /* El tiempo que llevas: arriba, en una pastilla, y al final en el resumen. Lo quitamos del paso (9 oct, mañana: «letritas grises») y esa noche
     Andrés lo extrañó: «en ningún momento puedo ver cuánto tiempo llevo entrenando». Pasadas muchas horas (retomar al día siguiente) no se dice. */
  const tiempo = tiempoTotal(vista.transcurrido) ?? '';
  // El paso que toca, o (en un descanso) el que viene: de ahí salen los puntos de las vueltas y lo que se resalta en «Ver todo».
  const queToca = enDescanso ? vista.siguiente : paso;
  const resumenDeLaSerieDelPaso = paso?.tipo === 'ejercicio' ? resumenDeLaSerie(plan, vista.estados, paso) : null;

  const siguienteDeDescanso = enDescanso && vista.siguiente ? {
    nombre: vista.siguiente.tipo === 'reloj' ? vista.siguiente.resumen : vista.siguiente.nombre,
    // En un Set con reloj, el ejercicio cuyo video se está viendo (van pasando cada 8 s).
    detalle: vista.siguiente.tipo === 'reloj' ? (vista.siguiente.miembros[giroDelSiguiente]?.nombre ?? '') : textoDeLoPlaneado(vista.siguiente, kilosDe(vista.siguiente)),
    puntos: vista.siguiente.tipo === 'ejercicio' ? puntosDeVueltas(plan, vista.estados, vista.siguiente.serie, vista.siguiente.clave) : [],
    // La misma palabra que su pantalla: «Sprint 2 de 4», no «Serie 2 de 4».
    rotulo: vista.siguiente.sprints && vista.siguiente.pieza !== 'int:series' ? 'Sprint' : vista.siguiente.tramos > 1 ? 'Tramo' : 'Serie',
    cuenta: cuentaDelPaso(vista.siguiente),
  } : null;

  const kilosDelPaso = kilosDe(paso);
  /* QUÉ HACE ✓, DICHO ANTES (2 dic 2026): en una bi-serie el mismo botón a veces lleva al otro ejercicio y a veces cierra la vuelta. Va en una línea arriba
     de los botones. Mientras ves otro ejercicio, dice cuál ves y dónde sigue tu serie. */
  const avisoDelPar = (() => {
    const r = resumenDeLaSerieDelPaso; const par = r?.par;
    if (!par || !paso) return null;
    const i = par.findIndex((l) => l.estado === 'actual');
    if (i < 0) return null;
    if (mirandoDelPar) {
      const v = par.find((l) => l.clave === pasoVisto.clave);
      return <>Viendo <b style={{ color: LT.text }}>{v?.nombre ?? pasoVisto.nombre}</b>. Tu serie sigue en <b style={{ color: LT.text }}>{par[i].nombre}</b>.</>;
    }
    if (i < par.length - 1) return <>✓ = <b style={{ color: LT.text }}>{par[i].nombre} hecho</b> · sigue {par[i + 1].nombre}</>;
    if (r.numero !== null && r.numero < r.total) {
      const d = descansoDelPaso(plan, paso);
      return <>✓ = <b style={{ color: LT.text }}>cierra la vuelta {r.numero}</b>{d && (d.tipo === 'tiempo' || d.tipo === 'recuperar') ? ' · luego descanso' : ''}</>;
    }
    return <>✓ = <b style={{ color: LT.text }}>termina la {(r.etiqueta || 'serie').toLowerCase()}</b></>;
  })();
  const camposCambiar = paso && paso.tipo === 'ejercicio' ? camposDeCambiar(paso, { conPeso: conPeso(paso) }) : [];
  // «Anotar resultados» arranca en lo que ya se anotó de este paso; solo lo que aún no tiene nada arranca en lo planeado.
  const anotadoYa = guardadoDe(paso);
  const loAnotado = {
    ...(String(anotadoYa.repsHechas ?? '').trim() !== '' ? { reps: String(anotadoYa.repsHechas) } : null),
    ...(String(anotadoYa.weight ?? '').trim() !== '' ? { kg: String(desdeKilos(anotadoYa.weight, unidadDePeso)) } : null),
  };
  const cambiar = camposCambiar.length > 0 ? {
    campos: camposCambiar,
    planeado: { reps: cantidadPlaneada(paso) ?? '', kg: kilosDelPaso ? String(kilosDelPaso.numero) : '' },
  } : null;

  /* Qué dice el botón de ajustar lo hecho. Era «Cambiar reps o kilos» (9 oct 2026: «¿cambiar qué?»); Andrés, 16 oct 2026: «cambia el botón de "cambiar reps" por
     "anotar resultados"». Es lo que se hace ahí: anotar lo que salió, sea reps, kilos o tiempo. */
  const textoDeCambiar = cambiar ? 'Anotar resultados' : null;

  const sinPasos = !paso;
  if (sinPasos) return null;

  // Lo que vive en la hoja de pausa y en «···» (23 nov 2026; ver `HojaDePausa`): nada de lo que Gym tiene se pierde.
  const opcionesOscuras = {
    puedeAnterior: vista.puedeAnterior || mirandoOtro, onAnterior: anterior, sonido, onSonido: alternaSonido, onTerminar: terminarSesion,
    // Lo que se salta o a dónde se vuelve, dicho con la palabra de lo que está haciendo.
    saltarTexto: enDescanso ? 'Saltar el descanso' : paso?.tramos > 1 ? 'Saltar este tramo' : paso?.sprints > 0 ? `Saltar este ${paso.pieza === 'int:series' ? 'tramo' : 'sprint'}` : 'Saltar este ejercicio',
    anteriorTexto: paso?.tramos > 1 && paso.tramo > 1 ? 'Tramo anterior' : 'Volver al anterior',
  };
  /* QUÉ PANTALLA DEL TRAMO SALE (auditoría del 4 dic 2026): toda la regla vive en `pantallaDelTramo` (lib/caraDelPaso.js, con pruebas). Aquí solo se usa. */
  const pantallaTramo = pantallaDelTramo({
    paso, antes, enDescanso, aparato, relojApagado, gpsDelTelefono: fuenteDeUbicacion().disponible(),
    cerradoGps: !!paso && cerradoGps === paso.clave, sinGpsElegido: !!paso && !!sinGps[paso.nombre], sinTiempo: !!paso && sinTiempoDe === paso.clave,
  });
  const interactiva = pantallaTramo === 'interactiva';
  const conGps = ['interactiva', 'negra', 'continua', 'deAntes'].includes(pantallaTramo);
  const cardioPorTiempo = pantallaTramo === 'porTiempo';
  const negraDelTramo = conGps && !interactiva && !!finDelPaso;
  const claraPropia = interactiva || cardioPorTiempo;
  let pantalla;
  if (queSeVe === 'descansoNegro') {
    pantalla = (
      <DescansoOscuro
        descanso={vista.descanso} ahora={ahora} siguiente={sigueDe(vista.siguiente)} pulso={pulsoDelReloj} tiempo={tiempo || null}
        onLista={() => { setLlegando(false); setHoja('lista'); }} onSeguir={seguirDelDescanso} onMas={masDescanso} onPausa={pausarDescanso}
        anotable={anotable} onAnota={anotaTiempo} tardo={tardo} opciones={opcionesOscuras}
        video={videoDe(delSiguiente.ex, delSiguiente.m, { altoMaximo: '26vh', solo: true })}
      />
    );
  } else if (queSeVe === 'numeros' || (queSeVe === 'guiado' && paso.video?.url)) {
    pantalla = (
      <PantallaDeCardio
        key={paso.clave} paso={paso} cuenta={cuenta} siguiente={sigueDelPaso} pulso={pulsoDelReloj} tiempo={tiempo || null}
        video={videoDe(ejercicioDe(paso), mediosDelPaso, { altoMaximo: '26vh', solo: true })} enQueVa={enQueVaDe(paso)} esUltimo={esUltimo}
        onLista={() => { setLlegando(false); setHoja('lista'); }} onListo={(r) => listo(r)} onSaltar={saltar} onPausa={pausarPaso} onTerminar={() => terminarManteniendo()}
        fin={finDelPaso} arrancaSolo={llegando && trasDescansoConTiempo} alReloj={finDelPaso ? registraAccionDelTramo : null} pastilla={pastillaDelPaso}
        onArranco={(t) => escribe((prev) => ({ ...prev, entreno: iniciaEntreno(prev?.entreno, t, plan) }))}
        opciones={opcionesOscuras} tecnica={tecnicaDelPaso} clara={!oscuro} color={colorDelTipo}
      />
    );
  } else if (antes) {
    pantalla = (
      <PantallaAntesDeEmpezar
        color={colorDelTipo}
        nombre={sinDuracion(dia.name || '') || 'Tu sesión'} notas={notasDeLaSesion}
        // La clase ya es un paso del entreno (con «Empezar» arranca su video): aquí solo su portada, si el coach eligió una (23 nov 2026).
        clase={claseDeLaSesion && typeof dia.claseExtra?.portada === 'string' && dia.claseExtra.portada
          ? <img src={dia.claseExtra.portada} alt="" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 20, marginBottom: 14 }} />
          : null}
        onEmpezar={() => { preparaAudio(); setAntes(false); }} onSalir={cerrar}
      />
    );
  } else if (enDescanso) {
    pantalla = (
      <PantallaDeDescanso
        descanso={vista.descanso} siguiente={siguienteDeDescanso} empezarYa={vista.descanso?.restan !== null && (vista.siguiente?.tipo === 'reloj' || conLimite(vista.siguiente)) ? `Empezar ya · ${vista.siguiente?.tipo === 'reloj' ? 'el reloj' : 'el límite'} arranca al tocar` : null} video={videoDe(delSiguiente.ex, delSiguiente.m, { enCarta: true, altoMaximo: '30vh', solo: true })} sonido={sonido}
        puedeAnterior={vista.puedeAnterior} onSeguir={seguirDelDescanso} onMas={masDescanso} onPausa={pausarDescanso} onAnterior={anterior} onSonido={alternaSonido} color={colorDelTipo}
        ahora={ahora} pulso={pulsoDelReloj}
        arriba={tardo || anotable ? <><TardoClaro tardo={tardo} />{anotable && <AnotaTiempo key={anotable.clave} clara titulo={anotable.titulo} inicial={anotable.seg} onAnota={anotaTiempo} />}</> : null}
      />
    );
  } else if (paso.tipo === 'reloj') {
    pantalla = (
      <PantallaDeReloj
        paso={paso} detalle={detalleDelReloj(paso)} resultado={resultadoDelReloj} puedeAnterior={vista.puedeAnterior || mirandoOtro}
        enMarcha={relojAMedias(`${userId}:${sesionId}:${paso.claveFormato}`)}
        onIniciar={() => { preparaAudio(); setReloj(true); }} onAnotar={() => setAnotando(true)} onListo={() => listo()}
        onSaltar={saltar} onAnterior={anterior} tecnica={tecnicaDelPaso} color={colorDelTipo}
        esUltimo={esUltimo} onTerminar={() => terminarManteniendo()}
      />
    );
  } else if (cardioPorTiempo) {
    // Fila 12: una máquina por tiempo (bici fija, remo, esquí, caminadora del Híbrido) en la interactiva; «Quitar el tiempo» en «···».
    pantalla = (
      <PasoPorTiempo
        key={paso.clave} paso={paso} cuenta={cuenta} pulso={pulsoDelReloj} tiempoTotal={tiempo || null} conReloj={aparato === 'ambos'}
        encabezado={paso.nombreDeLaPieza ?? ''} notaCoach={paso.nota ?? null} sigueTexto={sigueDelPaso ? [sigueDelPaso.nombre, sigueDelPaso.detalle].filter(Boolean).join(' · ') : ''}
        onEmpezar={empezarCronometro} onPausa={pausarPaso} onListo={listo} onLista={() => { setLlegando(false); setHoja('lista'); }}
        opciones={{ ...opcionesOscuras, onSaltar: saltar, onQuitarTiempo: () => { detenerCronometro(); setSinTiempoDe(paso.clave); } }} alReloj={registraAccionDelTramo}
      />
    );
  } else if (queSeVe === 'lejos') {
    // Técnica y calentamiento con ejercicios: el teléfono está en el piso (ver `PasoDeLejos`).
    pantalla = (
      <PasoDeLejos
        key={paso.clave} paso={paso} nota={paso.nota ?? null} descanso={descansoDelPaso(plan, paso)} tecnica={tecnicaDelPaso} color={colorDelTipo}
        video={videoDe(ejercicioDe(paso), mediosDelPaso, { altoMaximo: 'var(--vh, 34vh)', solo: true })}
        sigue={sigueDelPaso ? [sigueDelPaso.nombre, sigueDelPaso.detalle].filter(Boolean).join(' · ') : null}
        puedeAnterior={vista.puedeAnterior || mirandoOtro} onAnterior={anterior} onAnotar={cambiar ? () => setHoja('cambiar') : null} onSaltar={saltar}
        esUltimo={esUltimo} onTerminar={() => terminarManteniendo()}
        boton={paso.deporteDeLaParte === 'nado' || (paso.termina?.por === 'distancia' && !paso.transicion) ? 'Llegué' : 'Listo'}
        ayuda={paso.termina?.por !== 'distancia' || paso.transicion ? null
          : paso.deporteDeLaParte === 'nado' ? (paso.sprints ? 'tócalo al llegar a la orilla' : null) : paso.sprints ? 'tócalo al volver · ahí empieza tu descanso' : 'tócalo al terminar'}
        // De 100 m en adelante, «Empezar» y «Llegué» (menos de 100 m: un solo toque al terminar). La alberca sigue con su toque en la orilla.
        dosToques={paso.termina?.por === 'distancia' && !paso.transicion && paso.deporteDeLaParte !== 'nado' && Number(paso.termina.min) >= 100}
        arrancaSolo={llegando && trasDescansoConTiempo} onArranco={(t) => escribe((prev) => ({ ...prev, entreno: iniciaEntreno(prev?.entreno, t, plan) }))}
        onListo={(r) => listo(r)} alReloj={paso.termina?.por === 'distancia' && paso.deporteDeLaParte !== 'nado' ? registraAccionDelTramo : null}
        pastilla={finDelPaso && esTramoLargo(paso) && elegido === AUTOMATICO && aparato === 'telefono' ? `${paso.nombre}: manual` : null}
      />
    );
  } else {
    const siguiente = vista.siguiente && vista.siguiente !== paso
      ? (vista.siguiente.tipo === 'reloj' ? vista.siguiente.resumen : [sigueDe(vista.siguiente)?.nombre ?? vista.siguiente.nombre, vista.siguiente.vueltas > 1 ? sigueDe(vista.siguiente)?.detalle : null].filter(Boolean).join(' · '))
      : '';
    pantalla = (
      <PantallaDePaso
        // El video toma el alto y el ancho que le da el acomodo del paso (ver `lib/acomodoDelPaso.js`).
        // Mientras se ve otro ejercicio de la bi-serie (`pasoVisto`), su nombre, video, cifras y nota; lo demás sigue siendo del que toca.
        paso={pasoVisto} video={pasoVisto.tipo === 'ejercicio' ? videoDe(ejercicioDe(pasoVisto), mediosDelVisto, { alto: 'var(--vh)', anchoMaximo: 'var(--vid-max, 100%)', sinMargen: true }) : null}
        cifras={cifrasConExplicacion(pasoVisto, mirandoDelPar ? kilosDe(pasoVisto) : kilosDelPaso).map((x) => (x.etiqueta === 'límite' && cuentaLimite && !mirandoDelPar
          ? { ...x, valor: cuentaLimite.vencido ? `+${relojDe(cuentaLimite.pasado)}` : relojDe(cuentaLimite.restan), etiqueta: cuentaLimite.vencido ? 'de más' : 'quedan', destacado: !cuentaLimite.vencido, explica: null }
          : x))} anotado={anotadoDe(pasoVisto)}
        onQueEs={(c) => {
          setQueEs(queEsLaCifra(c, kilosDelPaso ? `${kilosDelPaso.aprox ? '≈' : ''}${kilosDelPaso.valor} ${kilosDelPaso.unidad}` : null));
          setQueEsVisto(true);
          try { window.localStorage.setItem(LLAVE_QUE_ES, '1'); } catch { /* sin almacenamiento: el globo puede volver a salir */ }
        }}
        globo={!queEsVisto}
        notaDe={destinoDeTecnica?.nombre?.trim()
          ? { texto: `Nota de ${nombreDelDestino}`, inicial: nombreDelDestino.charAt(0).toUpperCase() }
          : { texto: salud ? 'Nota de tu fisio' : 'Nota de tu coach', inicial: null }}
        sigue={siguiente} resumen={resumenDeLaSerieDelPaso}
        mirando={mirandoDelPar ? { volverA: resumenDeLaSerieDelPaso?.par?.find((l) => l.estado === 'actual')?.letra ?? 'A' } : null}
        onVer={(clave) => setAsomado(clave === paso.clave ? null : clave)} onVolver={() => setAsomado(null)}
        aviso={avisoDelPar} miniaturaDe={miniaturaDelPar}
        cronometro={mirandoDelPar ? null : (completo || paso.pasaSola) && paso.termina?.por === 'tiempo' ? (
          <CronometroDelPaso segundos={paso.termina.valor ?? paso.termina.min} cuenta={cuenta} onEmpezar={empezarCronometro} onQuitar={detenerCronometro} />
        ) : conLimite(paso) && !cuentaLimite && !limiteSolo ? (
          // Regla 19, fila 4: nada antes. Un toque, y la cuenta arranca en ese instante (va por una marca: sin 3, 2, 1).
          <CronometroDelPaso segundos={paso.limiteSeg} cuenta={null} onEmpezar={empezarCronometro} texto={`Empezar · el límite arranca al tocar`} />
        ) : null}
        etiquetaDeCambiar={textoDeCambiar} puedeAnterior={vista.puedeAnterior || mirandoOtro}
        onListo={() => listo()} onCambiar={() => setHoja('cambiar')} onSaltar={saltar} onAnterior={anterior}
        tecnica={tecnicaDelPaso} color={colorDelTipo} esUltimo={esUltimo} onTerminar={() => terminarManteniendo()}
        onUsarGps={!mirandoDelPar && esPasoConGps(paso) && fuenteDeUbicacion().disponible() && (cerradoGps === paso.clave || sinGps[paso.nombre]) ? () => {
          setCerradoGps(null);
          const { [paso.nombre]: _quitado, ...resto } = sinGps;
          setSinGps(resto);
          try { window.localStorage.setItem(LLAVE_SIN_GPS, JSON.stringify(resto)); } catch { /* sin almacenamiento */ }
        } : null}
      />
    );
  }

  const ejerciciosDelReloj = paso?.tipo === 'reloj' ? paso.miembros.map((m) => ({ ex: dia.exercises[m.idx], idx: m.idx })) : [];
  // Un Set en lapsos corre los tramos que armó el motor (ver `pasosDeLaSesion`); un formato, los suyos.
  const tramosDelReloj = paso?.tipo === 'reloj' ? (paso.deLapsos ? paso.tramos.filter((t) => t.tipo === 'trabajo').length : tramosDeTrabajo(paso.formato, paso.miembros.length)) : 0;
  const nombreDelReloj = paso?.deLapsos ? 'Lapsos personalizados' : paso?.resumen;
  // El reloj se abre SOLO cuando se llegó avanzando a un Set con reloj que no tiene resultado, y la persona no lo cerró ya.
  const relojSolo = llegando && paso?.tipo === 'reloj' && !mirandoOtro && !resultadoDelReloj && !anotando && cerradoEn !== paso.claveFormato;
  // Regla 19 (ver arriba): el Set con reloj corre ya si llegó con algo que ya pasó; si no, «Antes de empezar» y «Empezar».
  // Tras un descanso con tiempo (el descanso fue su repaso, con los videos): corre ya. Si no, «Antes de empezar» y espera «Empezar».
  const arrancaSoloElReloj = avanzo && relojSolo && trasDescansoConTiempo;
  const cierraReloj = () => { setReloj(false); setCerradoEn(paso?.claveFormato ?? null); };

  // «Siguiente: …» de la pantalla con mapa: el descanso que sigue, o el siguiente ejercicio con lo que pide («400 m a 4:25 min/km»).
  const sigPasoGps = paso?.i != null ? plan.pasos[paso.i + 1] : null;
  const siguienteDeGps = !sigPasoGps ? null : (sigPasoGps.tipo === 'descanso'
    ? `Descanso${sigPasoGps.texto ? ` ${sigPasoGps.texto}` : ''}`
    : [sigPasoGps.nombre === paso.nombre ? null : sigPasoGps.nombre, pedidoEnUnaLinea(sigPasoGps.texto || '', sigPasoGps.meta?.texto ?? '')].filter(Boolean).join(' · '));
  // Los lapsos por distancia del reloj también llevan mapa, si el teléfono tiene GPS.
  const gpsEnElReloj = fuenteDeUbicacion().disponible();

  return createPortal(
    <PantallaCompleta capa="ventana" zonas="ninguna" altoVisible
      style={{
        background: claraPropia ? '#F4F5F8' : oscuro || negraDelTramo ? NEGRO : fondo, display: 'flex', flexDirection: 'column', fontFamily: FONT,
        // El color de la sesión para las hojas de abajo («Lo que hiciste», «Tu resultado»): ver `circulo` en `PantallasDelEntreno`.
        '--acento': colorDelTipo ?? LT.blue,
        ...(claraPropia ? { paddingTop: 'calc(10px + var(--zona-arriba))' } : oscuro || negraDelTramo ? { color: '#fff', paddingTop: 'calc(10px + var(--zona-arriba))' } : null),
      }}
    >
      {!oscuro && !claraPropia && !negraDelTramo && <BarraDelEntreno
        segmentos={segmentos} fondo={fondo} palabras={palabras} tiempo={tiempo || null} color={colorDelTipo ?? undefined}
        onLista={() => { setLlegando(false); setHoja('lista'); }}
      />}
      {/* El paso con GPS (200 m o más) ocupa el lugar del paso normal, con la barra «Workout» arriba; «Sin GPS» o cerrar el mapa devuelve el paso normal. */}
      {conGps ? (
        <PasoConGps
          key={paso.clave} paso={paso} meta={metrosDelPaso(paso) ?? Number(paso.termina?.min)} carga={paso.meta?.texto ?? ''} color={colorDelTipo ?? undefined} siguiente={siguienteDeGps} pulso={pulsoDelReloj}
          onTermina={({ metros, seg, fin }) => {
            // Si el sprint fue lo primero del entreno, el entreno empezó cuando arrancó el sprint (no al marcarlo): si no, el tiempo total no lo contaría.
            escribe((prev) => ({ ...prev, entreno: iniciaEntreno(prev?.entreno, fin - seg * 1000, plan) }));
            listo({ reps: cantidadEnUnidad(metros, paso.termina.unidad), seg });
          }}
          arrancaSolo={interactiva || finDelPaso ? llegando && trasDescansoConTiempo : llegando}
          onAnotar={({ metros }) => { setMedidoGps({ clave: paso.clave, reps: cantidadEnUnidad(metros, paso.termina.unidad) }); setCerradoGps(paso.clave); setHoja('cambiar'); }}
          onCerrar={() => setCerradoGps(paso.clave)}
          sonido={sonido} opciones={opcionesOscuras}
          fin={finDelPaso} pastilla={pastillaDelPaso} alReloj={finDelPaso ? registraAccionDelTramo : null} {...(finDelPaso === AUTOMATICO ? { segResultado: 1 } : null)}
          interactiva={interactiva} continua={pantallaTramo === 'continua'} deAntes={pantallaTramo === 'deAntes'} metrosDelReloj={metrosDelReloj}
          llegueDesdeElInicio={llegueSiempre} alCerrarConLlegue={() => setLlegueSiempre(true)} encabezado={paso.nombreDeLaPieza && paso.nombreDeLaPieza !== paso.nombre ? paso.nombreDeLaPieza : ''}
          titulo={paso.nombre} notaCoach={paso.nota ?? null} sigueTexto={siguienteDeGps ?? ''}
          videoAntes={videoDe(ejercicioDe(paso), mediosDelPaso, { altoMaximo: '120px', solo: true })}
          oscura={(oscuro || negraDelTramo) && !interactiva} tiempoTotal={tiempo || null} onLista={() => { setLlegando(false); setHoja('lista'); }} enQueVa={enQueVaDe(paso)}
          sigue={sigueDelPaso} limiteSeg={paso.limiteSeg ?? null} kmTotalesAntes={metrosAntes}
        />
      ) : pantalla}
      {conTiempos && permisoAvisos === 'no' && !avisosContestado && (
        <AvisoDeAvisosApagados oscuro={oscuro} onAjustes={() => abreAjustes()} onCerrar={() => setAvisosContestado(true)} />
      )}
      {/* «Fin de cada tramo»: la primera vez al empezar (con «Iniciar entreno»), y desde la pastilla de arriba (con «Listo»). */}
      <HojaDeOpciones
        abierta={!!hojaFin} titulo="Fin de cada tramo" opciones={opcionesDeLaHoja(aparato)} valor={marcado} onCambio={setMarcado}
        boton={hojaFin === 'inicio' ? 'Iniciar entreno' : 'Listo'} onBoton={eligeFin} onCerrar={hojaFin === 'inicio' ? eligeFin : () => setHojaFin(null)}
      />

      {hoja === 'lista' && (
        <HojaDeLista
          color={colorDelTipo}
          tarjetas={tarjetasDeLaLista(plan, vista.estados, queToca?.clave ?? null, { kilosDe, resultadoDe })} miniaturaDe={miniaturaDeFila} palabras={palabras}
          onElegir={(clave) => { setLlegando(false); setEnfoque(clave); setHoja(null); }}
          onTerminar={() => terminarSesion()}
          onSalir={cerrar}
          onCerrar={() => setHoja(null)}
          onPausa={alternaPausa} enPausa={vista.enPausa}
        />
      )}
      {hoja === 'cambiar' && cambiar && (
        <HojaDeCambiar
          campos={cambiar.campos} planeado={cambiar.planeado} inicial={medidoGps && medidoGps.clave === paso?.clave ? { ...loAnotado, reps: medidoGps.reps } : loAnotado} unidadDePeso={etiquetaUnidad(unidadDePeso)}
          resumen={textoDeLoPlaneado(paso, kilosDelPaso)}
          onGuardar={(tocado) => {
            setHoja(null);
            setMedidoGps(null);
            const real = {};
            if (tocado.reps !== undefined && tocado.reps !== '') real.reps = tocado.reps;
            if (tocado.kg !== undefined && tocado.kg !== '') real.kg = String(aKilos(tocado.kg, unidadDePeso));
            listo(Object.keys(real).length ? real : undefined);
          }}
          onCerrar={() => { setHoja(null); setMedidoGps(null); }}
        />
      )}
      {hoja === 'tecnica' && <HojaDeTecnica palabras={palabras} onCerrar={() => setHoja(null)} />}
      {queEs && <HojaDeQueEs titulo={queEs.titulo} texto={queEs.texto} color={colorDelTipo} onCerrar={() => setQueEs(null)} />}
      {grabandoTecnica && tecnicaActiva && (
        <Suspense fallback={null}>
          <GrabaTecnica
            atletaId={userId} destino={destinoDeTecnica} sesionId={sesionId} clave={grabandoTecnica.clave}
            ejercicio={grabandoTecnica.tipo === 'ejercicio' ? grabandoTecnica.nombre : (grabandoTecnica.resumen || 'Set')}
            detalle={grabandoTecnica.tipo === 'ejercicio' && grabandoTecnica.vueltas > 1 ? `Serie ${grabandoTecnica.vuelta} de ${grabandoTecnica.vueltas}` : null}
            intentoDe={tecnicasMandadas[grabandoTecnica.clave] ?? null}
            alEnviar={(id) => setTecnicasMandadas((prev) => ({ ...prev, [grabandoTecnica.clave]: id }))}
            alCerrar={() => setGrabandoTecnica(null)}
          />
        </Suspense>
      )}

      {!antes && (reloj || relojSolo) && paso?.tipo === 'reloj' && (
        <RelojDelBloque
          key={paso.claveFormato}
          formato={paso.formato} plan={paso.tramos ?? null} ejercicios={ejerciciosDelReloj} serie={paso.serie} resumen={nombreDelReloj}
          clave={`${userId}:${sesionId}:${paso.claveFormato}`} empezarYa={reloj} arrancaSolo={!reloj && arrancaSoloElReloj} onGuardar={guardaResultado} onCerrar={cierraReloj}
          barra={<BarraDelEntreno segmentos={segmentos} fondo={fondo} palabras={palabras} tiempo={tiempo || null} color={colorDelTipo ?? undefined} onLista={() => { setLlegando(false); setHoja('lista'); }} />}
          conGps={gpsEnElReloj || aparato === 'ambos'} sinGps={sinGps} colorDelTipo={colorDelTipo ?? undefined} fondo={fondo}
          conReloj={aparato === 'ambos'} metrosDelReloj={metrosDelReloj} alReloj={registraAccionDelTramo} alRelojDelSet={setDatosDelSet}
          videoDe={(ex) => videoDe(ex, medios?.(ex) ?? null, { altoMaximo: '30vh', solo: true })}
          miniaturaDe={(ex) => { const m = medios?.(ex); return m && (m.portada || m.videos?.[0]) ? <Portada foto={m.portada} video={m.videos?.[0]?.url} desde={m.videos?.[0]?.inicio} hasta={m.videos?.[0]?.fin} style={{ position: 'absolute', inset: 0 }} /> : null; }}
        />
      )}
      {primeraVez.elemento}
      {anotando && paso?.tipo === 'reloj' && (
        <ResultadoDelBloque
          formato={paso.formato} resumen={nombreDelReloj} inicial={resultadoDelReloj}
          sugerido={{ seg: null, rondas: 0, tramos: [], completados: tramosDelReloj, de: tramosDelReloj }}
          onGuardar={guardaResultado}
          onBorrar={resultadoDelReloj ? () => { onFormato(paso.claveFormato, null); setAnotando(false); } : undefined}
          onCerrar={() => setAnotando(false)}
        />
      )}
    </PantallaCompleta>,
    document.body,
  );
}
