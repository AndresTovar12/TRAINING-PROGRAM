import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Compass, Layers, Loader2, Navigation } from 'lucide-react';
import { DENTRO } from '@/lib/capas';
import {
  metrosEntre, ANGULO_3D, AVISO_TIPO_DE_MAPA, AZUL_DE_ACCION, ESPERA_MAXIMA_MS, TIPOS_DE_MAPA, ZOOM_INICIAL, ZOOM_SIGUE,
  adelgazaRuta, capasDeRuta, guardaTipoDeMapa, leeTipoDeMapa, claveDeRuta, rumboDeRuta, ponClase, quitaClase, conTiempoLimite, creaFila, encuadre, inicioDelMapa, leeUbicacionGuardada, planDeEnvio, puntosDeMuestras,
} from '@/lib/mapaNativo';

/* EL MAPA DE APPLE DENTRO DE LA APP DE IPHONE (25 oct 2026). Andrés: el mapa dibujado por la página «se siente feo, como web». Este es el mapa de verdad del
   teléfono (MapKit), con el plugin `@capgo/capacitor-native-map`. No lo usa nadie directo: lo escoge `MapaDeCarrera`, que si algo falla (el plugin no existe, no
   crea el mapa o no avisa que está listo en ~4 s) vuelve solo al mapa de siempre (MapLibre). Mismas props que `MapaDeCarrera`, más `pantallaCompleta`.

   DOS MANERAS DE PONERLO:
   · `pantallaCompleta` (antes de salir y mapa grande en vivo): el mapa va DETRÁS de la página (`toBack`) y la página queda transparente encima. Para que se vea hay
     que hacer transparente el fondo de la pantalla y esconder la app de abajo: eso lo hace la clase `mapa-nativo-pantalla` de `index.css`, que se pone aquí cuando el
     mapa ya está listo y se quita al irse. Lo que debe recibir toques (paneles, botones) ya los recibe solo si tiene fondo o es botón; el panel de abajo lleva
     `data-mapa-panel` para que el corredor no quede tapado por él.
   · Mapa en un rectángulo (resumen, mini, tarjeta de un paso): el mapa se monta EN la página, justo en el rectángulo (`element`), y la sigue al moverse. Encima de ese
     rectángulo no debe haber nada de la página: el mapa nativo se pinta sobre ella.

   LA CÁMARA (27 oct 2026, auditoría del mapa): la mueve el iPhone con UNA sola cámara (`followCamera`, parche del plugin en Swift): con cada punto del GPS
   el centro se desliza en línea recta hasta el punto nuevo en el tiempo que hubo entre los dos, y la brújula solo cambia el giro de esa misma cámara. Antes
   eran dos animaciones peleando (la de la página con cada punto y la de la brújula, que copiaba la cámara con el centro VIEJO): el mapa giraba pero no
   avanzaba, el punto se salía y luego saltaba. NO se usa el seguimiento automático de MapKit: ya se probó y ponía su propia distancia y peleaba con todo.
   Si el usuario mueve el mapa con el dedo se deja de seguir (la flecha se vacía) y al tocarla vuelve. Botones 2D/3D y flecha: HTML flotando a la derecha.

   Un solo mapa nativo a la vez (`dueno`): crear y destruir van en fila (`fila`), porque React en desarrollo monta, desmonta y vuelve a montar enseguida. */

const ESQUEMA = 'dark'; // el mapa de siempre ya era oscuro; cámbialo a 'default' para que siga el claro/oscuro del teléfono
const fila = creaFila();
let dueno = null;
let contador = 0;




/** Cuánto tapa el panel de abajo (en puntos, desde su borde de arriba hasta el fondo de la pantalla). */
/* El plugin llama a `registerPlugin('NativeMap')` por dentro; su clase `NativeMap` no trae «seguir al usuario», así que se llama con el puente de bajo nivel
   (el mismo plugin ya registrado, sin registrarlo dos veces). */
const puenteDelMapa = () => Capacitor.Plugins?.NativeMap ?? registerPlugin('NativeMap');

// Los botones redondos del mapa, como la maqueta de la pantalla de carrera (2 nov 2026): casi negros; lo que está prendido, en el azul claro de la línea.
const botonDelMapa = { width: 44, height: 44, borderRadius: 22, border: 'none', background: 'rgba(10,10,14,0.88)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 800, touchAction: 'manipulation', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', boxShadow: '0 4px 14px rgba(0,0,0,0.35)' };
const PRENDIDO = '#7FA0FF';
/** El espacio entre los botones del mapa y lo que tienen debajo (la tarjeta, la hoja o la fila de «Iniciar»). */
const ESPACIO = 12;

/** Los márgenes del mapa a pantalla completa: abajo TODO el panel (el logo y «Legal» de Apple quedan arriba de él) y arriba lo justo para que el punto del corredor
    caiga cerca del centro de la pantalla y no a un tercio (con solo el margen de abajo, el punto salía muy arriba). */
