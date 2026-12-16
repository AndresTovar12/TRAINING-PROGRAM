/* EL ARRANQUE DE LA APP DE IPHONE, EN EL MOTOR DEL IPHONE (2 nov 2026). El build 74 se quedaba en «Cargando tu perfil…» para siempre después de entrar.

   Corre la app de verdad (Vite en modo desarrollo) en WebKit con el perfil de un iPhone 13 y un puente nativo FALSO puesto como lo pone la app de la App Store
   (`window.webkit.messageHandlers.bridge` y `window.Capacitor` con sus `PluginHeaders`): `@capacitor/core` se cree en iPhone y Capacitor Preferences pasa por
   ese puente, igual que en el teléfono. SIN `__tlPruebaSinConexion`: la copia y la cola usan Preferences, no el `localStorage`. La «base» es un Supabase
   FALSO dentro de esta prueba (no toca la base real ni necesita contraseñas) y la sesión ya viene guardada, como después de entrar.

   Lo que recorre:
     1. Preferences contesta (como en el iPhone): entra sin esperar ningún tope, lee la copia del perfil en el teléfono y la deja escrita.
     2. Preferences no contesta nunca: a los 3 s se sigue sin copia y entra igual.
     3. Ni Preferences ni el servidor contestan: a los 15 s «Cargando tu perfil…» ofrece «Reintentar» y «Salir», y «Salir» saca de la cuenta.
     4. La pantalla azul del arranque (`src/lib/cargaDeArranque.js`, 14 dic 2026): el iPhone quita su imagen con la azul ya pintada, la azul se encoge en la
        tarjeta de hoy y se va; sin tarjeta se desvanece, y con «reducir movimiento» no se mueve. Con las animaciones en pausa (FALLA 2, 16 dic 2026): a los
        0 ms la pantalla es la de antes de salir y a los 820 ms la tarjeta se ve igual que sin la capa.

   Uso: node scripts/prueba-arranque-iphone.mjs   (levanta Vite en el puerto 5197 y lo apaga al final; pesado: no correr con otra prueba a la vez) */
