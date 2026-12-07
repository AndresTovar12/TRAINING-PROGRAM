/* QUE EL VIDEO DE YOUTUBE ESTÉ LISTO ANTES (7 dic 2026). Un marco (iframe) se recarga si se mueve de lugar, así que no sirve montar escondido el del
   siguiente ejercicio. Lo que sí sirve: al abrir el entreno, abrir ya la conexión con YouTube y bajar una vez la página del puente y el reproductor del
   primer ejercicio con YouTube y del siguiente, con la MISMA dirección que luego pone el marco (si no, la caché no sirve).
   Lo puro (`ligasParaCalentar`, `direccionDelPuente`, `reproductorDeYoutube`) se prueba en `scripts/prueba-calienta-videos.mjs`.
   Sin confirmar en el iPhone: que el marco reuse lo bajado (depende de la caché del web view). */
import { ligaExterna } from './ligas.js';

/** La página del puente (`public/reproductor/`) para una liga. `sitio`: la dirección completa en la app; '' en la web (mismo sitio). */
export function direccionDelPuente(liga, { sitio = '', arranca = false, desde = 0 } = {}) {
  if (!liga?.embed) return null;
  const seg = Math.floor(desde || 0);
  return `${sitio}/reproductor/?de=${encodeURIComponent(liga.de)}&e=${encodeURIComponent(liga.embed)}${arranca ? '&auto=1' : ''}${seg > 0 ? `&t=${seg}` : ''}`;
}

/** El reproductor de YouTube tal como lo arma el puente (`reproductorDe` en `public/reproductor/puente.js`), sin autoplay ni segundo. */
export function reproductorDeYoutube(embed, origen) {
  const u = new URL(embed);
  u.searchParams.set('enablejsapi', '1');
  u.searchParams.set('playsinline', '1');
  u.searchParams.set('rel', '0');
  u.searchParams.set('origin', origen);
  return u.toString();
}

/** De una lista de ligas, las de YouTube (sin repetir): `[{ puente, reproductor }]`. `origen`: el del puente (el sitio en la app; el propio en la web). */
export function ligasParaCalentar(urls, { origen, enApp }) {
  const vistas = new Set();
  const salida = [];
  (urls ?? []).forEach((url) => {
    const liga = url ? ligaExterna(url) : null;
    if (!liga || liga.de !== 'YouTube' || !liga.embed || vistas.has(liga.embed)) return;
    vistas.add(liga.embed);
    salida.push({ puente: direccionDelPuente(liga, { sitio: enApp ? origen : '' }), reproductor: reproductorDeYoutube(liga.embed, origen) });
  });
  return salida;
}

const calentadas = new Set();
let conectado = false;
function conecta(hosts) {
  if (conectado || typeof document === 'undefined') return;
  conectado = true;
  hosts.forEach((href) => {
    const l = document.createElement('link');
    l.rel = 'preconnect';
    l.href = href;
    l.crossOrigin = '';
    document.head.appendChild(l);
  });
}

/** Calienta la caché para estas ligas (una vez cada una). `puedeAdelantar`: `redPermiteAdelantar()`; con datos caros no se baja nada. */
export function calientaVideos(urls, { origen, enApp, puedeAdelantar }) {
  if (!puedeAdelantar) return;
  const lista = ligasParaCalentar(urls, { origen, enApp });
  if (!lista.length) return;
  conecta(['https://www.youtube.com', 'https://i.ytimg.com', ...(enApp ? [origen] : [])]);
  lista.forEach(({ puente, reproductor }) => {
    if (calentadas.has(reproductor)) return;
    calentadas.add(reproductor);
    // `no-cors`: no se lee nada; solo deja la respuesta en la caché. Si falla, no pasa nada.
    [puente, enApp ? `${origen}/reproductor/puente.js` : '/reproductor/puente.js', reproductor].forEach((u) => {
      try { fetch(u, { mode: 'no-cors', credentials: 'include' }).catch(() => {}); } catch { /* sin red */ }
    });
  });
}
