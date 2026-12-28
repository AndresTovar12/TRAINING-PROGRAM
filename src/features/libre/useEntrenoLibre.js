import { ponCorriendo } from '@/lib/recorridosEstado';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { agregaPunto, fuenteDeUbicacion } from '@/lib/ubicacion';
import { LLAVE_ULTIMA_UBICACION } from '@/lib/mapaNativo';
import { pideQueNoSeApague } from '@/lib/pantallaEncendida';
import {
  cronometroNuevo, cronometroVigente, familiaDelDeporte, pausa as pausar, reanuda as reanudar, segundosDe,
} from '@/lib/entrenoLibre';
import { desplazamientoDe } from '@/lib/actividades';
import { pasoDeCarrera } from '@/lib/pasoDeCarrera';
import { sigueMovimiento } from '@/lib/movimientoNativo';
import { anotaEnTraza, anotaSensorEnTraza, cierraTraza, empiezaTraza, grabaTraza } from '@/lib/trazaGps';
import { enLaApp } from '@/lib/nativo';
import { useEstadoOpcional, useStorageOpcional } from '@/contexts/AppStateContext';
import { usePlanOpcional } from '@/contexts/PlanContext';
import { vibra } from '@/lib/avisosNativos';
import { TIPO_ENTRENO_LIBRE, conPendientes, cuentaDeEntrenos, entrenosRecientes, guardaEntrenoLibre, paginaDeEntrenos } from '@/lib/entrenoLibreApi';
import {
  descartaCarreraNativa, escuchaCarreraNativa, estadoDeCarreraNativa, guardaLaBandeja, pausaCarreraNativa, reanudaCarreraNativa, sigueFinDelReloj,
} from '@/lib/carreraNativa';
import { avisaQueTerminoElReloj } from '@/lib/relojApple';
import { useCola } from '@/lib/colaDelTelefono';
import { guardaEnElTelefono, leeDelTelefono } from '@/lib/almacenDelTelefono';
import { alVolverLaSenal, haySenalAhora } from '@/lib/senal';
import { AVISO_ENTRENO_BORRADO, mezclaEntrenos, sesionesDelPlan } from '@/lib/entrenosDelPlan';
import { useRutaEnSilencio } from '@/lib/useRutaEnSilencio';

/* El estado del entreno libre. El cronómetro vive en `localStorage` (por persona): así sobrevive a cerrar la hoja, a cambiar de pestaña y a recargar la página; se cuenta con fechas
   (no con «ticks»), así que con la pantalla bloqueada el tiempo sigue corriendo bien. Lo guardado en la base lo piden `entrenosRecientes` y el resumen. */

const llave = (userId) => `tl:entreno-libre:${userId}`;
/** El ajuste «Pausa automática» (Mi perfil → Dispositivos). Encendido si nunca se tocó. */
export const LLAVE_PAUSA_AUTOMATICA = 'ajustes:pausa-automatica';
/** Una pausa de más de esto apaga el GPS (indicador azul y batería); al reanudar vuelve a encenderse y tarda unos segundos en encontrar señal. */
const PAUSA_LARGA_MS = 5 * 60 * 1000;
const llaveDeRuta = (userId) => `tl:entreno-libre-ruta:${userId}`;
// La ruta EN SILENCIO de un entreno sin mapa (pádel, gimnasio, fútbol): aparte de la del GPS, porque nunca se vuelve distancia ni ritmo (sección 8b).
const llaveDeSilencio = (userId) => `tl:entreno-libre-silencio:${userId}`;

