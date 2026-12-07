import { explicacionesPrimero, esExplicacion } from '@/lib/proposito';

/**
 * Qué video le toca ver a cada atleta.
 *
 * Un ejercicio puede tener varios videos: grabado de frente y de lado, una
 * versión de hombre y una de mujer, o uno puesto a mano solo para una persona.
 * Aquí se decide cuál manda.
 *
 * ORDEN DE RESOLUCIÓN, acordado con Andrés:
 *   1. Video puesto SOLO para ese atleta. Gana siempre: si el coach se tomó el
 *      trabajo de grabarle uno a él, es porque los demás no le servían.
 *   2. Versión de su género.
 *   3. Versión única, la que sirve para todos.
 *   4. El `video_url` de siempre, que es lo que ya tienen los 81 ejercicios.
 *
 * Si el atleta no puso género, el paso 2 no aplica y cae en el 3. Nunca se le
 * adivina: mostrarle la versión equivocada es peor que mostrarle la genérica.
 *
 * Y SOBRE ESE ORDEN, UNA REGLA MÁS: las EXPLICACIONES van antes que los ejemplos (Andrés, 7 oct 2026: «el video con explicación
 * tenga prioridad, así primero se ve la explicación y luego el ejemplo»). Dentro de cada clase se conserva el orden de arriba.
 */

/** Los videos de ESTE ejercicio que aplican a ESTE atleta, ya ordenados. */
export function videosParaAtleta(ejercicio, medias, perfil) {
  if (!ejercicio) return [];
  const id = ejercicio.exercise_id || ejercicio.id;
  if (!id) return [];

  const genero = perfil?.genero || null;
  const míos = (medias ?? []).filter((m) => m.exercise_id === id && m.tipo === 'video');

  const paraMí = míos.filter((m) => m.para_atleta && m.para_atleta === perfil?.id);
  const deMiGénero = genero ? míos.filter((m) => !m.para_atleta && m.genero === genero) : [];
  const paraTodos = míos.filter((m) => !m.para_atleta && !m.genero);

  /* El orden DECIDE CUÁL SE ABRE, no cuál sobrevive.
     Hasta el 18 sep 2026 esto era `paraMí.length ? paraMí : (deMiGénero…)`, o
     sea excluyente: si el coach subía un video "para todos" y además uno "para
     hombres", un atleta hombre veía SOLO el de hombres y el general
     desaparecía de su lista. Andrés: "cómo es que el atleta puede verlos todos
     porque creo que la configuración ahorita solamente permite ver uno".
     Los del OTRO género siguen fuera: para eso existe esa opción. */
  const elegidos = [...paraMí, ...deMiGénero, ...paraTodos];

  const lista = elegidos.map((m) => ({
    url: m.url,
    // Lo que escribió el coach, si algo. El nombre que se VE se decide al final: depende de cuántos videos hay y de cuál es cuál.
    escrita: m.etiqueta || null,
    proposito: m.proposito,
    id: m.id,
    inicio: m.recorte_inicio ?? null,
    fin: m.recorte_fin ?? null,
    // Se deciden en el editor al subir y se aplican al REPRODUCIR: el archivo
    // sube intacto para no perder calidad.
    sinAudio: !!m.sin_audio,
    encuadre: m.encuadre ?? null,
  }));

  // El video de siempre entra al final, no al principio: si el coach subió
  // ángulos nuevos es porque son mejores que el original.
  const original = ejercicio.video_url || ejercicio.video_link;
  if (original && !lista.some((v) => v.url === original)) {
    lista.push({
      url: original,
      escrita: null,
      // El video de siempre es SIEMPRE un ejemplo (ver `lib/proposito.js`).
      proposito: undefined,
      id: 'original',
      inicio: ejercicio.recorte_inicio ?? null,
      fin: ejercicio.recorte_fin ?? null,
      sinAudio: !!ejercicio.sin_audio,
      encuadre: ejercicio.encuadre ?? null,
    });
  }

  /* CÓMO SE LLAMA CADA UNO. La explicación se llama «Explicación». Un ejemplo se llama como lo puso el coach («De frente»); si no
     escribió nada, como su plataforma (si es un TikTok, «TikTok»: el atleta ya sabe qué va a ver); y si es un archivo nuestro,
     «Ejemplo» cuando hay otros videos con qué compararlo, o «Video» si es el único. */
  const hay = lista.length;
  return explicacionesPrimero(lista).map(({ escrita, ...v }) => {
    const explicacion = esExplicacion(v);
    return {
      ...v,
      explicacion,
      etiqueta: explicacion ? 'Explicación' : (escrita || ligaExterna(v.url)?.de || (hay > 1 ? 'Ejemplo' : 'Video')),
    };
  });
}

/** Solo la dirección del video que se abre por defecto. null si no hay ninguno. */
export function videoPrincipal(ejercicio, medias, perfil) {
  return videosParaAtleta(ejercicio, medias, perfil)[0]?.url ?? null;
}

/**
 * La foto de portada que le toca a este atleta.
 *
 * Mismo orden que los videos, y por la misma razón: el coach a veces quiere
 * que UNA persona vea otra imagen —su propia posición, una variante que solo
 * ella hace— sin cambiarle la portada a todos los demás.
 *
 *   1. Foto puesta solo para ese atleta.
 *   2. Foto de su género.
 *   3. Foto para todos.
 *   4. La `cover_image_url` de siempre, que es lo que ya tienen los ejercicios.
 *
 * Devuelve una dirección o null.
 */
