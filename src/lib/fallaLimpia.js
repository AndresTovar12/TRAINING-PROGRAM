/* UNA FALLA, SIN DATOS DE LA PERSONA (24 dic 2026, encargo «el entreno nunca se traba», punto 8). Puro. Lo usa `fallasDeLaApp.js`; lo prueba `scripts/prueba-fallas-de-la-app.mjs`.

   Regla: se guarda QUÉ falló y EN QUÉ PARTE del código, nunca lo que alguien escribió. Un mensaje de error puede traer un trozo de un dato (el nombre de un ejercicio, una nota):
     · de un error del propio motor (TypeError, RangeError…) se guarda el mensaje, sin nada de lo que venga entre comillas, sin correos, links, números largos ni con decimales;
     · de cualquier otro error (los que arma la app o el servidor), solo su tipo y su código. El lugar del código (archivo:línea:columna) dice cuál fue. */

const DEL_MOTOR = new Set(['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'EvalError', 'URIError', 'SecurityError', 'QuotaExceededError', 'NotAllowedError', 'NotFoundError', 'AbortError', 'InvalidStateError']);
const PIEZA_NUEVA = /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i;
const TIPOS = new Set(['pantalla', 'entreno', 'codigo', 'promesa', 'aviso']);
export const TOPE_POR_SESION = 20;
export const TOPE_DE_LA_MISMA = 3;

/** Quita de un mensaje todo lo que podría ser un dato. */
export function sinDatos(texto) {
  return String(texto ?? '')
    // Lo que el motor cita del CÓDIGO (Safari: «evaluating 'a.b.c'») sí sirve y no es un dato; solo si son nombres de código.
    .replace(/\(evaluating '([\w$.()[\]]{1,80})'\)/g, (_, c) => `(evaluating <${c.replace(/[()[\]]/g, '')}>)`)
    .replace(/https?:\/\/\S+/gi, '…').replace(/[^\s@]+@[^\s@]+/g, '…')
    .replace(/"[^"]*"?|'[^']*'?|`[^`]*`?|«[^»]*»?|“[^”]*”?|‘[^’]*’?/g, '…')
    .replace(/-?\d+[.,]\d+/g, '#').replace(/\d{4,}/g, '#')
    .replace(/\s+/g, ' ').trim().slice(0, 300);
}

/** Dónde falló: los primeros lugares del código, «archivo:línea:columna», sin la dirección. */
export function lugaresDelCodigo(stack) {
  const lugares = [...String(stack ?? '').matchAll(/([\w.-]+\.(?:m?js|jsx|ts|tsx))(?:\?[^:\s)]*)?:(\d+):(\d+)/g)].map((m) => `${m[1]}:${m[2]}:${m[3]}`);
  return [...new Set(lugares)].slice(0, 6).join(' < ').slice(0, 400) || null;
}

/** Qué falló, en una línea. */
export function queFallo(error) {
  const nombre = /^[A-Za-z]{1,40}$/.test(error?.name ?? '') ? error.name : 'Error';
  const mensaje = String(error?.message ?? (typeof error === 'string' ? error : ''));
  const react = /Minified React error #\d+/.exec(mensaje);
  if (react) return react[0];
  if (PIEZA_NUEVA.test(mensaje)) return 'No cargó una pieza de la app';
  if (DEL_MOTOR.has(nombre)) return `${nombre}: ${sinDatos(mensaje)}`.slice(0, 300);
  const codigo = /^[A-Za-z0-9_-]{1,30}$/.test(String(error?.code ?? '')) ? String(error.code) : null;
  return codigo ? `${nombre} (${codigo})` : nombre;
}

/** La pantalla, solo si es un nombre de la app («home», «entreno»); nunca un texto libre. */
export const pantallaLimpia = (p) => (/^[a-z][a-z_-]{0,29}$/i.test(String(p ?? '')) ? String(p) : null);

/** La falla lista para guardar, o `null`. `error` para un error; `que` para un aviso (texto fijo de la app). */
export function fallaLimpia({ tipo, error = null, que = null, pantalla = null }) {
  if (!TIPOS.has(tipo)) return null;
  return {
    tipo, que: error ? queFallo(error) : sinDatos(que), donde: error ? lugaresDelCodigo(error?.stack) : null, pantalla: pantallaLimpia(pantalla),
  };
}

/** El tope por sesión: 20 en total y 3 de la misma (una que falla en cada dibujo no llena el registro). `cuenta`: un `Map` que se va llenando. */
export function cabeOtra(cuenta, falla) {
  const total = [...cuenta.values()].reduce((a, b) => a + b, 0);
  const llave = `${falla.tipo}|${falla.que}|${falla.donde ?? ''}`;
  const iguales = cuenta.get(llave) ?? 0;
  if (total >= TOPE_POR_SESION || iguales >= TOPE_DE_LA_MISMA) return false;
  cuenta.set(llave, iguales + 1);
  return true;
}