function lee(userId) {
  try {
    const c = JSON.parse(localStorage.getItem(llave(userId)) ?? 'null');
    return cronometroVigente(c) ? c : null;
  } catch { return null; }
}
function escribe(userId, c) {
  try { if (c) localStorage.setItem(llave(userId), JSON.stringify(c)); else localStorage.removeItem(llave(userId)); } catch { /* sin almacenamiento: el cronómetro vive solo mientras la pantalla esté abierta */ }
}
function leeRuta(userId, cual = llaveDeRuta) {
  try { const r = JSON.parse(localStorage.getItem(cual(userId)) ?? '[]'); return Array.isArray(r) ? r : []; } catch { return []; }
}
function escribeRuta(userId, r, cual = llaveDeRuta) {
  try { if (r?.length) localStorage.setItem(cual(userId), JSON.stringify(r)); else localStorage.removeItem(cual(userId)); } catch { /* sin almacenamiento: la ruta vive mientras la pantalla esté abierta */ }
}

/**
 * La señal del GPS ANTES de salir («Buscando señal…» → «GPS listo»): escucha la fuente mientras `activo` y dice cómo va.
 * Devuelve 'no_hay' | 'buscando' | 'lista' | 'negado' | 'sin_senal'.
 */
export function useSenalGps(activo) {
  const fuente = fuenteDeUbicacion();
  const hay = fuente.disponible();
  const [estado, setEstado] = useState('buscando');
  useEffect(() => {
    if (!activo || !hay) return undefined;
    return fuente.sigue((p) => setEstado(p.precision <= 30 ? 'lista' : 'buscando'), (e) => setEstado(e));
  }, [activo, hay, fuente]);
  return hay ? estado : 'no_hay';
}

/**
 * DÓNDE ESTÁS ahora, ANTES de salir: el último punto REAL del GPS (o, al abrir, la última ubicación que ya tiene el iPhone, de hace 30 s o menos). Devuelve `{ lat, lon, pre?, vel?, rumbo? }` o `null` mientras no llega ninguno.
 * Desde el 8 dic 2026 ya NO arranca con la ubicación guardada: esa solo centra el mapa al abrir (`inicioDelMapa`), sin puntito; el puntito sale cuando llega el
 * GPS real, directo en su lugar. Si el GPS ya tenía un punto reciente (`fuenteDelTelefono` lo entrega al instante), ese es el primero.
 */
export function useUbicacionActual(activo) {
  const [punto, setPunto] = useState(null);
  const fuente = fuenteDeUbicacion();
  const hay = fuente.disponible();
  useEffect(() => {
    if (!activo || !hay) return undefined;
    /* EL PUNTO AZUL AL INSTANTE (10 dic 2026, como Aura): la última ubicación que YA tiene el iPhone (de hace 30 s o menos, con su error para el círculo de
       precisión), mientras llegan los puntos del GPS, que la afinan solos. Nunca la ubicación guardada de la app (`tl:ultima-ubicacion`: solo centra el mapa). */
    let real = false;
    fuente.ultimoConocido?.().then((u) => {
      if (real || !u || !(u.precision <= 100)) return;
      setPunto((antes) => antes ?? { lat: u.lat, lon: u.lon, pre: Math.round(u.precision) });
    }).catch(() => {});
    return fuente.sigue((p) => {
      if (!(p.precision <= 100)) return;
      real = true;
      const nuevo = { lat: p.lat, lon: p.lon, en: Date.now() };
      // `pre`, `vel` y `rumbo` solo viajan al mapa (el círculo de precisión y el cono del punto); al teléfono se guarda solo el lugar.
      setPunto({
        lat: p.lat, lon: p.lon, ...(typeof p.precision === 'number' ? { pre: Math.round(p.precision) } : {}),
        ...(typeof p.vel === 'number' ? { vel: p.vel } : {}), ...(typeof p.rumbo === 'number' ? { rumbo: p.rumbo } : {}),
      });
      try { localStorage.setItem(LLAVE_ULTIMA_UBICACION, JSON.stringify(nuevo)); } catch { /* sin almacenamiento: solo se pierde el «último lugar» */ }
    }, () => {});
  }, [activo, hay, fuente]);
  return punto;
}

