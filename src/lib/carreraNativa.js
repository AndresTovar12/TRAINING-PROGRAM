/* LA CARRERA CON MAPA EN SWIFT, DESDE LA PÁGINA (Entrega 2, 10 dic 2026). Solo en la app de iPhone; en la web nada de esto corre.

   La carrera con mapa ya no vive en la página: la cuenta, el GPS, la pausa automática, la pantalla bloqueada, el reloj y el guardado a medias viven en el iPhone
   (`ios/App/App/CarreraEnVivo.swift`, con el MISMO motor que `lib/pasoDeCarrera.js`, copiado a Swift y comparado en `scripts/prueba-motor-swift.mjs`), y su
   pantalla es nativa. La página:
     · la abre y la cierra (`abreCarreraNativa`, `cierraCarreraNativa`), y le dice cuánto mide su barra de abajo (antes de salir la barra queda a la vista);
     · REFLEJA la carrera (`useCronometroLibre`): el aviso `estado` trae el cronómetro con la forma de siempre y `nativa: true`, para «Entreno en curso»;
     · GUARDA lo que termina: la carrera terminada queda en la BANDEJA del iPhone y aquí se guarda como siempre (`guardaEntrenoLibre`, con su traza) y se
       confirma (`guardaLaBandeja`). Si la app se cerró antes, se guarda la próxima vez que se abra. Nada se pierde.
   Si la pantalla nativa no abre (una app vieja, un fallo), la página usa la suya (`PantallaDeCarrera.jsx`): la carrera de siempre, en JS.
   Ninguna promesa se resuelve con el plugin mismo (la trampa de `.then`, `lib/tiempoLimite.js`): solo con lo que contestan sus métodos. */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { conTiempoLimite } from './tiempoLimite.js';

const Carrera = registerPlugin('Carrera');
const TOPE_MS = 3000;