export function portadaParaAtleta(ejercicio, medias, perfil) {
  if (!ejercicio) return null;
  const id = ejercicio.exercise_id || ejercicio.id;
  if (!id) return ejercicio.cover_image_url ?? null;

  const genero = perfil?.genero || null;
  const fotos = (medias ?? []).filter((m) => m.exercise_id === id && m.tipo === 'foto');

  const paraMí = fotos.find((m) => m.para_atleta && m.para_atleta === perfil?.id);
  if (paraMí) return paraMí.url;

  if (genero) {
    const deMiGénero = fotos.find((m) => !m.para_atleta && m.genero === genero);
    if (deMiGénero) return deMiGénero.url;
  }

  const paraTodos = fotos.find((m) => !m.para_atleta && !m.genero);
  if (paraTodos) return paraTodos.url;

  return ejercicio.cover_image_url ?? null;
}

/** Etiquetas sugeridas al subir un ángulo. Se puede escribir cualquier otra. */
export const ANGULOS_SUGERIDOS = ['Frontal', 'Lateral', 'Desde atrás', 'Cámara lenta', 'Detalle'];

/** Lo mismo para una foto: qué instante del ejercicio enseña. */
export const MOMENTOS_SUGERIDOS = ['Posición inicial', 'Posición final', 'Agarre', 'Detalle', 'Error común'];

/* ── Videos que viven fuera: TikTok, YouTube, Instagram ─────────────────────
   Andrés, 17 sep 2026: "¿cómo le hace si el coach sube varios videos y aparte
   un TikTok?". Obligarlo a descargar el TikTok y volverlo a subir es trabajo
   inventado, y encima pierde calidad. Así que se pega la liga y ya.

   Qué devuelve: `null` si es un archivo nuestro; si es una liga, de dónde es,
   la dirección para incrustarla (`embed`, o `null` si esa plataforma no deja)
   y el nombre para el botón de abrir fuera.

   POR QUÉ SIEMPRE HAY BOTÓN DE ABRIR FUERA: TikTok e Instagram bloquean el
   reproductor incrustado cuando les da la gana —cuenta privada, región, o su
   propia política de ese día— y lo hacen DENTRO del iframe, donde la app no se
   entera. Con el botón, ese caso deja de ser una pantalla en blanco. */

// La lista de plataformas y `ligaExterna` viven en `ligas.js` (las comparte el conector de IA).
import { ligaExterna, avisaFin } from './ligas.js';
import { enLaApp } from './nativo.js';
import { calientaVideos, direccionDelPuente } from './calientaVideos.js';
export { ligaExterna, avisaFin };

/* EL PUENTE (24 nov 2026, Andrés: «que se pueda utilizar el link», dentro de la app). Todo video de una red se ve por `public/reproductor/`:
   una página nuestra que pone el reproductor oficial de esa red. En la app del iPhone (que vive en `capacitor://localhost`, sin dirección de
   internet) va con la dirección completa del sitio, para que YouTube vea un sitio de verdad (sin eso: «Error 153»). En la web, la misma
   página del mismo sitio. */
const SITIO = 'https://app.traininglabapp.com';
export function srcDelPuente(liga, { arranca = false, desde = 0 } = {}) {
  return direccionDelPuente(liga, { sitio: enLaApp() ? SITIO : '', arranca, desde });
}

/** Calienta la caché del reproductor de YouTube de estas ligas (ver `lib/calientaVideos.js`). */
export function calientaVideosDeFuera(urls) {
  const enApp = enLaApp();
  calientaVideos(urls, { origen: enApp ? SITIO : window.location.origin, enApp, puedeAdelantar: redPermiteAdelantar() });
}

/** El aviso para enseñar si lo pegado no sirve como liga de video, o `null` si sirve. */
export function avisoDeLiga(texto) {
  return ligaExterna(texto) ? null : 'Eso no parece una dirección de video. Copia la liga completa desde la app.';
}

/* ── ¿Conviene empezar a bajar un video ANTES de que lo pidan? ─────────────────
   Se hace al abrir un ejercicio (ver `FichaEjercicio`) y al completar fotos
   (ver `posters`): el video arranca al instante, pero se gastan datos aunque
   el atleta no lo vea. Se salta donde el propio teléfono avisa que no conviene:
   «ahorro de datos» activado, datos del celular (solo Android lo dice) o una
   conexión de las lentas. Safari de iPhone no expone nada de esto, y ahí se
   adelanta siempre. */
export function redPermiteAdelantar() {
  const c = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (!c) return true;
  return !(c.saveData || c.type === 'cellular' || /(^|-)2g$/.test(c.effectiveType ?? ''));
}

/* ── Colocar un video o una foto según el encuadre del coach ──────────────────
   El encuadre viene en fracciones del cuadro completo ({ x, y, w, h }). Con él, el
   video se agranda y se desplaza dentro de una caja que lo recorta: es la única
   forma de recortar la imagen sin recodificar el archivo (recodificar en el
   navegador le bajaría la calidad, que es lo que Andrés dijo que más le importa).
   La caja tiene que tener la forma exacta del trozo, así que `fill` y no `contain`.
   `maxWidth/maxHeight: none` porque la app tiene un `max-width: 100%` global para
   que las imágenes no se desborden, y aquí SÍ tienen que desbordarse. */
export function estiloDelEncuadre(e) {
  return {
    position: 'absolute',
    width: `${100 / e.w}%`,
    height: `${100 / e.h}%`,
    left: `${-(e.x / e.w) * 100}%`,
    top: `${-(e.y / e.h) * 100}%`,
    objectFit: 'fill',
    maxWidth: 'none',
    maxHeight: 'none',
    display: 'block',
  };
}
