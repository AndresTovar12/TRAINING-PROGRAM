import { esExplicacion } from '@/lib/proposito';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dumbbell, Maximize2, Volume2, X } from 'lucide-react';
import { ligaExterna, redPermiteAdelantar } from '@/lib/videos';
import { usePoster } from '@/lib/posters';
import { useAppState, useStorage } from '@/contexts/AppStateContext';
import CarruselDeVideos, { EtiquetaDeVideo, Puntos } from '@/features/training/CarruselDeVideos';
import { VideoRecortado } from '@/features/training/VideoRecortado';
import PantallaCompleta from '@/components/PantallaCompleta';
import { DENTRO } from '@/lib/capas';

// Lo más alto que puede ser la tarjeta: deja sitio abajo para anotar reps y peso sin tener que bajar
// (con más, en un teléfono normal la segunda caja de anotar ya se queda detrás del botón de seguir).
const ALTO_MAXIMO = '38vh';

// La clave con que se recuerda (en `ui:avisos-vistos`, como los demás avisos) que esta persona ya deslizó entre videos una vez.
const PISTA = 'desliza-videos';

/**
 * El video de un ejercicio, en una tarjeta con las esquinas redondeadas.
 *
 * POR QUÉ ES UNA TARJETA Y NO UNA FRANJA A TODO LO ANCHO. Andrés, 1 oct 2026:
 * la reproducción «cumple su función pero se ve como una página barata hecha
 * sin esfuerzo», y le enseñó una app que ya existe: el video en una tarjeta
 * redondeada con márgenes, un botón de play blanco grande y controles
 * sencillos. Antes la foto llenaba el ancho y, al darle play, saltaba a una
 * caja negra con barras a los lados y los controles del navegador.
 *
 * LA TARJETA TIENE LA FORMA DEL RECORTE. El coach recorta cada video como
 * quiere (el «encuadre»): la tarjeta toma exactamente esa forma, así no hay
 * barras negras y la pantalla NO cambia de tamaño al darle play. Si el recorte
 * es muy alto, la tarjeta se angosta (centrada) en vez de crecer hacia abajo.
 *
 * TRES CAPAS, DE ABAJO ARRIBA: el video (montado desde que se abre el ejercicio,
 * ver abajo), su foto con el indicador de carga, y la portada con el botón de
 * play, que desaparece al darle play. Los controles propios los pone el video.
 *
 * EL VIDEO EMPIEZA A BAJAR AL ABRIR EL EJERCICIO, no al tocar play. Andrés,
 * 1 oct 2026: «le pica al video y el video tarda muchísimo en cargar». Medido en
 * Safari y Chrome: si el video lleva 1 s preparándose cuando le dan play,
 * arranca en menos de 0.02 s (antes, 1-3 s); más ventaja no mejora nada.
 * Tiene que ser el MISMO <video> que luego se reproduce, porque preparar uno y
 * crear otro después no sirve (en Safari se baja entero otra vez).
 * Solo el del ejercicio abierto, no todos los del día: cada video preparado baja
 * entre 4 y 25 MB aunque nadie lo vea. Los que viven fuera (TikTok, YouTube) no
 * se preparan: se incrustarían escondidos.
 *
 * CON MÁS DE UN VIDEO SE DESLIZA, también reproduciendo (Andrés, 7 oct 2026: «con más de un video no se puede deslizar para ver
 * el segundo»). Antes del play se deslizan las portadas (`CarruselDeVideos`); con el video corriendo, el dedo de lado sobre él
 * cambia al siguiente y arranca solo (ver `VideoRecortado`, `onDeslizar`). Los puntitos de abajo hacen lo mismo y son los que
 * sirven con un ratón. La EXPLICACIÓN es el primero (ver `videosParaAtleta`); mientras corre, su nombre se ve unos segundos.
 *
 * Se monta con `key` del ejercicio: al pasar al siguiente, todo vuelve a su
 * estado inicial (sin video «ya reproduciendo» que no ha cargado).
 *
 * `enCarta` es para cuando el video va DENTRO de otra tarjeta (el descanso: «Sigue» con su video): sin margen de arriba ni sombra propia y con la esquina
 * menos redonda, para que se vea una sola pieza. `altoMaximo` (una medida CSS, por defecto 38vh) es lo más alto que puede ser.
 * En el entreno que se acomoda solo (30 oct 2026, `lib/acomodoDelPaso.js`) el paso le dice el alto (`alto`, p. ej. `var(--vh)`) y lo más ancho que puede ser
 * (`anchoMaximo`), sin margen de arriba (`sinMargen`); la tarjeta dice su forma en `data-aspecto` para que el paso sepa si el video es de pie.
 */