import { webkit, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const PUERTO = 5197;
const BASE = `http://localhost:${PUERTO}`;
const CAPTURAS = process.env.CAPTURAS || '/tmp/prueba-arranque-iphone';
mkdirSync(CAPTURAS, { recursive: true });
const env = Object.fromEntries(readFileSync('.env', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const SUPABASE = env.VITE_SUPABASE_URL;
const LLAVE_SESION = `sb-${new URL(SUPABASE).hostname.split('.')[0]}-auth-token`;

let pasos = 0;
const paso = (t) => { pasos += 1; console.log(`  ✓ ${t}`); };
const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });

/* ---------------- El Supabase falso ---------------- */
const ANA = '00000000-0000-4000-8000-0000000000a1';
const COACH = '00000000-0000-4000-8000-0000000000c3';
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const PLAN = {
  id: `plan-${ANA}`, user_id: ANA, profesional_id: null, status: 'active', title: 'Rutina de prueba', created_at: '2026-10-01T00:00:00Z', created_by: COACH,
  data: { kind: 'weekly', estructura: 'rutina', phases: [{ id: 'f1', name: 'Rutina', weekData: [{ num: 1, days: DIAS.map((day) => ({ day, name: 'Fuerza del arranque', cat: 'gym', exercises: [{ name: 'Sentadilla', sets: '3', reps: '5' }] })) }] }] },
};
const PERFIL = {
  id: ANA, username: 'ana', full_name: 'Ana', role: 'user', coach_id: COACH, is_active: true, perfil_completo: true, inicio_paso: null,
  unidad_peso: 'kg', genero: 'm', is_owner: false, avatar_url: null, created_at: '2026-10-01T00:00:00Z',
};
const USUARIO = { id: ANA, aud: 'authenticated', role: 'authenticated', email: 'ana@sin-correo.traininglabapp.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-10-01T00:00:00Z' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sesion = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ANA, role: 'authenticated', aud: 'authenticated', exp })}.firma`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `refresco-${ANA}`, user: USUARIO };
};

const CORS = { 'access-control-allow-origin': BASE, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range, content-profile, x-supabase-api-version' };
const responde = (route, status, cuerpo, extra = {}) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json', ...extra }, body: cuerpo === undefined ? '' : JSON.stringify(cuerpo) });
const quiereUno = (req) => (req.headers().accept ?? '').includes('vnd.pgrst.object');

/** `perfilCuelga`: la petición del perfil nunca contesta (sin respuesta, no «sin señal»: así se ve el tope de 15 s y no los 3 reintentos). */
function servidor({ perfilCuelga = false } = {}) {
  const s = { pedidosDelPerfil: [] };
  s.atiende = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const ruta = url.pathname;
    if (ruta === '/auth/v1/token') return responde(route, 200, sesion());
    if (ruta === '/auth/v1/logout') return responde(route, 204);
    if (ruta === '/auth/v1/user') return responde(route, 200, USUARIO);
    if (ruta === '/rest/v1/profiles' && (url.searchParams.get('id') ?? '') === `eq.${ANA}`) {
      s.pedidosDelPerfil.push(Date.now());
      if (perfilCuelga) return undefined; // nunca contesta
      return responde(route, 200, quiereUno(req) ? PERFIL : [PERFIL]);
    }
    if (ruta === '/rest/v1/plans') return responde(route, 200, url.searchParams.get('status') === 'eq.active' ? [PLAN] : []);
    if (ruta === '/rest/v1/user_app_state') return responde(route, 200, quiereUno(req) ? { data: {} } : [{ data: {} }]);
    if (ruta === '/rest/v1/rpc/master_id') return responde(route, 200, COACH);
    if (ruta.startsWith('/rest/v1/')) {
      if (req.method() === 'HEAD') return responde(route, 200, undefined, { 'content-range': '*/0' });
      return responde(route, 200, quiereUno(req) ? null : []);
    }
    if (ruta.startsWith('/functions/v1/')) return responde(route, 200, {});
    return responde(route, 404, {});
  };
  return s;
}

/* ---------------- El puente nativo falso ---------------- */
/* Lo que pone el envoltorio de iOS: la plataforma (`messageHandlers.bridge`), los plugins con sus métodos (los de cada `*Plugin.swift`) y `nativePromise`.
   `preferencias`: 'contesta' (UserDefaults en memoria) o 'cuelga' (ninguna llamada a Preferences contesta nunca). `window.__nativo` anota cada llamada. */
const PUENTE = ({ preferencias, llave, s }) => {
  window.localStorage.setItem(llave, JSON.stringify(s));
  window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
  const metodos = (nombres) => [...nombres.map((name) => ({ name, rtype: 'promise' })), { name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'promise' }, { name: 'removeAllListeners', rtype: 'promise' }];
  const n = { llamadas: [], defaults: {} };
  window.__nativo = n;
  window.Capacitor = {
    PluginHeaders: [
      { name: 'Preferences', methods: metodos(['configure', 'get', 'set', 'remove', 'keys', 'clear', 'migrate', 'removeOld']) },
      { name: 'App', methods: metodos(['getState', 'getInfo', 'getLaunchUrl', 'exitApp', 'minimizeApp']) },
      { name: 'StatusBar', methods: metodos(['setStyle', 'setBackgroundColor', 'show', 'hide', 'getInfo', 'setOverlaysWebView']) },
      { name: 'Keyboard', methods: metodos(['show', 'hide', 'setAccessoryBarVisible', 'setScroll', 'setStyle', 'setResizeMode', 'getResizeMode']) },
      { name: 'SplashScreen', methods: metodos(['show', 'hide']) },
      { name: 'ImagenDeArranque', methods: metodos(['quita']) },
      { name: 'EntrenoWatch', methods: metodos(['estado', 'envia', 'termina', 'mandaPlan', 'pendientes', 'confirma', 'avisaSubido']) },
      { name: 'NativeMap', methods: metodos(['dispatchMapEvent']) }, // el código del mapa se baja al abrir y se pone a escuchar
    ],
    nativeCallback() { return Promise.resolve(`cb${n.llamadas.length}`); },
    nativePromise(plugin, metodo, o = {}) {
      if (plugin === 'ImagenDeArranque' && metodo === 'quita') (window.__hides ??= []).push({ o, capa: !!document.getElementById('carga-azul'), letra: document.fonts.check("800 54px 'Bricolage Grotesque'") });
      n.llamadas.push({ q: `${plugin}.${metodo}`, clave: o?.key ?? null, valor: o?.value ?? null });
      if (plugin === 'Preferences') {
        console.log(`[puente] ${plugin}.${metodo} ${o?.key ?? ''}`);
        if (preferencias === 'cuelga') return new Promise(() => {});
        if (metodo === 'get') return Promise.resolve({ value: n.defaults[o.key] ?? null });
        if (metodo === 'set') { n.defaults[o.key] = o.value; return Promise.resolve({}); }
        if (metodo === 'remove') { delete n.defaults[o.key]; return Promise.resolve({}); }
        if (metodo === 'keys') return Promise.resolve({ keys: Object.keys(n.defaults) });
        return Promise.resolve({});
      }
      if (plugin === 'EntrenoWatch') {
        if (metodo === 'estado') return Promise.resolve({ emparejado: false, instalada: false, alcanzable: false });
        if (metodo === 'pendientes') return Promise.resolve({ resultados: [] });
        if (metodo === 'mandaPlan') return Promise.resolve({ enviado: false });
      }
      if (plugin === 'App' && metodo === 'getState') return Promise.resolve({ isActive: true });
      return Promise.resolve({});
    },
  };
};

/* Anota, cuadro por cuadro, cómo va la pantalla azul y dónde está la tarjeta de hoy. */
const MIRA_LA_CAPA = () => {
  window.__capa = [];
  const mira = () => {
    const el = document.getElementById('carga-azul');
    if (el) {
      const e = getComputedStyle(el); const r = document.querySelector('[data-carga-destino]')?.getBoundingClientRect();
      const caja = el.querySelector(':scope > div:not([data-carga-letras])')?.getBoundingClientRect();
      const lados = (x) => (x ? [x.left, x.top, x.right, x.bottom] : null);
      window.__capa.push({ t: performance.now(), clip: e.clipPath, ancho: el.getBoundingClientRect().width, op: Number(e.opacity), escala: e.transform, tarjeta: lados(r), caja: lados(caja) });
    } else if (window.__capa.length) { window.__seFue ??= performance.now(); return; }
    requestAnimationFrame(mira);
  };
  requestAnimationFrame(mira);
};

/* ---------------- Vite y WebKit ---------------- */
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PUERTO), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
const cierraVite = () => { try { vite.kill(); } catch { /* ya */ } };
process.on('exit', cierraVite);
await new Promise((listo, falla) => {
  vite.stdout.on('data', (d) => { if (String(d).includes('Local:')) listo(); });
  vite.stderr.on('data', (d) => { if (String(d).includes('already in use')) falla(new Error(`El puerto ${PUERTO} está ocupado`)); });
  vite.on('exit', (c) => falla(new Error(`Vite se cerró (${c})`)));
});
const navegador = await webkit.launch();

/** Abre la app con la sesión ya guardada. Devuelve la página, el servidor falso y la línea de tiempo de la consola (ms desde que se abrió). */
async function abre({ preferencias, perfilCuelga = false, reducido = false, antes = null }) {
  const srv = servidor({ perfilCuelga });
  const contexto = await navegador.newContext({ ...devices['iPhone 13'], locale: 'es-MX', timezoneId: 'America/Mexico_City', serviceWorkers: 'block', reducedMotion: reducido ? 'reduce' : 'no-preference' });
  await contexto.route(`${SUPABASE}/**`, srv.atiende);
  // Nada de afuera (fuentes, videos, el canal en vivo de Supabase): la prueba no depende de internet de verdad.
  await contexto.route(/^https?:\/\/(?!localhost)/, (r) => (r.request().url().startsWith(SUPABASE) ? r.fallback() : r.abort()));
  await contexto.routeWebSocket(/^wss?:\/\/(?!localhost)/, (ws) => ws.close());
  await contexto.addInitScript(PUENTE, { preferencias, llave: LLAVE_SESION, s: sesion() });
  await contexto.addInitScript(MIRA_LA_CAPA);
  if (antes) await contexto.addInitScript(antes);
  const pagina = await contexto.newPage();
  const linea = [];
  const inicio = Date.now();
  pagina.on('console', (m) => linea.push({ t: Date.now() - inicio, texto: `${m.type()}: ${m.text().slice(0, 160)}` }));
  pagina.on('pageerror', (e) => linea.push({ t: Date.now() - inicio, texto: `pageerror: ${String(e?.message ?? e).slice(0, 160)}` }));
  await pagina.goto(BASE, { waitUntil: 'load' }).catch(() => {});
  return { contexto, pagina, srv, linea, inicio };
}
const texto = (pagina) => pagina.evaluate(() => document.body.innerText).catch(() => '');
let fallidas = 0;
async function esperaTexto(abierta, re, ms) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (re.test(await texto(abierta.pagina))) return Date.now() - abierta.inicio;
    await espera(200);
  }
  fallidas += 1;
  await abierta.pagina.screenshot({ path: `${CAPTURAS}/falla-${fallidas}.png` }).catch(() => {});
  console.log(`  (no salió ${re} en ${ms} ms; la pantalla decía: ${(await texto(abierta.pagina)).replace(/\s+/g, ' ').slice(0, 200)})`);
  console.log('  Lo que pasó en la consola (ms desde que se abrió):');
  for (const l of abierta.linea.filter((x) => !/\[vite\]|Download the React DevTools/.test(x.texto))) console.log(`    ${String(l.t).padStart(6)}  ${l.texto}`);
  return null;
}
const llamadas = (abierta) => abierta.pagina.evaluate(() => window.__nativo.llamadas);
// Cuándo pasó algo en la consola (ms desde que se abrió). Los tiempos se miden desde que la app le pide al teléfono la copia del perfil: antes de eso
// Vite todavía está armando la app (la primera vez tarda varios segundos) y eso no es del arranque.
const cuando = (abierta, re) => abierta.linea.find((l) => re.test(l.texto))?.t ?? null;
const LEE_LA_COPIA = /\[puente\] Preferences\.get tl:perfil:/;
const ENTRO = /Fuerza del arranque/;

let fallo = null;
try {
  console.log('1. Preferences contesta (como en el iPhone)');
  {
    const a = await abre({ preferencias: 'contesta' });
    const t = await esperaTexto(a, ENTRO, 30000);
    assert.ok(t != null, 'se quedó en «Cargando tu perfil…»: alguna promesa del arranque no contestó');
    const lee = cuando(a, LEE_LA_COPIA);
    assert.ok(lee != null, 'nunca le pidió al teléfono la copia del perfil (Preferences.get no llegó al nativo)');
    const pide = a.srv.pedidosDelPerfil[0] - a.inicio;
    assert.ok(pide - lee < 1500, `pidió el perfil ${pide - lee} ms después de leer la copia: esperó el tope de 3 s porque Preferences no contestó`);
    paso(`lee la copia del perfil en el teléfono y ${pide - lee} ms después pide el perfil, sin esperar ningún tope; entra ${t - lee} ms después`);
    await espera(800);
    const escrita = (await llamadas(a)).find((x) => x.q === 'Preferences.set' && x.clave === `tl:perfil:${ANA}`);
    assert.ok(escrita && JSON.parse(escrita.valor).id === ANA, 'la copia del perfil no quedó escrita en el teléfono');
    paso('deja la copia del perfil escrita en el teléfono (Preferences.set)');
    await a.contexto.close();
  }

  console.log('2. Preferences no contesta nunca');
  {
    const a = await abre({ preferencias: 'cuelga' });
    const t = await esperaTexto(a, ENTRO, 30000);
    assert.ok(t != null, 'con Preferences mudo se quedó en «Cargando tu perfil…»');
    const lee = cuando(a, LEE_LA_COPIA);
    const pide = a.srv.pedidosDelPerfil[0] - a.inicio;
    assert.ok(pide - lee >= 2800 && pide - lee < 4500, `pidió el perfil ${pide - lee} ms después de leer la copia (debía ser a los 3 s)`);
    paso(`a los ${pide - lee} ms se sigue sin la copia y se pide el perfil al servidor; entra ${t - lee} ms después`);
    await a.contexto.close();
  }

  console.log('3. Ni Preferences ni el servidor contestan');
  {
    const a = await abre({ preferencias: 'cuelga', perfilCuelga: true });
    const BOTONES = /Reintentar[\s\S]*Salir/;
    assert.ok(await esperaTexto(a, /Cargando tu perfil/, 30000) != null, 'no salió «Cargando tu perfil…»');
    const lee = cuando(a, LEE_LA_COPIA);
    assert.ok(lee != null, 'nunca le pidió al teléfono la copia del perfil');
    assert.equal(await a.pagina.evaluate(() => [document.querySelector('[data-carga-texto]')?.textContent, performance.now() > 4000].join()), 'Cargando tu perfil…,true', 'el letrero debía salir a los 4 s, debajo de la marca');
    await espera(400);
    await a.pagina.screenshot({ path: `${CAPTURAS}/carga-con-letrero.png` });
    await espera(Math.max(0, a.inicio + lee + 13500 - Date.now()));
    assert.ok(!BOTONES.test(await texto(a.pagina)), 'los botones salieron antes de los 15 s');
    const t = await esperaTexto(a, BOTONES, 6000);
    assert.ok(t != null, 'a los 15 s no ofreció «Reintentar» ni «Salir»');
    assert.ok(t - lee >= 14500 && t - lee < 17500, `los botones salieron a los ${t - lee} ms (debía ser a los 15 s)`);
    paso(`a los ${t - lee} ms la pantalla de carga ofrece «Reintentar» y «Salir»`);
    await a.pagina.getByRole('button', { name: 'Salir' }).click();
    const fin = Date.now() + 8000;
    let fuera = false;
    while (Date.now() < fin && !fuera) {
      fuera = await a.pagina.evaluate((llave) => !window.localStorage.getItem(llave), LLAVE_SESION);
      if (!fuera) await espera(200);
    }
    assert.ok(fuera, '«Salir» no quitó la sesión del teléfono');
    // La pantalla azul sale con un fade de 300 ms al aparecer «Reintentar»: se espera a que se quite antes de leer.
    for (let i = 0; i < 20 && await a.pagina.evaluate(() => !!document.getElementById('carga-azul')); i += 1) await espera(100);
    { const tx = await texto(a.pagina); assert.ok(!/Cargando tu perfil|Reintentar/.test(tx), `«Salir» dejó la pantalla de carga: ${tx.replace(/\s+/g, ' ').slice(0, 160)} · capa: ${await a.pagina.evaluate(() => !!document.getElementById('carga-azul'))}`); }
    paso('«Salir» saca de la cuenta aunque Preferences no conteste');
    await a.contexto.close();
  }
  console.log('4. La pantalla azul del arranque');
  const seVa = async (a) => {
    const fin = Date.now() + 30000;
    while (Date.now() < fin && !(await a.pagina.evaluate(() => window.__seFue))) await espera(100);
    await espera(100);
    const r = await a.pagina.evaluate(() => ({
      cuadros: window.__capa, seFue: window.__seFue, hides: window.__hides ?? [], queda: !!document.getElementById('carga-azul'),
      destinos: document.querySelectorAll('[data-carga-destino]').length, ancho: innerWidth, alto: innerHeight,
      toca: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#root') != null,
    }));
    assert.ok(r.seFue && !r.queda, 'la pantalla azul no se fue');
    assert.ok(r.toca, 'algo del arranque quedó tapando los toques');
    return r;
  };
  {
    const a = await abre({ preferencias: 'contesta' });
    const r = await seVa(a);
    assert.ok(r.hides.length >= 1 && r.hides[0].capa && r.hides[0].letra, `el iPhone quitó su imagen sin la azul pintada: ${JSON.stringify(r.hides[0])}`);
    paso('el iPhone quita su imagen de arranque con la azul y su letra ya puestas');
    assert.ok(r.cuadros.every((c) => c.ancho === r.ancho), 'la capa cambió de ancho a media salida: no cae justo en la tarjeta');
    assert.equal(r.destinos, 1, 'debe haber una sola tarjeta marcada');
    assert.ok(r.cuadros.every((c) => c.clip === 'none'), 'se animó clip-path');
    const conCaja = r.cuadros.filter((c) => c.caja);
    const ultimo = conCaja.at(-1);
    assert.ok(ultimo.caja.every((v, i) => Math.abs(v - ultimo.tarjeta[i]) < 0.5), `la caja terminó en ${ultimo.caja} y la tarjeta está en ${ultimo.tarjeta}`);
    paso(`se encoge justo hasta la tarjeta de hoy en ${Math.round(r.seFue - conCaja[0].t)} ms, sin clip-path, y se quita`);
    await a.pagina.screenshot({ path: `${CAPTURAS}/carga-al-final.png` });
    await a.contexto.close();
  }
  {
    // Las animaciones de la capa en pausa: se ponen a mano en 0 y en 820 ms y se compara contra la pantalla sin caja y la tarjeta sin capa.
    const a = await abre({ preferencias: 'contesta', antes: () => {
      const de = Element.prototype.animate; window.__an = [];
      Element.prototype.animate = function (c, o) { const x = de.call(this, c, o); if (this.closest?.('#carga-azul')) { x.pause(); window.__an.push(x); return { finished: new Promise(() => {}) }; } return x; };
      // El tope que la quita aunque la animación no termine: aquí la capa se queda hasta que la prueba la quite.
      const quita = Element.prototype.remove; Element.prototype.remove = function () { if (this.id !== 'carga-azul' || window.__yaSePuede) quita.call(this); };
    } });
    const fin = Date.now() + 30000;
    while (Date.now() < fin && (await a.pagina.evaluate(() => window.__an.length)) < 4) await espera(50);
    const en = async (ms) => { await a.pagina.evaluate((ms) => window.__an.forEach((x) => { x.currentTime = ms; }), ms); await espera(250); return a.pagina.screenshot(); };
    const compara = (x, y, rect) => a.pagina.evaluate(async ([x, y, rect]) => {
      const lee = async (b) => { const i = new Image(); i.src = `data:image/png;base64,${b}`; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; k.getContext('2d').drawImage(i, 0, 0); return k.getContext('2d').getImageData(0, 0, i.width, i.height); };
      const [p, q] = [await lee(x), await lee(y)]; const e = p.width / innerWidth;
      // Sin las orillas (2 pt): ahí el antialias de la esquina varía un poco.
      const [x0, y0, x1, y1] = rect ? [rect[0] + 2, rect[1] + 2, rect[2] - 2, rect[3] - 2].map((v) => Math.round(v * e)) : [0, 0, p.width, p.height];
      let peor = 0; let suma = 0; let n = 0;
      for (let yy = y0; yy < y1; yy += 2) for (let xx = x0; xx < x1; xx += 2) { const i = (yy * p.width + xx) * 4; const d = Math.max(...[0, 1, 2].map((c) => Math.abs(p.data[i + c] - q.data[i + c]))); peor = Math.max(peor, d); suma += d; n += 1; }
      return { peor, promedio: suma / n };
    }, [x.toString('base64'), y.toString('base64'), rect]);
    const al0 = await en(0);
    await a.pagina.evaluate(() => { const c = document.getElementById('carga-azul'); c.style.background = ''; c.querySelector(':scope > div:not([data-carga-letras])').style.visibility = 'hidden'; });
    await espera(250);
    const antes = await a.pagina.screenshot();
    const d0 = await compara(al0, antes, null);
    assert.ok(d0.promedio < 1.5 && d0.peor <= 12, `a los 0 ms la pantalla cambió: ${JSON.stringify(d0)}`);
    await a.pagina.evaluate(() => { const c = document.getElementById('carga-azul'); c.style.background = 'transparent'; c.querySelector(':scope > div:not([data-carga-letras])').style.visibility = ''; });
    const al820 = await en(820);
    const rect = await a.pagina.evaluate(() => { const r = document.querySelector('[data-carga-destino]').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
    await a.pagina.evaluate(() => { window.__an.forEach((x) => x.cancel()); window.__yaSePuede = true; document.getElementById('carga-azul').remove(); });
    await espera(250);
    const sinCapa = await a.pagina.screenshot();
    const d820 = await compara(al820, sinCapa, rect);
    // La caja solo trae el fondo de la tarjeta; lo de adentro (nombre, «Empezar») lo tapa. Se compara la orilla derecha (donde Andrés midió 182 contra 146):
    // 14 pt de ancho, sin las esquinas redondas. Ahí la tarjeta no lleva nada encima (su relleno es de 18).
    const fondo = await compara(al820, sinCapa, [rect[2] - 14, rect[1] + 30, rect[2], rect[3] - 30]);
    // WebKit le pone grano a los degradados (±3 por punto): se acepta hasta 6 de 255 en un punto y 1.5 de promedio. En el build 191 la diferencia era de 36.
    assert.ok(fondo.peor <= 6 && fondo.promedio <= 1.5, `a los 820 ms el azul de la caja no es el de la tarjeta: ${JSON.stringify(fondo)}`);
    paso(`en pausa: a los 0 ms igual que antes de salir (promedio ${d0.promedio.toFixed(2)}, peor ${d0.peor}); a los 820 ms el azul es el de la tarjeta (peor ${fondo.peor} de 255, promedio ${fondo.promedio.toFixed(2)})`);
    await a.contexto.close();
  }
  {
    const a = await abre({ preferencias: 'contesta', reducido: true });
    const r = await seVa(a);
    assert.ok(r.cuadros.every((c) => c.clip === 'none' && c.escala === 'none'), 'con «reducir movimiento» se movió');
    paso('con «reducir movimiento» solo se desvanece');
    await a.contexto.close();
  }
  {
    // Sin sesión: la puerta. No hay tarjeta azul.
    const a = await abre({ preferencias: 'contesta', antes: `localStorage.removeItem(${JSON.stringify(LLAVE_SESION)})` });
    const r = await seVa(a);
    assert.ok(r.destinos === 0 && r.cuadros.every((c) => c.clip === 'none') && r.cuadros.some((c) => c.escala !== 'none'), 'sin tarjeta debía desvanecerse');
    paso('sin tarjeta azul (entrar) se desvanece');
    await a.contexto.close();
  }
} catch (e) {
  fallo = e;
} finally {
  await navegador.close();
  cierraVite();
}
if (fallo) {
  console.error(`\n✗ ${fallo.message}`);
  process.exit(1);
}
console.log(`\n✓ ${pasos} pasos del arranque en el motor del iPhone`);
process.exit(0);
