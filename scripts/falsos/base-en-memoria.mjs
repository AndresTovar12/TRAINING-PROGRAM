/* UN SUPABASE EN MEMORIA para las pruebas de navegador (27 dic 2026): tablas y funciones que la app pide, sin tocar la base real ni necesitar contraseñas.

   `baseEnMemoria({ url, origen, tablas, funciones, cuentas })` devuelve `{ tablas, estados, llegadas, atiende, sesionDe, llaveDeSesion }`. `atiende(route)` va en
   `contexto.route(`${url}/**`, atiende)`. Entiende de PostgREST lo que usa la app: filtros eq/neq/in/is/gt/gte/lt/lte/not.is, order, limit, `single`, conteos (HEAD), insertar,
   cambiar y borrar. `ve[tabla](fila, uid)`: qué filas lee esa cuenta (como la política de la base). Los permisos de verdad (RLS) NO se prueban aquí: eso lo hacen `prueba-modo-atleta-base.mjs` y `prueba-seguridad-base.mjs`, con una base de verdad. */
import { randomUUID } from 'node:crypto';
import { aplicarParche } from '../../src/lib/estadoPorPartes.js';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const NO_FILTRAN = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and']);

export function baseEnMemoria({ url, origen, tablas = {}, funciones = {}, cuentas = {}, ve = {}, servidor = {} }) {
  const estados = {};
  const llegadas = []; // { que: 'POST plans' | 'rpc mezclar_mi_estado', uid, cuerpo }
  const usuarioDe = (uid) => ({ id: uid, aud: 'authenticated', role: 'authenticated', email: `${cuentas[uid]?.nombre ?? cuentas[uid]}@sin-correo.traininglabapp.com`, app_metadata: { provider: 'email' }, user_metadata: {}, created_at: cuentas[uid]?.creada ?? '2026-10-01T00:00:00Z' }); // `cuentas`: { uid: 'usuario' } o { uid: { nombre, creada } }
  const sesionDe = (uid) => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, role: 'authenticated', aud: 'authenticated', exp })}.firma`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `refresco-${uid}`, user: usuarioDe(uid) };
  };
  const quienPide = (req) => {
    try { return JSON.parse(Buffer.from((req.headers().authorization ?? '').replace(/^Bearer /, '').split('.')[1], 'base64url').toString()).sub ?? null; } catch { return null; }
  };
  const CORS = { 'access-control-allow-origin': origen, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' };
  const responde = (route, status, cuerpo, extra = {}) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json', ...extra }, body: cuerpo === undefined ? '' : JSON.stringify(cuerpo) });

  const valor = (v) => (v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v);
  const igual = (a, b) => (b === null ? (a ?? null) === null : String(a) === String(b));
  const lista = (t) => t.replace(/^\(|\)$/g, '').split(',').map((x) => valor(x.replace(/^"|"$/g, '')));
  const pasa = (fila, k, f) => {
    if (f.startsWith('not.')) return !pasa(fila, k, f.slice(4));
    const i = f.indexOf('.'); const op = f.slice(0, i); const v = f.slice(i + 1);
    const x = fila[k];
    if (op === 'eq' || op === 'is') return igual(x, valor(v));
    if (op === 'neq') return !igual(x, valor(v));
    if (op === 'in') return lista(v).some((y) => igual(x, y));
    if (op === 'gt') return x > v; if (op === 'gte') return x >= v; if (op === 'lt') return x < v; if (op === 'lte') return x <= v;
    return true;
  };
  const filtra = (filas, u) => filas.filter((fila) => [...u.searchParams].every(([k, f]) => NO_FILTRAN.has(k) || k.includes('.') || pasa(fila, k, f)));
  const acomoda = (filas, u) => {
    const orden = u.searchParams.get('order');
    let r = [...filas];
    if (orden) { const [col, dir] = orden.split(',')[0].split('.'); r.sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
    const tope = Number(u.searchParams.get('limit'));
    return tope ? r.slice(0, tope) : r;
  };

  async function atiende(route) {
    const req = route.request();
    const u = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const uid = quienPide(req);
    let cuerpo = null;
    try { cuerpo = req.postData() ? JSON.parse(req.postData()) : null; } catch { cuerpo = null; }
    const uno = (req.headers().accept ?? '').includes('vnd.pgrst.object');
    if (u.pathname === '/auth/v1/token') return responde(route, 200, sesionDe(String(cuerpo?.refresh_token ?? '').replace('refresco-', '')));
    if (u.pathname === '/auth/v1/user') return uid ? responde(route, 200, usuarioDe(uid)) : responde(route, 401, { msg: 'sin sesión' });
    if (u.pathname.startsWith('/auth/')) return responde(route, 204);
    if (u.pathname.startsWith('/functions/')) return responde(route, 200, servidor[u.pathname.split('/').pop()]?.(cuerpo ?? {}, uid) ?? {});
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = u.pathname.slice('/rest/v1/rpc/'.length);
      llegadas.push({ que: `rpc ${fn}`, uid, cuerpo });
      if (fn === 'mezclar_mi_estado') {
        if (cuerpo.p_usuario !== uid) return responde(route, 400, { code: 'P0001', message: 'La sesión cambió de cuenta: no se guardó' });
        estados[uid] = aplicarParche(estados[uid] ?? {}, cuerpo.p_cambios);
        return responde(route, 204);
      }
      if (funciones[fn]) {
        try { return responde(route, 200, await funciones[fn](cuerpo ?? {}, uid)); } catch (e) { return responde(route, 400, { code: 'P0001', message: e.message }); }
      }
      return responde(route, 200, []);
    }
    if (!u.pathname.startsWith('/rest/v1/')) return responde(route, 404, {});
    const tabla = u.pathname.slice('/rest/v1/'.length);
    if (tabla === 'user_app_state') {
      const id = (u.searchParams.get('user_id') ?? '').replace('eq.', '');
      const fila = { user_id: id, data: estados[id] ?? {}, updated_at: new Date().toISOString() };
      return responde(route, 200, uno ? fila : [fila]);
    }
    const filas = (tablas[tabla] ??= []);
    if (req.method() !== 'GET' && req.method() !== 'HEAD') llegadas.push({ que: `${req.method()} ${tabla}`, uid, cuerpo });
    let salen;
    if (req.method() === 'POST') {
      const ahora = new Date().toISOString();
      salen = (Array.isArray(cuerpo) ? cuerpo : [cuerpo]).map((f) => ({ id: randomUUID(), created_at: ahora, updated_at: ahora, ...f }));
      filas.push(...salen);
    } else if (req.method() === 'PATCH') {
      salen = filtra(filas, u);
      salen.forEach((f) => Object.assign(f, cuerpo, { updated_at: new Date().toISOString() }));
    } else if (req.method() === 'DELETE') {
      salen = filtra(filas, u);
      salen.forEach((f) => filas.splice(filas.indexOf(f), 1));
    } else salen = acomoda(filtra(ve[tabla] ? filas.filter((f) => ve[tabla](f, uid)) : filas, u), u);
    const cuantas = { 'content-range': salen.length ? `0-${salen.length - 1}/${salen.length}` : '*/0' };
    if (req.method() === 'HEAD') return responde(route, 200, undefined, cuantas);
    if (uno && salen.length !== 1) return responde(route, 406, { code: 'PGRST116', details: `The result contains ${salen.length} rows`, message: 'JSON object requested, multiple (or no) rows returned' });
    return responde(route, req.method() === 'POST' ? 201 : 200, uno ? salen[0] : salen, cuantas);
  }
  return { tablas, estados, llegadas, atiende, sesionDe, llaveDeSesion: `sb-${new URL(url).hostname.split('.')[0]}-auth-token` };
}