export default function TarjetaDeVideo({ videos, portada, nombre, enCarta = false, altoMaximo = ALTO_MAXIMO, alto = null, anchoMaximo = '100%', sinMargen = false, solo = false }) {
  // `solo` (23 nov 2026, la técnica con el teléfono en el piso): arranca sin tocar play, sin sonido, y se repite. Si el teléfono no lo deja arrancar
  // solo, vuelve la portada con su botón de play (ver `alRechazar`). Solo los videos propios: uno de YouTube arrancaría con sonido, de golpe.
  /* LOS DOS A LA VISTA (Andrés, 23 nov 2026, Deporte: «mejor que el usuario tenga visible ambos y escoge cuál ver y ya»). Con el teléfono en el piso (`solo`)
     y un Ejemplo y una Explicación, arriba van los dos botones; arranca el Ejemplo (sin sonido, se repite) y la Explicación se oye al tocarla. */
  const iEjemplo = Math.max(0, videos.findIndex((v) => !esExplicacion(v)));
  const iExplicacion = videos.findIndex((v) => esExplicacion(v));
  const conPestanas = solo && iExplicacion >= 0 && videos.some((v) => !esExplicacion(v));
  const inicial = conPestanas ? iEjemplo : 0;
  const [reproduciendo, setReproduciendo] = useState(() => solo && !!videos[inicial] && !ligaExterna(videos[inicial].url));
  const [angulo, setAngulo] = useState(inicial);
  /* LA PISTA «DESLIZA ›» sale en el primer video hasta que esta persona cambie de video una vez, por el medio que sea. Se espera
     a que el estado cargue: si no, una que ya la vio la vería un instante en cada ejercicio. */
  const { loaded } = useAppState();
  const [avisos, setAvisos] = useStorage('ui:avisos-vistos', {});
  const pista = loaded && videos.length > 1 && !avisos?.[PISTA];
  const cambia = (i) => {
    setAngulo(i);
    if (pista) setAvisos((a) => ({ ...(a ?? {}), [PISTA]: new Date().toISOString() }));
  };
  /* SI EL IPHONE NO DEJA ARRANCAR SOLO EL VIDEO AL QUE SE DESLIZÓ (solo un toque lo permite), se vuelve a su portada con el botón
     de play, que sí es un toque. Mejor eso que los controles del navegador. Tiene que ser estable: lo usa un efecto del reproductor. */
  const alRechazar = useCallback(() => setReproduciendo(false), []);
  // El play() del reproductor, para llamarlo dentro del propio toque (ver `VideoRecortado`).
  const jugador = useRef(null);
  // Se decide una vez por pantalla: si el teléfono pide ahorrar datos, no se baja nada por adelantado.
  const [adelanta] = useState(redPermiteAdelantar);
  // Las medidas que dio el propio archivo, por si ese video aún no tiene foto guardada (ahí vienen las medidas).
  const [medidasDe, setMedidasDe] = useState(null);

  const video = videos[angulo] ?? videos[0] ?? null;
  const externo = !!video && !!ligaExterna(video.url);
  const propio = !!video && !externo;
  const poster = usePoster(propio ? video.url : null);

  const dims = poster?.ancho && poster?.alto
    ? { w: poster.ancho, h: poster.alto }
    : (propio && medidasDe?.url === video.url ? medidasDe : null);
  const e = propio ? video.encuadre : null;
  let aspecto = 4 / 3; // una foto suelta, o un video de fuera
  if (propio) {
    if (!dims) aspecto = 0.8;
    else aspecto = e ? (e.w * dims.w) / (e.h * dims.h) : dims.w / dims.h;
  }
  aspecto = Math.round(aspecto * 1000) / 1000;

  /* Un video de fuera (YouTube, TikTok, un reel…) se ve DENTRO de este mismo cuadro, que toma su forma: de pie (Short, TikTok, reel) o
     acostado (Andrés, 24 nov 2026: «que el video se reproduzca en el cuadro que ya tiene… amoldado al tamaño que requiera el video»).
     Agrandarlo es del atleta: con el botón del reproductor si es acostado, con «Agrandar» (abajo) si es de pie. */
  const liga = externo ? ligaExterna(video.url) : null;
  if (liga) aspecto = liga.vertical ? 9 / 16 : 16 / 9;
  /* YOUTUBE, UN SOLO TOQUE (7 dic 2026). En el iPhone de Andrés hacían falta dos: nuestra portada montaba el reproductor con `autoplay=1`, no arrancaba
     (la causa sigue sin confirmar) y el segundo toque caía en el botón de YouTube. Ahora su reproductor se monta en cuanto se ve la tarjeta, SIN autoplay
     y sin nuestra portada: el toque cae directo en el botón de YouTube. Al terminar vuelve a empezar (`repite`). Los demás de fuera, como antes. */
  const deYoutube = liga?.de === 'YouTube';
  const marcoVisible = externo && (reproduciendo || deYoutube);

  /* AGRANDAR UN VIDEO DE PIE (Andrés, 24 nov 2026: «si lo quiero hacer grande, no puedo»). En un cuadro de pie YouTube pone su reproductor
     de Shorts, que no trae botón de pantalla completa; TikTok e Instagram tampoco. Este botón abre el video a toda la pantalla, en una capa
     propia, y sigue en el segundo donde iba (lo avisa el puente); al cerrar, vuelve al cuadro en ese mismo segundo. Los videos acostados
     no lo necesitan: su reproductor ya trae el suyo. */
  const [grande, setGrande] = useState(false);
  const [desde, setDesde] = useState({ url: null, t: 0 });
  const tiempo = useRef({ url: null, t: 0 });
  const anotaTiempo = useCallback((t) => { tiempo.current = { url: video?.url, t }; }, [video?.url]);
  const dondeIba = () => (tiempo.current.url === video?.url ? tiempo.current.t : 0);
  const agranda = (si) => { setDesde({ url: video?.url, t: dondeIba() }); setGrande(si); setReproduciendo(true); };
  const desdeAqui = desde.url === video?.url ? desde.t : 0;

  const pestanas = conPestanas && (
    <div role="tablist" aria-label="Qué video ver" style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 8 }}>
      {[[iEjemplo, 'Ejemplo'], [iExplicacion, 'Explicación']].map(([i, t]) => (
        <button key={i} type="button" role="tab" aria-selected={angulo === i} className="kp-press"
          onClick={() => { cambia(i); setReproduciendo(true); }}
          style={{ border: 'none', borderRadius: 999, padding: '8px 14px', fontFamily: 'inherit', fontSize: 14.5, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', background: angulo === i ? '#111318' : 'rgba(17,19,24,.07)', color: angulo === i ? '#fff' : '#111318' }}>
          {i === iExplicacion && <Volume2 size={16} strokeWidth={2.4} style={{ marginRight: 5 }} />}{t}
        </button>
      ))}
    </div>
  );

  return (
    <div style={{ marginTop: enCarta || sinMargen ? 0 : 14 }}>
      {pestanas}
      <div data-aspecto={aspecto} style={{
        position: 'relative', overflow: 'hidden', margin: '0 auto', borderRadius: enCarta ? 16 : 20, background: '#0E1015',
        boxShadow: enCarta ? 'none' : '0 8px 24px rgba(17,19,24,0.14)',
        aspectRatio: `${aspecto}`, width: alto ? `min(${anchoMaximo}, calc(${alto} * ${aspecto}))` : `min(100%, calc(${altoMaximo} * ${aspecto}))`, maxWidth: 480,
      }}>
        {marcoVisible && !grande && (
          // Llena el cuadro (`llena`). YouTube sin `arranca`: el toque de la persona cae en su botón. Los demás arrancan solos tras nuestro play.
          <VideoRecortado key={video.url} video={video} llena arranca={!deYoutube} repite={deYoutube} desde={desdeAqui} onTiempo={anotaTiempo} estilo={{ position: 'absolute', inset: 0 }} />
        )}
        {propio && (reproduciendo || adelanta) && (
          <VideoRecortado
            video={video}
            reproduce={reproduciendo}
            bucle={solo && !esExplicacion(video)}
            reproducirRef={jugador}
            onMedidas={(w, h) => setMedidasDe({ url: video.url, w, h })}
            onRechazado={alRechazar}
            onDeslizar={videos.length > 1 ? (d) => {
              const i = Math.min(videos.length - 1, Math.max(0, angulo + d));
              if (i !== angulo) cambia(i);
            } : undefined}
          />
        )}

        {/* Cuál es, unos segundos al empezar y al cambiar (con `key` se reinicia): después se quita sola para no estorbar. */}
        {reproduciendo && videos.length > 1 && !conPestanas && (
          <>
            <EtiquetaDeVideo key={video.id ?? angulo} video={video} style={{ zIndex: DENTRO.encima, animation: 'tl-etiqueta 3s ease forwards' }} />
            <style>{'@keyframes tl-etiqueta{0%,75%{opacity:1}100%{opacity:0}}'}</style>
          </>
        )}

        {/* Agrandar: dentro del video, arriba a la izquierda (en el entreno no sobra alto para una fila más debajo). */}
        {liga?.vertical && (
          <button type="button" aria-label="Agrandar video" className="kp-press" onClick={() => agranda(true)} style={{
            position: 'absolute', top: 10, left: 10, zIndex: DENTRO.tope, width: 38, height: 38, borderRadius: 999, border: 'none',
            background: 'rgba(8,10,14,.55)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer',
          }}>
            <Maximize2 size={18} strokeWidth={2.6} />
          </button>
        )}
        {!reproduciendo && !deYoutube && (
          <div style={{ position: 'absolute', inset: 0, zIndex: DENTRO.medio }}>
            <CarruselDeVideos
              videos={videos}
              portada={portada}
              nombre={nombre}
              activo={angulo}
              onActivo={cambia}
              pista={pista}
              onReproducir={() => { jugador.current?.(); setReproduciendo(true); }}
              vacio={<Dumbbell size={54} color="#2A3040" />}
              sinPuntos
            />
          </div>
        )}
        {/* Los puntitos van ENCIMA del video, abajo (2 dic 2026). Con un video de fuera corriendo, arriba: abajo están los controles de su reproductor. */}
        {/* Sobre el marco de YouTube el dedo no desliza (el marco se queda con el toque): ahí los puntitos (y las pestañas) son los que cambian de video. */}
        {!conPestanas && <Puntos videos={videos} activo={angulo} onIr={cambia} {...(marcoVisible ? { arriba: 2 } : null)} />}
      </div>
      {grande && <VideoEnGrande video={video} desde={desdeAqui} onTiempo={anotaTiempo} onCerrar={() => agranda(false)} />}
    </div>
  );
}

