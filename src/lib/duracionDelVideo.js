import { FUERA_DE_VISTA } from '@/lib/capas';
import { duracionDelTramo } from '@/lib/clases';
import { ligaExterna, srcDelPuente } from '@/lib/videos';

/* CUÁNTO DURA EL VIDEO DE UN EJERCICIO (errores visuales, 3 dic 2026).

   Andrés: «un calentamiento guiado dura lo que dura el video, porque el video es la guía». Ya no se pregunta «Dura … min»: se lee del video.
   · Video subido (un archivo nuestro): un <video> sin mostrar lee sus datos (`loadedmetadata`) y dice cuánto dura. Con recorte, lo que se ve.
   · Liga de YouTube o Vimeo (o un archivo de Dropbox): el puente (`public/reproductor/`) carga el reproductor oficial sin mostrarlo y avisa la
     duración en cuanto la sabe (`{ tlVideo: 'duracion', s }`).
   · TikTok, Instagram, Facebook y Google Drive no lo dicen: queda sin duración y NO se le pregunta al coach.
   Si no llega en `espera` milisegundos, también queda sin duración (`null`). */

const ESPERA = 20000;

function deUnArchivo(url, espera) {
  return new Promise((listo) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.setAttribute('playsinline', '');
    let reloj = null;
    const termina = (s) => { clearTimeout(reloj); v.removeAttribute('src'); v.load(); listo(Number.isFinite(s) && s > 0 ? s : null); };
    v.addEventListener('loadedmetadata', () => termina(v.duration), { once: true });
    v.addEventListener('error', () => termina(null), { once: true });
    reloj = setTimeout(() => termina(null), espera);
    v.src = url;
  });
}

function deUnaLiga(liga, espera) {
  const src = srcDelPuente(liga);
  if (!src) return Promise.resolve(null);
  return new Promise((listo) => {
    const marco = document.createElement('iframe');
    marco.setAttribute('aria-hidden', 'true');
    marco.tabIndex = -1;
    Object.assign(marco.style, { ...FUERA_DE_VISTA, width: '320px', height: '180px', border: '0' });
    let reloj = null;
    const termina = (s) => {
      clearTimeout(reloj);
      window.removeEventListener('message', alMensaje);
      marco.remove();
      listo(Number.isFinite(s) && s > 0 ? s : null);
    };
    const alMensaje = (e) => {
      if (e.source !== marco.contentWindow) return;
      if (e.data?.tlVideo === 'duracion') termina(Number(e.data.s));
      if (e.data?.tlVideo === 'error') termina(null);
    };
    window.addEventListener('message', alMensaje);
    reloj = setTimeout(() => termina(null), espera);
    marco.src = src;
    document.body.appendChild(marco);
  });
}

/**
 * Los segundos que ve el atleta de este video, o `null` si no se puede saber.
 * `url`: un archivo nuestro (`video_url`). `liga`: una dirección de red (`video_link`). `inicio`/`fin`: el recorte (solo en archivos nuestros).
 */
export async function leeDuracionDelVideo({ url, liga, inicio = null, fin = null, espera = ESPERA } = {}) {
  if (typeof document === 'undefined') return null;
  if (url) {
    const total = await deUnArchivo(url, espera);
    return total ? Math.round(duracionDelTramo({ total, inicio, fin })) : null;
  }
  const deRed = ligaExterna(liga);
  if (!deRed?.embed) return null;
  const total = await deUnaLiga(deRed, espera);
  return total ? Math.round(total) : null;
}
