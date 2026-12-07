/* QUE EL VIDEO DE YOUTUBE ESTÉ LISTO ANTES (7 dic 2026). Al abrir el entreno se calienta la caché del primer ejercicio con YouTube y del siguiente:
   la página del puente y el reproductor de YouTube, con la MISMA dirección que luego se pone en el marco (si no, la caché no sirve).
   `ligasParaCalentar` es lo puro; la dirección del reproductor tiene que coincidir con la que arma el puente (`reproductorDe`). */
import assert from 'node:assert/strict';
import { ligasParaCalentar, reproductorDeYoutube } from '../src/lib/calientaVideos.js';
import { reproductorDe } from '../public/reproductor/puente.js';
import { ligaExterna } from '../src/lib/ligas.js';

const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const SHORT = 'https://youtube.com/shorts/abcDEF12345';
const TIKTOK = 'https://www.tiktok.com/@a/video/7234567890123456789';
const PROPIO = 'https://videos.traininglabapp.com/x.mp4';

const l = ligasParaCalentar([YT, PROPIO, TIKTOK, SHORT, YT, null, ''], { origen: 'https://app.traininglabapp.com', enApp: true });
assert.equal(l.length, 2, 'solo YouTube, sin repetir; ni los propios ni TikTok');
assert.equal(l[0].puente, `https://app.traininglabapp.com/reproductor/?de=YouTube&e=${encodeURIComponent('https://www.youtube.com/embed/dQw4w9WgXcQ')}`, 'la misma dirección que pone el marco (sin auto ni t)');
// El reproductor: idéntico al que arma el puente en el marco (enablejsapi, playsinline, rel, origin), sin autoplay.
const liga = ligaExterna(YT);
assert.equal(l[0].reproductor, reproductorDe('YouTube', liga.embed, 'https://app.traininglabapp.com'));
assert.equal(reproductorDeYoutube(liga.embed, 'https://x.test'), reproductorDe('YouTube', liga.embed, 'https://x.test'));
assert.ok(!l[0].reproductor.includes('autoplay'), 'sin autoplay');
// En la web, el puente es del mismo sitio.
const w = ligasParaCalentar([YT], { origen: 'http://localhost:5173', enApp: false });
assert.ok(w[0].puente.startsWith('/reproductor/?de=YouTube'));
assert.equal(w[0].reproductor, reproductorDe('YouTube', liga.embed, 'http://localhost:5173'));
assert.deepEqual(ligasParaCalentar([], { origen: 'x', enApp: false }), []);

console.log('prueba-calienta-videos: todo bien');