/** El video de fuera a toda la pantalla (ver «Agrandar» arriba). Va en un portal: la ficha es una hoja que se desliza y, dentro de ella,
    una capa fija no cubriría la pantalla entera. Arriba, una franja negra con la X: así nada tapa los controles del reproductor. */
function VideoEnGrande({ video, desde, onTiempo, onCerrar }) {
  const esYoutube = ligaExterna(video.url)?.de === 'YouTube';
  const cierra = useRef(onCerrar);
  useEffect(() => { cierra.current = onCerrar; });
  useEffect(() => {
    const alTecla = (e) => { if (e.key === 'Escape') cierra.current?.(); };
    window.addEventListener('keydown', alTecla);
    return () => window.removeEventListener('keydown', alTecla);
  }, []);
  return createPortal(
    <PantallaCompleta capa="pantalla" zonas="ninguna" role="dialog" aria-modal="true" aria-label="Video en grande" style={{
      background: '#000', display: 'flex', flexDirection: 'column',
      paddingTop: 'var(--zona-arriba)', paddingBottom: 'var(--zona-abajo)',
    }}>
      <div style={{ flex: 'none', height: 54, display: 'flex', alignItems: 'center', padding: '0 12px' }}>
        <button type="button" aria-label="Cerrar" className="kp-press" onClick={onCerrar} style={{
          width: 44, height: 44, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,.16)', color: '#fff',
          display: 'grid', placeItems: 'center', cursor: 'pointer',
        }}>
          <X size={22} strokeWidth={2.6} />
        </button>
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {/* YouTube abre con su reproductor cargado y sin autoplay: un toque directo en su botón, en el segundo donde iba (`desde`). */}
        <VideoRecortado key={video.url} video={video} llena arranca={!esYoutube} repite={esYoutube} desde={desde} onTiempo={onTiempo} estilo={{ position: 'absolute', inset: 0 }} />
      </div>
    </PantallaCompleta>,
    document.body,
  );
}
