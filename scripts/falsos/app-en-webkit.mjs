/* LA APP DE VERDAD EN WEBKIT CON UN SUPABASE EN MEMORIA (27 dic 2026): lo que comparten `prueba-modo-atleta.mjs` y `prueba-recorridos-en-pantalla.mjs`.

   `await appEnWebkit({ puerto, capturas, base: () => base })` levanta Vite y el navegador. Devuelve:
     abre(uid, { equipo?, compu?, ancho?, alto? })  una sesión abierta en un aparato nuevo → { contexto, p }
     sale(p, /texto/, ms?)  espera a que la pantalla lo diga   ·   boton(p, nombre)   ·   foto(p, nombre)   ·   texto(p)   ·   errores   ·   cierra()
   No toca la base real ni usa contraseñas. */
import { webkit, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

const env = () => Object.fromEntries(readFileSync('.env', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
export const direccionDeSupabase = () => env().VITE_SUPABASE_URL;
export const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const texto = (p) => p.evaluate(() => document.body.innerText);
export const boton = (p, nombre) => p.getByRole('button', { name: nombre }).locator('visible=true').last();

export async function appEnWebkit({ puerto, capturas, base }) {
  const inicio = `http://localhost:${puerto}`;
  const supabase = direccionDeSupabase();
  mkdirSync(capturas, { recursive: true });
  // `SIN_VITE=1`: en ese puerto ya hay un servidor (p. ej. `vite preview` de una compilación), para correr varias partes a la vez sin compilar en cada una.
  const vite = process.env.SIN_VITE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(puerto), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const cierraVite = () => { try { vite?.kill(); } catch { /* ya */ } };
  process.on('exit', cierraVite);
  if (vite) await new Promise((listo, falla) => {
    vite.stdout.on('data', (d) => { if (String(d).includes('Local:')) listo(); });
    vite.stderr.on('data', (d) => { if (String(d).includes('already in use')) falla(new Error(`El puerto ${puerto} está ocupado`)); });
    vite.on('exit', (c) => falla(new Error(`Vite se cerró (${c})`)));
  });
  const navegador = await webkit.launch();
  const errores = [];
  let n = 0;
  const foto = (p, nombre) => p.screenshot({ path: `${capturas}/${String(++n).padStart(2, '0')}-${nombre}.png` });
  return {
    errores, foto,
    async abre(uid, { equipo = 'iPhone 13', compu = false, ancho, alto, ruta = '/', suya = base() } = {}) {
      const contexto = await navegador.newContext({
        ...(compu ? { viewport: { width: 1280, height: 800 } } : devices[equipo]), ...(ancho ? { viewport: { width: ancho, height: alto } } : {}),
        locale: 'es-MX', timezoneId: 'America/Mexico_City', serviceWorkers: 'block',
      });
      await contexto.route(/^https?:\/\/(?!localhost)/, (r) => (r.request().url().startsWith(supabase) ? suya.atiende(r) : r.abort()));
      await contexto.addInitScript(({ llave, s }) => { window.localStorage.setItem(llave, JSON.stringify(s)); }, { llave: suya.llaveDeSesion, s: suya.sesionDe(uid) });
      const p = await contexto.newPage();
      p.setDefaultTimeout(8000);
      // Dos avisos de WebKit que no son errores de la app: una llamada que se quedó a medias al cerrar la página y un tamaño que se vuelve a medir en el cuadro siguiente.
      p.on('pageerror', (e) => {
        const que = `${e?.name ?? ''} ${e?.message ?? e}\n${e?.stack ?? ''}`.trim();
        if (!/due to access control checks|ResizeObserver loop/.test(que)) errores.push(que.slice(0, 600));
      });
      await p.goto(inicio + ruta, { waitUntil: 'load', timeout: 60000 }); // la primera vez Vite compila
      return { contexto, p };
    },
    async sale(p, re, ms = 15000) {
      const fin = Date.now() + ms;
      while (Date.now() < fin) { if (re.test(await texto(p).catch(() => ''))) return; await espera(150); }
      await foto(p, 'FALLA');
      throw new Error(`No salió ${re}. La pantalla decía: ${(await texto(p)).replace(/\s+/g, ' ').slice(0, 600)}`);
    },
    async cierra() { await navegador.close().catch(() => {}); cierraVite(); },
  };
}