const enIphone = () => { try { return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'; } catch { return false; } };

let disponible = null; // la promesa de la primera pregunta
let sabido = null; // true | false cuando ya contestó

/** ¿Esta app trae la carrera nativa? (Una app vieja no tiene el plugin: contesta que no.) */
export function carreraNativaDisponible() {
  if (!enIphone()) return Promise.resolve(false);
  disponible ??= conTiempoLimite(Carrera.disponible(), TOPE_MS, 'sin carrera nativa')
    .then((r) => { sabido = !!r?.ok; return sabido; })
    .catch(() => { sabido = false; return false; });
  return disponible;
}
/** Lo que ya se sabe sin esperar: `true`, `false` o `null` (todavía no contesta). */
export const carreraNativaSabida = () => (enIphone() ? sabido : false);

const llama = (metodo, datos) => conTiempoLimite(Carrera[metodo](datos ?? {}), TOPE_MS, `la carrera nativa no contestó (${metodo})`);

/**
 * Abre la pantalla nativa: «antes de salir» con `actividad` (de `lib/actividades.js`) o, sin ella, la carrera que va. `ajustes`: `{ usuario, deporte,
 * desplazamiento, pausaAutomatica, tipoDeMapa, avisoAlIniciar, altoBarra }`. Devuelve `{ ok, cronometro }`; `ok: false` si no se pudo (la página usa la suya).
 */
export async function abreCarreraNativa(actividad, ajustes = {}) {
  if (!(await carreraNativaDisponible())) return { ok: false, cronometro: null };
  try {
    const a = actividad ? {
      id: actividad.id, nombre: actividad.nombre, gps: actividad.gps !== false, deporte: ajustes.deporte ?? actividad.deporte,
      ...(actividad.icono ? { icono: actividad.icono } : {}), ...(actividad.color ? { color: actividad.color } : {}),
      ...(ajustes.desplazamiento ? { desplazamiento: ajustes.desplazamiento } : {}),
    } : {};
    const { deporte: _d, desplazamiento: _x, ...resto } = ajustes;
    const r = await llama('abre', { ...a, ...resto });
    return { ok: !!r?.ok, cronometro: r?.cronometro ?? null };
  } catch { return { ok: false, cronometro: null }; }
}

const sinEsperar = (metodo, datos) => { if (!sabido) return; llama(metodo, datos).catch(() => {}); };
/** Enseña otra vez la pantalla (la carrera que va). Devuelve si se pudo. */
export async function muestraCarreraNativa() {
  if (!(await carreraNativaDisponible())) return false;
  try { return !!(await llama('muestra'))?.ok; } catch { return false; }
}
/** La esconde (la carrera sigue). */
export const ocultaCarreraNativa = () => sinEsperar('oculta');
/** La cierra: antes de salir suelta el GPS; con una carrera en curso solo la esconde. */
export const cierraCarreraNativa = () => sinEsperar('cierra');
/** Lo que mide la barra de abajo de la app desde su orilla de arriba (antes de salir, la pantalla nativa termina ahí) y el ● que sobresale `{ cx, cy, r }`
    (la pantalla nativa le deja un hueco redondo: se ve y se toca). */
export const altoDeBarraNativa = (alto, circulo = null) => sinEsperar('altoDeBarra', { alto, ...(circulo ? { cx: circulo.cx, cy: circulo.cy, r: circulo.r } : {}) });

/* EL RELOJ TERMINÓ (revisión de la Entrega 2, punto F): lo escucha UNA sola escucha para toda la app (no la pantalla de la carrera, que se desmonta justo al
   terminar). Aunque la pidan varias pantallas, se cuelga una vez. */
let finDelReloj = null;
export function sigueFinDelReloj(alTerminar) {
  if (!finDelReloj) finDelReloj = escuchaCarreraNativa('relojTermino', (e) => alTerminar(e.fin));
}
export const pausaCarreraNativa = () => sinEsperar('pausa');
export const reanudaCarreraNativa = () => sinEsperar('reanuda');
export const descartaCarreraNativa = () => sinEsperar('descarta');

/** La carrera que va en el iPhone: `{ cronometro, visible }` (`cronometro: null` si no hay). `null` si no se sabe. */
export async function estadoDeCarreraNativa() {
  if (!(await carreraNativaDisponible())) return null;
  try { return await llama('estado'); } catch { return null; }
}

/** Escucha un aviso de la carrera nativa. Devuelve cómo dejar de escuchar. */
export function escuchaCarreraNativa(evento, alAviso) {
  if (!enIphone()) return () => {};
  let manejador = null;
  let vivo = true;
  Carrera.addListener(evento, (e) => { if (vivo) alAviso(e ?? {}); })
    .then((h) => { if (vivo) manejador = h; else h?.remove?.(); })
    .catch(() => {});
  return () => { vivo = false; manejador?.remove?.(); };
}

/* LA BANDEJA: las carreras terminadas que esperan a la página. Cada una se guarda UNA vez aunque la pidan dos (la pantalla al terminar y el repaso al abrir la
   app): la segunda espera a la primera. Con su id fijo (nace en el iPhone), reintentar nunca hace otra en la base. */
const enCamino = new Map();

/** Las entradas de la bandeja: `[{ id, usuario, deporte, actividad, inicioMs, duracionS, muestras, traza }]`. */
async function leeLaBandeja() {
  if (!(await carreraNativaDisponible())) return [];
  try {
    const r = await llama('bandeja');
    return (r?.entradas ?? []).map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter((e) => e?.id);
  } catch { return []; }
}

/**
 * Guarda lo que hay en la bandeja (o solo `id`) con `guarda(entrada)` (en la app: `guardaEntrenoLibre`) y lo confirma. Devuelve `[{ entrada, fila }]` de lo que
 * se guardó. Si `guarda` falla, se le avisa al iPhone (`fallo`): con la carrera abierta sale el error y se puede reintentar.
 */
export async function guardaLaBandeja(guarda, { id = null } = {}) {
  const entradas = (await leeLaBandeja()).filter((e) => !id || e.id === id);
  const hechas = [];
  for (const entrada of entradas) {
    if (!enCamino.has(entrada.id)) {
      enCamino.set(entrada.id, (async () => {
        try {
          const fila = await guarda(entrada);
          await llama('confirma', { id: entrada.id }).catch(() => {});
          return { entrada, fila };
        } catch (e) {
          await llama('fallo', { id: entrada.id, texto: e?.message || 'No se pudo guardar. Revisa tu conexión e inténtalo otra vez.' }).catch(() => {});
          return null;
        } finally {
          // Un rato después: el iPhone borra el archivo por su lado y un repaso inmediato todavía podría verlo.
          setTimeout(() => enCamino.delete(entrada.id), 10000);
        }
      })());
    }
    const r = await enCamino.get(entrada.id);
    if (r) hechas.push(r);
  }
  return hechas;
}