/** Una carrera terminada de la bandeja de la carrera nativa (`lib/carreraNativa.js`) se guarda como cualquier entreno libre: con su id y su traza. */
export const guardaEntradaNativa = (userId) => (e) => guardaEntrenoLibre({
  atletaId: e.usuario || userId, id: e.id, traza: e.traza ?? null, deporte: e.deporte, inicioMs: e.inicioMs, duracionS: e.duracionS, distanciaM: null,
  muestras: e.muestras, titulo: e.actividad?.nombre ?? null, llevaDistancia: e.actividad ? !!e.actividad.gps : null,
});

/** El cronómetro de quien entró: `{ cronometro, segundos, inicia, pausa, reanuda, termina, descarta }`. `termina()` devuelve lo que hace falta para guardar y lo deja listo para borrarse con `descarta()`. */
export function useCronometroLibre(userId) {
  const [cronometro, setCronometro] = useState(() => (userId ? lee(userId) : null)); // (si cambia la persona, la app se vuelve a armar: no hace falta volver a leer)
  const [ahora, setAhora] = useState(() => Date.now());

  // Un tic por segundo solo mientras corre (en pausa o sin cronómetro no se mueve nada).
  const corre = !!cronometro && cronometro.pausadoEn == null;
  useEffect(() => {
    if (!corre) return undefined;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [corre]);

  const cambia = useCallback((c) => { setCronometro(c); if (userId) escribe(userId, c); setAhora(Date.now()); }, [userId]);
  // Con un entreno libre en curso no sale ningún recorrido (`lib/recorridosEstado.js`).
  const hayUno = !!cronometro;
  useEffect(() => { ponCorriendo('libre', hayUno); }, [hayUno]);
  const reflejo = useRef(cronometro);
  useEffect(() => { reflejo.current = cronometro; });
  const cambiaReflejo = useRef(cambia);
  useEffect(() => { cambiaReflejo.current = cambia; });

  /* LA CARRERA NATIVA (Entrega 2, `lib/carreraNativa.js`): en el iPhone la carrera con mapa vive en Swift. Aquí solo se REFLEJA su cronómetro (`nativa: true`):
     así «Entreno en curso», el reloj del cuadrito y volver a la pantalla funcionan igual. Al abrir se pregunta cuál va (si iOS cerró la app a media carrera,
     el iPhone la retomó) y se guarda lo que quedó en la bandeja (una carrera terminada que la página no alcanzó a guardar). */
  useEffect(() => {
    if (!userId) return undefined;
    let vigente = true;
    const adopta = (c) => {
      if (!vigente) return;
      const actual = reflejo.current;
      if (c?.nativa) { if (JSON.stringify(c) !== JSON.stringify(actual)) cambiaReflejo.current(c); } else if (actual?.nativa) cambiaReflejo.current(null);
    };
    estadoDeCarreraNativa().then((r) => { if (r) adopta(r.cronometro); }).catch(() => {});
    guardaLaBandeja(guardaEntradaNativa(userId)).catch(() => {});
    // El reloj que acompañó la carrera ya guardó su entreno: la app va por el pulso, como cuando lo cerraba la página.
    sigueFinDelReloj(avisaQueTerminoElReloj);
    const quita = escuchaCarreraNativa('estado', (e) => adopta(e.cronometro ?? null));
    return () => { vigente = false; quita(); };
  }, [userId]);

  /* LA RUTA (solo si se empezó con GPS): cada punto de la fuente se vuelve una muestra en el segundo del entreno (sin pausas).
     En pausa se SIGUE escuchando y los puntos se ignoran (auditoría del GPS, 27 oct 2026): antes se soltaba el GPS, el teléfono lo apagaba y al reanudar se
     perdían los primeros segundos mientras volvía a encontrar la señal. Pasados 5 min de pausa sí se suelta (ver arriba).
     PAUSA AUTOMÁTICA (como Strava, `decidePausaAutomatica`; por familia desde el 3 nov 2026): con cada punto se decide si se detuvo o volvió a moverse. La pausa cuenta desde que se detuvo
     y la vuelta desde que arrancó; vibra en los dos casos. Una pausa manual nunca se quita sola. Se guarda en `localStorage` como el cronómetro, para que sobreviva a cerrar la hoja o
     recargar. Con la pantalla bloqueada el navegador deja de medir; la app instalable trae su fuente con segundo plano (ver `lib/ubicacion.js`). */
  const [muestras, setMuestras] = useState(() => (userId ? leeRuta(userId) : []));
  const vivo = useRef(cronometro);
  useEffect(() => { vivo.current = cronometro; });
  const [pausaAutomatica] = useStorageOpcional(LLAVE_PAUSA_AUTOMATICA, true);
  const conPausaAutomatica = useRef(pausaAutomatica);
  useEffect(() => { conPausaAutomatica.current = pausaAutomatica; });
  // Lo que la pausa automática y la ruta van llevando entre punto y punto (`pasoDeCarrera`): las lecturas del GPS, los metros contados, cuándo arrancó o se
  // reanudó, cuándo fue la última pausa automática y lo que llevaba de pausas al último punto (para marcar el primero tras una pausa).
  const enCurso = useRef({ lecturas: [], metros: 0, arranque: cronometro?.inicio ?? 0, reanudadoEn: null, pausadoEn: null, pausasAlUltimo: cronometro?.pausas ?? 0 });
  // `parado` (8 dic 2026, `pasoDeCarrera`): 3 s sin rebote y sin avance claro. La pantalla lo pasa a `enVivo` y el ritmo se apaga de inmediato.
  const [parado, setParado] = useState(false);
  const procesa = useRef(null); // lo que se hace con cada punto (o con cada aviso de rebote, sin punto): ver abajo
  const ruta = useRef(muestras);
  const cambiaYa = useRef(cambia);
  useEffect(() => { cambiaYa.current = cambia; });

  /* UNA PAUSA LARGA APAGA EL GPS. A los 5 min de pausa se suelta el GPS; una pausa automática que dura tanto pasa a ser manual (ya no se reanuda sola:
     sin GPS no habría cómo saber que volvió a moverse). `dormidoEn` guarda de QUÉ pausa se apagó: al reanudar, el GPS vuelve solo. */
  const pausadoEn = cronometro?.pausadoEn ?? null;
  // La carrera nativa lleva todo esto en Swift (el GPS, el sensor, la pausa larga y la traza): aquí no se enciende nada.
  const nativa = !!cronometro?.nativa;
  const [dormidoEn, setDormidoEn] = useState(null);
  useEffect(() => {
    if (pausadoEn == null || nativa) return undefined;
    const t = setTimeout(() => {
      const c = vivo.current;
      if (c?.pausadoEn !== pausadoEn) return;
      if (c.automatica) { const { automatica: _a, ...manual } = c; vivo.current = manual; cambiaYa.current(manual); }
      setDormidoEn(pausadoEn);
    }, Math.max(0, pausadoEn + PAUSA_LARGA_MS - Date.now()));
    return () => clearTimeout(t);
  }, [pausadoEn, nativa]);
  const conGps = !!cronometro?.gps && !nativa && !(pausadoEn != null && dormidoEn === pausadoEn);
  /* EL SENSOR DE MOVIMIENTO (2 nov 2026, `lib/movimientoNativo.js`): mientras el GPS de la carrera está encendido, también el sensor (solo en el iPhone). Desde
     el 3 nov manda el REBOTE (a pie): con cada punto y con cada aviso de rebote (uno por segundo) se decide por familia (`decideMarcha`): a pie, sin rebote
     1.5 s pausa y sin rebote el punto no suma; sobre ruedas, el GPS. Sin acelerómetro (la web), las reglas del GPS. La primera vez, iOS pregunta el permiso de
     movimiento aquí: en la primera carrera. */
  const sensor = useRef(null);
  // Se recargó la página a media carrera grabando su traza: se sigue grabando la misma.
  const inicioConGps = cronometro?.gps && !nativa ? cronometro.inicio : null;
  useEffect(() => {
    if (inicioConGps != null && !grabaTraza(inicioConGps)) empiezaTraza({ deporte: vivo.current?.deporte, desplazamiento: vivo.current?.desplazamiento ?? null, actividad: vivo.current?.actividad?.id ?? null, inicioMs: inicioConGps, app: enLaApp() ? 'iphone' : 'web' });
  }, [inicioConGps]);
  useEffect(() => {
    if (!conGps) return undefined;
    const parar = sigueMovimiento((s, aviso) => {
      sensor.current = s;
      // La traza guarda cada aviso tal como llegó: la prueba lo vuelve a pasar por las mismas funciones.
      if (vivo.current && grabaTraza(vivo.current.inicio)) anotaSensorEnTraza(aviso, Date.now());
      // Cada aviso de rebote también decide la pausa (sin esperar al siguiente punto del GPS).
      if (aviso?.tipo === 'rebote') procesa.current?.(null);
    });
    return () => { parar(); sensor.current = null; };
  }, [conGps]);
  useEffect(() => {
    if (!conGps) return undefined;
    const fuente = fuenteDeUbicacion();
    if (!fuente.disponible()) return undefined;
    // La pantalla encendida: sin ella el navegador deja de dar puntos. Si el navegador no sabe, sigue igual.
    let candado = null;
    let vigente = true;
    pideQueNoSeApague().then((c) => { if (vigente) candado = c; else c?.suelta(); });
    // Lo mismo que reproduce la prueba de una traza (`pasoDeCarrera`): la pausa automática y, si no está en pausa, el punto a la ruta. `p` null: un aviso de rebote.
    procesa.current = (p) => {
      const c = vivo.current;
      if (!c) return;
      const ahora = Date.now();
      const e = pasoDeCarrera({ cronometro: c, muestras: ruta.current, ...enCurso.current }, p, ahora, { sensor: sensor.current, pausaAutomatica: conPausaAutomatica.current });
      enCurso.current = { lecturas: e.lecturas, metros: e.metros, arranque: e.arranque, reanudadoEn: e.reanudadoEn, pausadoEn: e.pausadoEn, pausasAlUltimo: e.pausasAlUltimo };
      if (grabaTraza(c.inicio)) {
        if (p) anotaEnTraza(p, e.v, ahora);
        if (e.marcha) anotaSensorEnTraza({ tipo: 'marcha', datos: e.marcha }, ahora);
      }
      setParado(!!e.parado);
      if (e.cronometro !== c) { vivo.current = e.cronometro; cambiaYa.current(e.cronometro); }
      if (e.muestras !== ruta.current) {
        ruta.current = e.muestras;
        setMuestras(e.muestras);
        if (userId) escribeRuta(userId, e.muestras);
      }
      if (e.accion) vibra('listo');
    };
    // `enCurso`: la ruta de la carrera (aunque esté en pausa): el GPS sigue con la app en el fondo (10 dic 2026, `lib/nativo.js`).
    const parar = fuente.sigue((p) => procesa.current?.(p), () => {}, { enCurso: true });
    return () => { vigente = false; procesa.current = null; parar(); candado?.suelta(); };
  }, [conGps, userId]);
  const cambiaRuta = useCallback((r) => { ruta.current = r; setMuestras(r); if (userId) escribeRuta(userId, r); }, [userId]);

  /* LA RUTA EN SILENCIO (sección 8b, 28 oct 2026): un entreno SIN mapa (`silencio`: pádel, gimnasio, fútbol) también guarda por dónde se movió:
     siempre, sin preguntar (3 dic 2026). Precisión baja hasta que se mueve de verdad (`useRutaEnSilencio`). En pausa no se mide.
     Al guardar, la línea va a los stickers de ruta, pero nunca a la distancia ni al ritmo (`rutaSilenciosa` en `guardaEntrenoLibre`). */
  const [silenciosas, setSilenciosas] = useState(() => (userId ? leeRuta(userId, llaveDeSilencio) : []));
  const conSilencio = !!cronometro?.silencio && pausadoEn == null;
  useRutaEnSilencio(conSilencio, (p) => {
    const c = vivo.current;
    if (!c || c.pausadoEn != null) return;
    setSilenciosas((m) => {
      const nuevas = agregaPunto(m, p, segundosDe(c));
      if (nuevas !== m && userId) escribeRuta(userId, nuevas, llaveDeSilencio);
      return nuevas;
    });
  });
  const cambiaSilencio = useCallback((r) => { setSilenciosas(r); if (userId) escribeRuta(userId, r, llaveDeSilencio); }, [userId]);

  return {
    cronometro,
    segundos: segundosDe(cronometro, ahora),
    muestras,
    parado,
    // `actividad`: la que eligió (`lib/actividades.js`): su nombre e ícono se ven mientras corre y se guardan como título del entreno.
    // `silencio`: una actividad sin mapa: se sigue en silencio para los stickers de ruta (si dijo que sí a su recorrido).
    inicia: (deporte, { gps = false, silencio = false, actividad = null } = {}) => {
      cambiaRuta([]);
      cambiaSilencio([]);
      const nuevo = {
        ...cronometroNuevo(deporte), ...(gps ? { gps: true } : {}), ...(!gps && silencio ? { silencio: true } : {}),
        ...(actividad ? { actividad: { id: actividad.id, nombre: actividad.nombre, icono: actividad.icono, color: actividad.color, gps: !!actividad.gps } } : {}),
        // La familia para la pausa automática (3 nov 2026): la de la actividad ('pie' | 'ruedas'); sin actividad, la de su deporte.
        ...(gps ? { desplazamiento: (actividad ? desplazamientoDe(actividad) : null) ?? familiaDelDeporte(deporte) } : {}),
      };
      enCurso.current = { lecturas: [], metros: 0, arranque: nuevo.inicio, reanudadoEn: null, pausadoEn: null, pausasAlUltimo: 0 };
      // Toda carrera con mapa graba su traza (8 dic 2026, `lib/trazaGps.js`): al guardarla sube sola (`lib/trazaGpsApi.js`).
      if (gps) empiezaTraza({ deporte, desplazamiento: nuevo.desplazamiento ?? null, actividad: actividad?.id ?? null, inicioMs: nuevo.inicio, app: enLaApp() ? 'iphone' : 'web' });
      cambia(nuevo);
    },
    // La carrera nativa se pausa, sigue y se tira en el iPhone (su aviso `estado` trae el cronómetro nuevo); se termina desde su pantalla.
    pausa: () => (nativa ? pausaCarreraNativa() : cambia(pausar(cronometro))),
    reanuda: () => {
      if (nativa) { reanudaCarreraNativa(); return; }
      enCurso.current = { ...enCurso.current, arranque: Date.now(), reanudadoEn: Date.now() };
      cambia(reanudar(cronometro));
    },
    termina: () => {
      if (!cronometro || nativa) return null;
      const enSilencio = !cronometro.gps && silenciosas.length >= 2;
      return {
        deporte: cronometro.deporte, actividad: cronometro.actividad ?? null, inicioMs: cronometro.inicio, duracionS: segundosDe(cronometro),
        muestras: cronometro.gps ? muestras : (enSilencio ? silenciosas : null), rutaSilenciosa: enSilencio,
      };
    },
    descarta: () => {
      if (nativa) { descartaCarreraNativa(); return; }
      cierraTraza(); cambiaRuta([]); cambiaSilencio([]); cambia(null);
    },
  };
}

/** Las sesiones del plan que terminó quien entró (fase 6): se leen de lo guardado en la cuenta, no de la base. Fuera de la app del atleta, ninguna. */
export function useSesionesDelPlan() {
  const estado = useEstadoOpcional();
  const programas = usePlanOpcional()?.conGuardados;
  return useMemo(() => (estado ? sesionesDelPlan(estado, programas ?? []) : []), [estado, programas]);
}

/**
 * Los últimos entrenos de quien entró, con `recarga()` para después de guardar uno. `filas`: solo los de `actividades` (lo que usan la semana, el récord y
 * la última actividad). `entrenos`: TODO junto para «Tus entrenos», también los workouts del plan (ver `lib/entrenosDelPlan.js`), lo más nuevo primero.
 */
export function useEntrenosRecientes(userId, n = 6) {
  const [deLaBase, setDeLaBase] = useState(null); // null = cargando
  const [vuelta, setVuelta] = useState(0);
  /* SIN CONEXIÓN (1 nov 2026, ver `docs/sin-conexion.md`). En la app y para quien entró (no en «Ver como»): sin señal se enseña la última lista que se vio, y encima
     los entrenos que todavía están en la cola del teléfono (`conPendientes`), para que lo que hizo sin señal salga en «Tus entrenos» como cualquier otro. */
  const { cosas, usuario: deLaCola } = useCola();
  const propio = !!userId && userId === deLaCola;
  useEffect(() => {
    if (!userId) return undefined;
    let vivo = true;
    const clave = `tl:entrenos:${userId}`;
    const deLaCopia = async () => {
      const copia = propio ? await leeDelTelefono(clave) : null;
      if (vivo) setDeLaBase((f) => f ?? (Array.isArray(copia?.valor) ? copia.valor.slice(0, n) : []));
    };
    // Sin señal ni se pregunta (Supabase tardaría hasta 30 s en rendirse): la última lista que se vio, de una vez. Al volver la señal se pide (abajo).
    if (propio && !haySenalAhora()) {
      deLaCopia();
      return () => { vivo = false; };
    }
    entrenosRecientes(userId, n)
      .then((f) => {
        if (!vivo) return;
        setDeLaBase(f);
        if (propio) guardaEnElTelefono(clave, { valor: f, en: Date.now() });
      })
      .catch(deLaCopia);
    return () => { vivo = false; };
  }, [userId, n, vuelta, propio]);
  const recarga = useCallback(() => setVuelta((v) => v + 1), []);
  useEffect(() => (propio ? alVolverLaSenal(recarga) : undefined), [propio, recarga]);
  // Se borró un entreno desde su página (un workout del plan, 24 nov 2026): la lista se vuelve a pedir.
  useEffect(() => { window.addEventListener(AVISO_ENTRENO_BORRADO, recarga); return () => window.removeEventListener(AVISO_ENTRENO_BORRADO, recarga); }, [recarga]);
  // Uno que estaba en la cola ya subió: se vuelve a pedir la lista (sale el del servidor en su lugar, con el mismo id).
  const enLaCola = propio ? cosas.filter((c) => c.tipo === TIPO_ENTRENO_LIBRE).map((c) => c.id).join(',') : '';
  const antes = useRef(enLaCola);
  useEffect(() => {
    const habia = antes.current.split(',').filter(Boolean);
    antes.current = enLaCola;
    const hay = new Set(enLaCola.split(',').filter(Boolean));
    if (habia.some((id) => !hay.has(id))) recarga();
  }, [enLaCola, recarga]);
  const filas = useMemo(() => (deLaBase && propio ? conPendientes(deLaBase, cosas, userId, n) : deLaBase), [deLaBase, propio, cosas, userId, n]);
  const delPlan = useSesionesDelPlan();
  // Con la lista llena (`n` leídos), las sesiones más viejas que la última leída podrían ir después de entrenos que no se leyeron: esas no van.
  const entrenos = useMemo(() => (filas ? mezclaEntrenos(filas, delPlan, { hasta: filas.length >= n ? Date.parse(filas[filas.length - 1].inicio) : null }) : null), [filas, delPlan, n]);
  return { filas, entrenos, recarga };
}

const POR_PAGINA = 50;

/** EL HISTORIAL COMPLETO («Ver todos»): por páginas de 50 entrenos de `actividades`, con los workouts del plan metidos en su lugar. `sigue()` lee la siguiente. */
export function useHistorialCompleto(userId) {
  const [paginas, setPaginas] = useState({ filas: [], hayMas: true, leyendo: false, error: false });
  const actual = useRef(paginas);
  useEffect(() => { actual.current = paginas; });
  const pidiendo = useRef(false);
  const sigue = useCallback(() => {
    const p = actual.current;
    if (!userId || pidiendo.current || !p.hayMas) return;
    pidiendo.current = true;
    setPaginas((q) => ({ ...q, leyendo: true, error: false }));
    paginaDeEntrenos(userId, p.filas.length, POR_PAGINA)
      .then((nuevas) => {
        // Se anota ya (no hasta el siguiente dibujo): si el final de la lista pide otra página antes, ya sabe desde dónde.
        const siguiente = { filas: [...p.filas, ...nuevas], hayMas: nuevas.length === POR_PAGINA, leyendo: false, error: false };
        actual.current = siguiente;
        setPaginas(siguiente);
      })
      .catch(() => setPaginas((q) => ({ ...q, leyendo: false, error: true })))
      .finally(() => { pidiendo.current = false; });
  }, [userId]);
  useEffect(() => { sigue(); }, [sigue]);
  // Un entreno borrado sale de las páginas ya leídas (lo del plan se va solo: viene del estado de la cuenta).
  useEffect(() => {
    const alBorrar = (e) => {
      const id = e.detail?.actividadId;
      if (!id) return;
      setPaginas((q) => { const n = { ...q, filas: q.filas.filter((f) => f.id !== id) }; actual.current = n; return n; });
    };
    window.addEventListener(AVISO_ENTRENO_BORRADO, alBorrar);
    return () => window.removeEventListener(AVISO_ENTRENO_BORRADO, alBorrar);
  }, []);
  const delPlan = useSesionesDelPlan();
  const { filas, hayMas } = paginas;
  const entrenos = useMemo(() => mezclaEntrenos(filas, delPlan, { hasta: hayMas && filas.length ? Date.parse(filas[filas.length - 1].inicio) : (hayMas ? Infinity : null) }), [filas, delPlan, hayMas]);
  /* Cuántos son y desde cuándo («11 entrenos · desde septiembre»). Con todo leído, se cuentan de la lista. Mientras falten páginas: los de la base, más los
     workouts del plan que no van unidos a un entreno del reloj de los ya leídos (uno muy viejo que el reloj también trajo podría contarse dos veces). */
  const [cuenta, setCuenta] = useState(null);
  useEffect(() => {
    if (!userId) return undefined;
    let vivo = true;
    cuentaDeEntrenos(userId).then((c) => { if (vivo) setCuenta(c); }).catch(() => {});
    return () => { vivo = false; };
  }, [userId]);
  const resumen = useMemo(() => {
    const viejoDelPlan = delPlan.reduce((m, x) => Math.min(m, x.s.inicio), Infinity);
    if (!hayMas) return { total: entrenos.length, primero: entrenos.length ? entrenos[entrenos.length - 1].ms : null };
    if (!cuenta) return null;
    const unidos = mezclaEntrenos(filas, delPlan).filter((e) => e.actividad && e.plan).length;
    return { total: cuenta.total + delPlan.length - unidos, primero: Math.min(cuenta.primero ?? Infinity, viejoDelPlan) };
  }, [hayMas, entrenos, cuenta, filas, delPlan]);
  return { entrenos, hayMas, leyendo: paginas.leyendo, error: paginas.error, sigue, resumen };
}