const margenesDelMapa = () => {
  const abajo = reservaDelPanel();
  return { top: Math.max(0, Math.round(abajo - window.innerHeight * 0.1)), left: 0, right: 0, bottom: abajo };
};

const reservaDelPanel = () => {
  const panel = document.querySelector('[data-mapa-panel]');
  return panel ? Math.max(0, Math.round(window.innerHeight - panel.getBoundingClientRect().top)) : 0;
};

/* `oculto` (pantalla completa): el mapa sigue vivo detrás de algo opaco (los números de la carrera) y sin sus botones; así cambiar a la vista de mapa o pausar
   es instantáneo y la cámara nunca deja de seguir al corredor. `clavePanel`: cambia cuando cambia lo de abajo (otra vista, la pausa): los botones se vuelven a
   acomodar arriba del panel nuevo. */
export default function MapaNativo({ muestras, sigue = true, interactivo = false, alto = 220, redondo = true, pantallaCompleta = false, oculto = false, clavePanel = '', alFallar }) {
  const caja = useRef(null);
  const puntos = useMemo(() => puntosDeMuestras(muestras), [muestras]);
  const [activo, setActivo] = useState(false);
  const [siguiendo, setSiguiendo] = useState(true); // la cámara va siguiendo al corredor (si arrastró el mapa con el dedo, no)
  const [en3d, setEn3d] = useState(false); // por defecto el mapa sale PLANO (2D); el 3D es una opción
  const [foto, setFoto] = useState(null);
  const [norteArriba, setNorteArriba] = useState(false); // false: el mapa gira hacia donde apunta el iPhone (como Apple Maps, Strava y Aura)
  const [rumboVisible, setRumboVisible] = useState(0); // para girar el ícono de la brújula
  const [tipoDeMapa, setTipoDeMapa] = useState(leeTipoDeMapa);
  const [abierto, setAbierto] = useState(false); // el selector de tipo de mapa
  const [cargandoTipo, setCargandoTipo] = useState(false); // velo mientras Apple baja las imágenes del tipo de mapa nuevo
  const [alturaPanel, setAlturaPanel] = useState(0); // los botones redondos van justo arriba del panel de abajo
  const acciones = useRef({});
  const dato = useRef({ puntos, sigue });
  const empuja = useRef(null);
  const fallar = useRef(alFallar);
  useEffect(() => { fallar.current = alFallar; });

  const camara = useRef(null);
  const margenes = useRef(null); // vuelve a poner los márgenes del mapa cuando cambia el panel de abajo
  // Lo que cambia (puntos nuevos, seguir o encuadrar) se manda al mapa sin recrearlo: la línea con tope de una vez por segundo; la cámara, con CADA punto.
  useEffect(() => { dato.current = { puntos, sigue }; empuja.current?.(); camara.current?.(); }, [puntos, sigue]);

  useEffect(() => {
    const ficha = {};
    if (dueno) { fallar.current?.('ocupado'); return undefined; }
    dueno = ficha;
    const id = `tl-mapa-${++contador}`;
    const limite = Date.now() + ESPERA_MAXIMA_MS;
    const restante = () => Math.max(250, limite - Date.now());
    // El resumen (ni pantalla completa, ni sigue, ni se mueve) se enseña como foto fija del mapa de Apple.
    const comoFoto = !pantallaCompleta && !dato.current.sigue && !interactivo;
    const e = {
      vivo: true, mapa: null, LatLngBounds: null, elemento: null, listo: false, ids: [], ultimoEnvioMs: 0, claveEnviada: null, reloj: null, ocupado: false, otraVez: false, necesitaZoom: false,
      // `siguiendo`: la cámara va con el corredor (hasta que mueva el mapa con el dedo). `en3d`: inclinado 45°. `rumbo`: hacia dónde va (el mapa gira con él).
      siguiendo: true, en3d: false, conocido: false, rumbo: 0, brujula: null, norteArriba: false, ultimoPuntoMs: 0, sinSeguidor: false, hayBrujula: false, giraConBrujula: false,
      tipo: tipoDeMapa,
    };

    const dibujaRuta = async (ruta) => {
      const { mapa } = e;
      if (ruta.length < 2) {
        if (e.ids.length) { const viejos = e.ids; e.ids = []; await mapa.removePolylines(viejos); }
        return;
      }
      // Primero la línea nueva y luego se quita la vieja: así no parpadea. Las tres capas «con brillo» (y el punto de la salida) van en UNA llamada y se
      // quitan juntas, así nunca se ve una capa sin las otras.
      const nuevos = await mapa.addPolylines(capasDeRuta(adelgazaRuta(ruta).map(({ lat, lng }) => ({ lat, lng }))));
      const viejos = e.ids;
      e.ids = nuevos;
      if (viejos.length) await mapa.removePolylines(viejos);
    };

    /* LA CÁMARA QUE SIGUE AL CORREDOR (27 oct 2026). La mueve el iPhone (`followCamera`, ver el parche en `Permissions.swift`): aquí solo se le dice A DÓNDE
       y en cuánto tiempo. Hacia dónde mira el mapa: norte arriba si se pidió; si no, la brújula del iPhone (si la hay) o la dirección de la ruta. El punto azul
       y el cono de dirección los dibuja el iPhone en la MISMA pieza que mueve la cámara (`VistaDelCorredor`, parche del plugin): en el mapa de pantalla
       completa que sigue (`marcador`), con nuestro GPS, pegados y al mismo ritmo. Antes el punto era el de Apple (con SU GPS) y el cono un dibujo de la página
       colocado 4 veces por segundo: el cono flotaba lejos del punto y giraba mal en las curvas. Con el mapa suelto (arrastrado o en el resumen) y en los mapas
       chicos queda el punto de Apple. Si el parche no existiera (una app vieja), se usa la cámara de siempre del plugin y el punto de Apple. */
    const marcador = pantallaCompleta && dato.current.sigue;
    /** Hacia dónde va según el GPS, solo si va a más de 2 m/s (más lento, el rumbo del GPS baila: el cono usa la brújula). */
    const rumboDelGps = () => {
      const u = dato.current.puntos.at(-1);
      return u && typeof u.rumbo === 'number' && typeof u.vel === 'number' && u.vel > 2 ? u.rumbo : undefined;
    };
    const rumboDeAhora = () => {
      if (e.norteArriba) return 0;
      if (e.brujula != null) return e.brujula;
      const r = rumboDeRuta(dato.current.puntos);
      if (r != null) e.rumbo = r;
      return e.rumbo;
    };
    const ponCamara = async ({ donde = null, salto = false, duracion = 0.8, sinPunto = false } = {}) => {
      const pitch = e.en3d ? ANGULO_3D : 0;
      /* EL GIRO TIENE UNA SOLA MANO (30 oct 2026): si la brújula gira este mapa (`setHeadingFollow`), la página NO manda rumbo: el suyo llegaba atrasado por el
         puente y, en el carro, el mapa regresaba 2-3° y volvía a avanzar. El iPhone gira con la brújula (o con el rumbo del GPS yendo a más de 2 m/s, ver el
         parche). La página solo manda rumbo con «norte arriba», sin brújula (mapas chicos) y en el respaldo sin parche (`e.sinSeguidor`). */
      const heading = e.giraConBrujula && !e.sinSeguidor ? undefined : rumboDeAhora();
      if (!e.sinSeguidor) {
        try {
          const curso = donde ? rumboDelGps() : undefined;
          await puenteDelMapa().followCamera({
            id, ...(donde ? { lat: donde.lat, lng: donde.lng } : {}), ...(curso != null ? { course: curso } : {}),
            ...(typeof donde?.precision === 'number' ? { accuracy: donde.precision } : {}),
            zoom: ZOOM_SIGUE, pitch, ...(heading != null ? { heading } : {}), duration: duracion, jump: salto, marcador: marcador && !sinPunto,
          });
          return;
        } catch (err) {
          if (!/not implemented|no implementado|unimplemented/i.test(String(err?.message ?? err))) throw err;
          e.sinSeguidor = true;
          e.mapa.enableCurrentLocation(true).catch(() => {}); // sin la pieza propia, al menos el punto de Apple
        }
      }
      await e.mapa.setCamera({ ...(donde ? { coordinate: donde } : {}), zoom: ZOOM_SIGUE, angle: pitch, bearing: heading, animate: !salto });
    };
    const sueltaCamara = () => { if (!e.sinSeguidor) puenteDelMapa().stopFollowCamera({ id }).catch(() => {}); };

    /** Con el mapa suelto (lo movió el dedo) o en el resumen: la cámara se queda, pero el punto y el cono propios siguen al corredor. El punto de Apple
        NUNCA se usa en el mapa grande: encendía su GPS en frío y dibujaba un círculo azul enorme (revisión de Fable 5, 27 oct 2026). */
    const mueveSoloAlCorredor = (ruta) => {
      const u = ruta.at(-1);
      if (!u || e.sinSeguidor) return;
      const ahora = Date.now();
      const duracion = Math.min(2, Math.max(0.3, (ahora - (e.ultimoPuntoMs || ahora - 1000)) / 1000));
      e.ultimoPuntoMs = ahora;
      const curso = rumboDelGps();
      puenteDelMapa().updateRunner({
        id, lat: u.lat, lng: u.lng, duration: duracion, marcador: true,
        ...(curso != null ? { course: curso } : {}), ...(typeof u.precision === 'number' ? { accuracy: u.precision } : {}),
      }).catch((err) => console.warn('Mapa nativo (corredor):', err));
    };

    /** Un punto nuevo del GPS: la cámara va hacia él en el tiempo que pasó desde el anterior (así se desliza sin saltos). */
    const siguePunto = (primera = false) => {
      if (!e.vivo || !e.listo) return;
      const { puntos: ruta, sigue: sigueAhora } = dato.current;
      if (!sigueAhora || !e.siguiendo) { if (marcador) mueveSoloAlCorredor(ruta); return; } // en el resumen, o movió el mapa con el dedo
      /* SIN PUNTO REAL TODAVÍA (8 dic 2026): el mapa ya abrió en la última ubicación guardada; ahí se queda la cámara, SIN puntito (no es dónde estás). El primer
         punto real del GPS llega de golpe: el puntito aparece directo en su lugar, sin deslizarse desde la ubicación guardada. */
      const real = ruta.at(-1) ?? null;
      if (!real) {
        if (primera && e.conocido) ponCamara({ salto: true, duracion: 0, sinPunto: true }).catch((err) => console.warn('Mapa nativo (cámara):', err));
        return;
      }
      const donde = real;
      const primerReal = !e.yaHayPunto;
      e.yaHayPunto = true;
      // Sin ubicación al abrir, el mapa estaba en todo México: la primera llega de golpe (sin animar desde tan lejos).
      const salto = primera || e.necesitaZoom || primerReal;
      // Menos de un metro es el temblor del GPS: no se mueve (salvo que haya cambiado la precisión: el círculo del punto se encoge al mejorar la señal).
      const mismaPrecision = Math.abs((donde.precision ?? 0) - (e.ultimaPrecision ?? 0)) < 3;
      if (!salto && e.ultimoCentro && metrosEntre(e.ultimoCentro, donde) < 1 && mismaPrecision) return;
      e.ultimaPrecision = donde.precision;
      const ahora = Date.now();
      const duracion = salto ? 0 : Math.min(2, Math.max(0.3, (ahora - (e.ultimoPuntoMs || ahora - 1000)) / 1000));
      e.ultimoPuntoMs = ahora;
      e.ultimoCentro = donde;
      e.necesitaZoom = false;
      ponCamara({ donde, salto, duracion }).catch((err) => console.warn('Mapa nativo (cámara):', err));
    };
    camara.current = () => siguePunto(false);

    /** El resumen (no sigue): la ruta entera encuadrada, plana. */
    const encuadraRuta = async (ruta) => {
      const { mapa } = e;
      sueltaCamara();
      const ultimo = ruta.at(-1);
      if (!ultimo) return;
      const enc = encuadre(ruta);
      if (enc.tipo === 'punto') { await mapa.setCamera({ coordinate: enc.centro, zoom: ZOOM_INICIAL, angle: 0, animate: false }); return; }
      await mapa.setCamera({ angle: 0, animate: false }); // el resumen se ve plano
      if (pantallaCompleta) await mapa.setPadding({ top: 0, left: 0, right: 0, bottom: reservaDelPanel() }); // el resumen encuadra toda la ruta: sin margen de arriba
      await mapa.fitBounds(new e.LatLngBounds({ southwest: enc.southwest, northeast: enc.northeast, center: enc.centro }), 40);
    };

    const aplica = async (primera = false) => {
      if (!e.vivo || !e.listo) return;
      if (e.ocupado) { e.otraVez = true; return; }
      e.ocupado = true;
      try {
        const { puntos: ruta, sigue: sigueAhora } = dato.current;
        e.claveEnviada = claveDeRuta(ruta, sigueAhora);
        e.ultimoEnvioMs = Date.now();
        await dibujaRuta(ruta);
        if (!e.vivo) return;
        if (!sigueAhora) await encuadraRuta(ruta);
        else if (primera) siguePunto(true);
      } catch (err) {
        console.warn('Mapa nativo (ruta):', err);
      } finally {
        e.ocupado = false;
        if (e.otraVez) { e.otraVez = false; empuja.current?.(); }
      }
    };

    empuja.current = () => {
      if (!e.vivo || !e.listo) return;
      const plan = planDeEnvio({ ahora: Date.now(), ultimoEnvioMs: e.ultimoEnvioMs, claveActual: claveDeRuta(dato.current.puntos, dato.current.sigue), claveEnviada: e.claveEnviada });
      if (plan.accion === 'ahora') { clearTimeout(e.reloj); e.reloj = null; aplica(); }
      else if (plan.accion === 'esperar' && !e.reloj) e.reloj = setTimeout(() => { e.reloj = null; empuja.current?.(); }, plan.esperaMs);
    };

    const arranca = async () => {
      if (!e.vivo) return; // montaje de prueba que React ya deshizo: ni se crea
      const modulo = await conTiempoLimite(import('@capgo/capacitor-native-map'), restante(), 'el plugin del mapa no cargó');
      if (!e.vivo) return;
      const { NativeMap, LatLngBounds } = modulo;
      if (!pantallaCompleta) {
        // El elemento propio del plugin: en iPhone el mapa se monta en el «scroll» interno que este elemento crea. Se pone VACÍO (el plugin lo llena).
        e.elemento = document.createElement('capacitor-native-map');
        Object.assign(e.elemento.style, { display: 'block', position: 'absolute', top: '0', left: '0', width: '100%', height: '100%' });
        caja.current.appendChild(e.elemento);
        const r = e.elemento.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) { const err = new Error('el rectángulo del mapa no tiene tamaño'); err.razon = 'sin-tamano'; throw err; }
      }
      const inicio = inicioDelMapa(dato.current.puntos, leeUbicacionGuardada(), dato.current.sigue ? ZOOM_SIGUE : ZOOM_INICIAL);
      e.necesitaZoom = !inicio.conocido;
      e.conocido = inicio.conocido;
      e.centroInicial = inicio.centro;
      let avisaListo;
      const listo = new Promise((res) => { avisaListo = res; });
      const creada = NativeMap.create({
        id,
        toBack: pantallaCompleta,
        ...(e.elemento ? { element: e.elemento } : {}),
        config: {
          center: inicio.centro,
          zoom: inicio.zoom,
          ...(pantallaCompleta ? { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight } : {}),
          // Como Aura: edificios en 3D y brújula, pero sin letreros de negocios. Sin gestos cuando no es interactivo para no robar el scroll.
          mapType: 'standard', colorScheme: ESQUEMA, showsPointsOfInterest: false, showsCompass: !(pantallaCompleta && dato.current.sigue), showsBuildings: true, showsScale: false, showsTraffic: false,
          gestures: { scroll: interactivo, zoom: interactivo, rotate: false, pitch: false },
          // El mapa grande que sigue NACE mirando hacia donde apunta el iPhone (8 dic 2026; la brújula ya está encendida desde que se abrió la app, parche del
          // plugin): antes nacía al norte y la brújula lo giraba ~2 s al abrir. Un iPhone con el plugin viejo lo ignora.
          giroDeBrujula: pantallaCompleta && dato.current.sigue && !e.norteArriba,
        },
      }, () => avisaListo());
      let mapa;
      try {
        mapa = await conTiempoLimite(creada, restante(), 'el mapa nativo no se creó a tiempo');
        await conTiempoLimite(listo, restante(), 'el mapa nativo no avisó que estaba listo');
      } catch (err) {
        creada.then((m) => m.destroy()).catch(() => {}); // si llega tarde, se tira
        // Si el plugin se quedó a medias, su clase de «página transparente» se quedaría puesta: aquí se quita para que la app se vea normal en el respaldo.
        if (pantallaCompleta) { document.documentElement.classList.remove('native-map-to-back'); document.body.classList.remove('native-map-to-back'); }
        throw err;
      }
      if (!e.vivo) { mapa.destroy().catch(() => {}); return; }
      e.mapa = mapa;
      e.LatLngBounds = LatLngBounds;
      // El punto de Apple, salvo en el mapa grande que sigue: ahí el iPhone dibuja el propio junto con el cono (`marcador`).
      if (!marcador) { try { await mapa.enableCurrentLocation(true); } catch (err) { console.warn('Mapa nativo (punto azul):', err); } }
      if (!e.vivo) return;
      // El tipo de mapa que eligió la última vez (estándar, satelital o híbrido).
      if (tipoDeMapa !== 'Normal') { try { await mapa.setMapType(modulo.MapType[tipoDeMapa]); if (tipoDeMapa === 'Hybrid') await puenteDelMapa().setPointsOfInterestEnabled({ id, enabled: true }); } catch (err) { console.warn('Mapa nativo (tipo de mapa):', err); } }
      // LA BRÚJULA: el mapa gira hacia donde apunta el iPhone. El giro lo hace el iPhone mismo, de forma continua y suavizada (`setHeadingFollow`, parche del plugin);
      // la página solo se entera del rumbo para dibujar el cono del punto y para las cámaras que ella misma pone.
      if (pantallaCompleta && dato.current.sigue) {
        try {
          const puente = puenteDelMapa();
          // El giro del mapa lo hace el iPhone; aquí solo se guarda el rumbo para el ícono de la brújula y para las órdenes de cámara.
          e.escuchaBrujula = await puente.addListener('onHeading', (d) => {
            if (!e.vivo || typeof d?.heading !== 'number') return;
            e.brujula = d.heading;
            setRumboVisible(d.heading);
          });
          e.puente = puente;
          const { disponible } = await puente.startHeading();
          e.hayBrujula = disponible !== false;
          if (e.hayBrujula) { await puente.setHeadingFollow({ id, enabled: true }); e.giraConBrujula = !e.norteArriba; }
        } catch (err) { console.warn('Mapa nativo (brújula):', err); }
      }
      // Pantalla completa: el margen de abajo es TODO el panel, para que el logo y «Legal» de Apple queden arriba del panel (Apple exige que se vean).
      if (pantallaCompleta) {
        try { await mapa.setPadding(dato.current.sigue ? margenesDelMapa() : { top: 0, left: 0, right: 0, bottom: reservaDelPanel() }); } catch (err) { console.warn('Mapa nativo (márgenes):', err); }
      }
      // Si el usuario mueve el mapa con el dedo (arrastrar o pellizcar), se deja de seguir y la flecha se vacía. Lo que mueve este código no cuenta (no es gesto).
      if (interactivo) {
        try {
          await mapa.setOnCameraMoveStartedListener((d) => {
            if (!d?.isGesture || !e.siguiendo) return;
            e.siguiendo = false;
            setSiguiendo(false);
            sueltaCamara(); // el dedo manda: la cámara deja de seguir al corredor
            e.puente?.setHeadingFollow({ id, enabled: false }).catch(() => {}); // con el mapa movido a mano, deja de girar solo
            e.giraConBrujula = false;
          });
        } catch (err) { console.warn('Mapa nativo (arrastre):', err); }
      }
      acciones.current = {
        alterna3D: async () => {
          e.en3d = !e.en3d;
          setEn3d(e.en3d);
          try {
            // 3D = inclinado 45° (se ven los edificios en volumen); 2D = visto desde arriba. El giro hacia donde mira el iPhone se queda en los dos.
            if (e.siguiendo && dato.current.sigue) await ponCamara();
            else await e.mapa.setCamera({ angle: e.en3d ? ANGULO_3D : 0, animate: true });
          } catch (err) { console.warn('Mapa nativo (2D/3D):', err); }
        },
        alternaNorte: async () => {
          e.norteArriba = !e.norteArriba;
          setNorteArriba(e.norteArriba);
          try {
            // Con el norte arriba el giro automático se apaga (y la cámara va al norte); si no, vuelve a girar con la brújula.
            await e.puente?.setHeadingFollow({ id, enabled: !e.norteArriba });
            e.giraConBrujula = !!e.hayBrujula && !e.norteArriba;
            if (e.siguiendo && dato.current.sigue) await ponCamara();
            else if (e.norteArriba) await e.mapa.setCamera({ bearing: 0, animate: true });
          } catch (err) { console.warn('Mapa nativo (norte):', err); }
        },
        // Lo llama el aviso `AVISO_TIPO_DE_MAPA` (el botón de capas o «Ajustes» ya lo guardaron con `guardaTipoDeMapa`).
        poneTipo: async (tipo) => {
          setAbierto(false);
          if (tipo === e.tipo) return;
          e.tipo = tipo;
          setTipoDeMapa(tipo);
          // Apple deja el mapa vacío un momento mientras baja las imágenes: un velo con indicador de carga para que no parezca un error.
          setCargandoTipo(true);
          setTimeout(() => setCargandoTipo(false), 1600);
          try {
            // Un segundo con la cámara quieta para que Apple alcance a bajar las imágenes del tipo nuevo (corriendo, con la cámara moviéndose sin parar,
            // el satelital no terminaba de aparecer). El punto y el cono siguen moviéndose.
            if (!e.sinSeguidor) await puenteDelMapa().pausaCamara({ id, ms: 1000 }).catch(() => {});
            await e.mapa.setMapType(modulo.MapType[tipo]);
            // El híbrido lleva los nombres de lugares y calles encima (por eso se nota distinto del satelital); los otros, el mapa limpio.
            await puenteDelMapa().setPointsOfInterestEnabled({ id, enabled: tipo === 'Hybrid' });
          } catch (err) { console.warn('Mapa nativo (tipo de mapa):', err); }
        },
        recentra: async () => {
          // Vuelve a seguir al corredor: la cámara va a su último punto ya, sin esperar al siguiente punto del GPS.
          e.siguiendo = true;
          setSiguiendo(true);
          if (!e.norteArriba) e.puente?.setHeadingFollow({ id, enabled: true }).catch(() => {});
          e.giraConBrujula = !!e.hayBrujula && !e.norteArriba;
          const donde = dato.current.puntos.at(-1) ?? (e.conocido ? e.centroInicial : null);
          e.ultimoCentro = donde;
          e.ultimoPuntoMs = Date.now();
          try { if (donde) await ponCamara({ donde, duracion: 0.8 }); } catch (err) { console.warn('Mapa nativo (volver):', err); }
        },
      };
      // El panel de abajo cambió de alto (otra vista, la pausa, el pulso): el margen de abajo del mapa lo sigue, para que el corredor no quede tapado.
      margenes.current = () => {
        if (!e.vivo || !e.mapa || !pantallaCompleta || !dato.current.sigue) return;
        e.mapa.setPadding(margenesDelMapa()).catch((err) => console.warn('Mapa nativo (márgenes):', err));
      };
      e.listo = true;
      if (!e.vivo) return; // se cerró mientras arrancaba: no se esconde nada
      if (pantallaCompleta) {
        ponClase(id); setAlturaPanel(reservaDelPanel()); setActivo(true);
      }
      await aplica(true);
      if (comoFoto && e.vivo) await vuelveFoto();
      else if (!pantallaCompleta && e.vivo) await compruebaMontado();
    };

    /* Un mapa en un rectángulo se monta buscando por dentro la vista que WebKit crea para su elemento; si no la encuentra, el plugin avisa «listo» igual y queda
       un cuadro oscuro. Una foto de prueba lo delata (sin montarse, el mapa no tiene tamaño y la foto falla): en ese caso, el mapa de siempre. */
    const compruebaMontado = async () => {
      // Dos intentos: una foto que falla una vez (el mapa aún cargando) no debe cambiar un mapa que sí está bien por el de siempre.
      for (let intento = 1; intento <= 2; intento += 1) {
        await new Promise((res) => { setTimeout(res, intento === 1 ? 1200 : 2000); });
        if (!e.vivo || !e.mapa) return;
        try {
          await conTiempoLimite(puenteDelMapa().takeSnapshot({ id }), 4000, 'el mapa chico no respondió');
          return;
        } catch (err) {
          console.warn(`Mapa nativo (rectángulo sin montar, intento ${intento}):`, err);
          if (intento === 2 && e.vivo) fallar.current?.('fallo');
        }
      }
    };

    /* EL RESUMEN SE VUELVE FOTO. Un mapa vivo dentro de una página que se desplaza se queda con el dedo (no deja bajar la página si empiezas encima de él) y
       no respeta las esquinas de la tarjeta. El resumen no se mueve: se le toma una foto al mapa ya encuadrado, se enseña como imagen y el mapa nativo se cierra.
       Si la foto falla, se queda el mapa vivo. */
    const vuelveFoto = async () => {
      await new Promise((res) => { setTimeout(res, 900); }); // que terminen de llegar las calles
      if (!e.vivo || !e.mapa) return;
      try {
        const { image } = await conTiempoLimite(puenteDelMapa().takeSnapshot({ id }), 4000, 'la foto del mapa tardó demasiado');
        if (!e.vivo || !image) return;
        setFoto(image);
        e.listo = false;
        const { mapa, elemento } = e;
        e.mapa = null;
        fila(async () => { try { await mapa?.destroy(); } catch { /* ya no estaba */ } elemento?.remove(); }).catch(() => {});
        if (dueno === ficha) dueno = null; // con la foto puesta ya no ocupa el mapa nativo: otra pantalla lo puede usar
      } catch (err) {
        console.warn('Mapa nativo (foto del resumen):', err);
        if (e.vivo) fallar.current?.('fallo'); // sin foto el mapa chico quedó vacío: mejor el mapa de siempre que un cuadro oscuro
      }
    };

    fila(arranca).catch((err) => {
      if (!e.vivo) return;
      console.warn('Mapa nativo no disponible, uso el de siempre:', err);
      fallar.current?.(err?.razon ?? 'fallo');
    });

    return () => {
      e.vivo = false;
      clearTimeout(e.reloj);
      e.escuchaBrujula?.remove?.();
      if (e.escuchaBrujula) { puenteDelMapa().setHeadingFollow({ id, enabled: false }).catch(() => {}); puenteDelMapa().stopHeading().catch(() => {}); }
      if (e.listo) sueltaCamara();
      empuja.current = null;
      camara.current = null;
      margenes.current = null;
      acciones.current = {};
      if (dueno === ficha) dueno = null;
      quitaClase(id);
      // Destruir va en la fila, detrás de cualquier creación en camino (que al terminar verá que ya no vive y se tira sola).
      fila(async () => {
        const { mapa, elemento } = e;
        e.mapa = null;
        try { await mapa?.destroy(); } catch (err) { console.warn('Mapa nativo (cerrar):', err); }
        elemento?.remove();
      }).catch(() => {});
    };
    // El mapa se arma una sola vez por montaje; los puntos nuevos entran por `empuja`. `interactivo` y `pantallaCompleta` no cambian en la vida de un mapa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // El tipo de mapa se cambió (aquí con el botón de capas o en «Ajustes» de la carrera): el mapa abierto lo pone en el acto.
  useEffect(() => {
    const alCambiar = (ev) => { if (ev?.detail?.tipo) acciones.current.poneTipo?.(ev.detail.tipo); };
    window.addEventListener(AVISO_TIPO_DE_MAPA, alCambiar);
    return () => window.removeEventListener(AVISO_TIPO_DE_MAPA, alCambiar);
  }, []);

  /* Los botones van SIEMPRE a 12 px arriba del panel de abajo (`data-mapa-panel`): se vuelve a medir al cambiar de vista o de estado (`clavePanel`) y cada vez que
     el panel cambia de alto (aparece el pulso, la hoja de la pausa es más alta). Con el mapa oculto no se mide: nadie lo ve. */
  useLayoutEffect(() => {
    if (!pantallaCompleta || !activo || oculto) return undefined;
    const panel = document.querySelector('[data-mapa-panel]');
    const mide = () => { setAlturaPanel(reservaDelPanel()); margenes.current?.(); };
    mide();
    if (!panel || typeof ResizeObserver === 'undefined') return undefined;
    const ojo = new ResizeObserver(mide);
    ojo.observe(panel);
    return () => ojo.disconnect();
  }, [pantallaCompleta, activo, oculto, clavePanel]);

  const conBotones = pantallaCompleta && activo && !oculto;
  return (
    <div style={{ position: 'relative', height: alto, borderRadius: redondo ? 20 : 0, overflow: 'hidden', background: pantallaCompleta && activo ? 'transparent' : '#1B1F2E' }}>
      <div ref={caja} style={{ position: 'absolute', inset: 0 }} />
      {foto && <img src={foto} alt="Tu ruta en el mapa" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
      {conBotones && cargandoTipo && (
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: DENTRO.arriba, display: 'grid', placeItems: 'center', background: 'rgba(15,18,32,0.55)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', pointerEvents: 'none', color: '#fff', animation: 'tl-velo 1600ms ease both' }}>
          <Loader2 size={30} className="spin" />
        </div>
      )}
      {/* La brújula, sola arriba a la derecha (maqueta de la pantalla de carrera): el mapa gira hacia donde mira el iPhone; tocarla lo deja con el norte arriba (y
          otra vez para volver a girar). La aguja marca dónde queda el norte. */}
      {conBotones && (
        <button
          type="button" data-map-overlay onClick={() => acciones.current.alternaNorte?.()} aria-pressed={!norteArriba}
          aria-label={norteArriba ? 'Norte arriba. Tocar para que el mapa gire hacia donde miras' : 'El mapa gira hacia donde miras. Tocar para dejar el norte arriba'}
          style={{ ...botonDelMapa, position: 'absolute', zIndex: DENTRO.tope, top: 'calc(14px + var(--zona-arriba))', right: 16, color: norteArriba ? '#fff' : PRENDIDO }}
        >
          <Compass size={22} style={{ transform: `rotate(${-rumboVisible}deg)`, transition: 'transform 200ms linear' }} />
        </button>
      )}
      {conBotones && (
        // Los botones del mapa, en columna a la derecha y a 12 px arriba del panel de abajo: tipo de mapa, 2D/3D y centrar.
        // `zIndex`: el degradado del panel de abajo sube por encima de esta zona y, aunque se vea transparente, se quedaba con el toque de la flecha (25 oct 2026).
        <div style={{ position: 'absolute', zIndex: DENTRO.tope, right: 16, bottom: alturaPanel + ESPACIO, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-end' }}>
          {abierto && (
            <div data-map-overlay role="menu" aria-label="Tipo de mapa" style={{ position: 'absolute', right: 54, bottom: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: 8, borderRadius: 18, background: 'rgba(10,10,14,0.94)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
              {TIPOS_DE_MAPA.map(([tipo, nombre]) => (
                <button
                  key={tipo} type="button" role="menuitemradio" aria-checked={tipoDeMapa === tipo} data-map-overlay onClick={() => { setAbierto(false); guardaTipoDeMapa(tipo); }}
                  style={{ border: 'none', borderRadius: 12, padding: '10px 16px', background: tipoDeMapa === tipo ? AZUL_DE_ACCION : 'rgba(255,255,255,0.08)', color: '#fff', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer', textAlign: 'left', whiteSpace: 'nowrap', touchAction: 'manipulation' }}
                >
                  {nombre}
                </button>
              ))}
            </div>
          )}
          <button type="button" data-map-overlay onClick={() => setAbierto((v) => !v)} aria-label="Tipo de mapa: estándar, satelital o híbrido" aria-expanded={abierto} style={{ ...botonDelMapa, color: abierto ? PRENDIDO : '#fff' }}>
            <Layers size={19} />
          </button>
          {/* Dice el modo EN EL QUE ESTÁS (3D = inclinado, con los edificios en volumen; 2D = visto desde arriba). Tocarlo cambia al otro. */}
          <button
            type="button" data-map-overlay onClick={() => acciones.current.alterna3D?.()} aria-pressed={en3d}
            aria-label={en3d ? 'Vista 3D inclinada. Tocar para ver el mapa plano en 2D' : 'Vista 2D plana. Tocar para inclinar el mapa en 3D'} style={{ ...botonDelMapa, color: en3d ? PRENDIDO : '#fff' }}
          >
            {en3d ? '3D' : '2D'}
          </button>
          {interactivo && <button
            type="button" data-map-overlay onClick={() => acciones.current.recentra?.()} aria-label={siguiendo ? 'Siguiendo tu ubicación' : 'Volver a mi ubicación'} aria-pressed={siguiendo}
            // Como Apple Maps: flecha RELLENA mientras te sigue; VACÍA cuando moviste el mapa (tócala para volver a ti).
            style={{ ...botonDelMapa, color: siguiendo ? PRENDIDO : '#FFFFFF' }}
          >
            <Navigation size={19} fill={siguiendo ? 'currentColor' : 'none'} />
          </button>}
        </div>
      )}
    </div>
  );
}
