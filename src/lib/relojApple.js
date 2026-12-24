/* EL APPLE WATCH (solo en la app de iPhone; en la web no hace nada).

   El iPhone le manda al reloj lo que toca ahora (el nombre, cuánto falta, qué sigue) y el reloj le devuelve dos cosas: el PULSO en vivo (lo mide él, con una sesión de
   entreno que además guarda el entreno en Apple Salud) y lo que se toca en su pantalla («Listo», «Siguiente»). El puente nativo es `EntrenoWatchPlugin.swift`;
   la app del reloj está en `ios/App/TrainingLabWatch`. Si no hay reloj emparejado o la app del reloj no está instalada, todo sigue como si nada.

   SIN EL IPHONE (1 nov 2026, parte 3, ver `lib/relojSinTelefono.js`): además el iPhone le manda su PLAN (`mandaPlanAlReloj`), el reloj entrena solo y lo que
   termina llega aquí aunque la app estuviera cerrada (`pendientesDelReloj` / `confirmaDelReloj`). Mientras el reloj tiene un entreno suyo en curso, lo
   avisa (`useRelojEnCurso`): el iPhone dice «Entreno en curso en tu reloj» y no deja empezar otro. */

import { useSyncExternalStore } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { leeToqueDelReloj } from '@/lib/relojGuiado';
import { enCursoDelReloj, firmaDelPlan } from '@/lib/relojSinTelefono';
import { conTiempoLimite } from '@/lib/tiempoLimite';

const EntrenoWatch = registerPlugin('EntrenoWatch');
const enLaApp = () => Capacitor.isNativePlatform();

/* NINGUNA LLAMADA AL RELOJ SE ESPERA MÁS DE 3 S (2 nov 2026). El plugin contesta en el acto (`EntrenoWatchPlugin.swift`). Si un día no contestara, quien espera
   sigue como si no hubiera reloj, igual que cuando la llamada falla (cada función de abajo ya sabe seguir así): nada se queda esperando para siempre, ni la
   lista de lo que llegó del reloj ni el «Conectando» del inicio. La llamada sigue y, si contesta tarde, no pasa nada. */
const TOPE_DEL_RELOJ_MS = 3000;
const alReloj = (metodo, opciones) => conTiempoLimite(EntrenoWatch[metodo](opciones), TOPE_DEL_RELOJ_MS, `el reloj no contestó (${metodo})`);

/** Se avisa cuando un entreno con el reloj termina (fase 5): `SincronizaReloj` va por el pulso a Apple Salud. `detail.fin`: la hora. */
export const AVISO_RELOJ_TERMINO = 'tl:reloj-termino';
/** Se avisa cuando terminó de traer lo del reloj después de un entreno (`SincronizaReloj`): `detail` = lo de `guardaImportacion`, o `null` si no llegó nada. */
export const AVISO_RELOJ_TRAJO = 'tl:reloj-trajo';
/** Se avisa cuando cambia algo del reloj que la app debe volver a leer (el modo de prueba, conectar o desconectar). */
export const AVISO_RELOJ_CAMBIO = 'tl:reloj-cambio';

/* «PROBAR COMO SI TUVIERA APPLE WATCH» (fase 5, solo administradores): `estadoDelReloj` contesta emparejado e instalada en toda la app. Vale solo para la
   cuenta que lo prendió (`fijaUsuarioDelReloj`) y solo dentro de la app del iPhone: en la web nunca hay reloj. */
const LLAVE_PRUEBA = 'reloj:prueba';
let usuario = null;
export const fijaUsuarioDelReloj = (id) => { usuario = id ?? null; };
export function pruebaDelReloj() {
  try { return !!usuario && window.localStorage.getItem(LLAVE_PRUEBA) === usuario; } catch { return false; }
}
export function ponPruebaDelReloj(si) {
  try {
    if (si && usuario) window.localStorage.setItem(LLAVE_PRUEBA, usuario); else window.localStorage.removeItem(LLAVE_PRUEBA);
    // Al prenderlo se vuelven a ver todas las invitaciones, aunque antes se hubiera cerrado la de Home.
    if (si) window.localStorage.removeItem('reloj:invita-cerrada');
  } catch { /* sin memoria */ }
  window.dispatchEvent(new CustomEvent(AVISO_RELOJ_CAMBIO));
}

let ultima = '';

/**
 * `datos`: `{ deporte, titulo, detalle, tipo, finMs?, inicioMs?, fijoS? }` (`fijoS`: en pausa, los segundos que faltaban, quietos). Solo se manda cuando algo cambia.
 * Desde el 8 dic 2026 también `{ clave, cola, sigueSolo, local, inicioEntrenoMs }` (`lib/relojGuiado.js`): el paso que es, lo que sigue (texto JSON), si pasa solo
 * al acabar su tiempo y si el reloj puede darle «Listo» por su cuenta. Así el reloj sigue aunque la página duerma.
 */
export async function enviaAlReloj(datos) {
  if (!enLaApp()) return;
  const llave = JSON.stringify(datos);
  if (llave === ultima) return;
  ultima = llave;
  try { await alReloj('envia', datos); } catch { /* sin reloj */ }
}

/** «Seguirlo aquí» (4 dic 2026): el reloj cierra la sesión que entrenaba solo y la manda a medias; el iPhone la sigue (en Home sale «Seguir»). `false` si el reloj no está cerca. */
export async function sigueloEnElTelefono() {
  if (!enLaApp()) return false;
  try { return !!(await alReloj('pasaAlTelefono'))?.enviado; } catch { return false; }
}

/** Le vuelve a mandar lo último, aunque no haya cambiado (24 dic 2026): el reloj tocó un paso que aquí ya se hizo; así los dos quedan en el mismo. */
export async function reenviaAlReloj() {
  if (!enLaApp() || !ultima) return;
  try { await alReloj('envia', JSON.parse(ultima)); } catch { /* sin reloj */ }
}

/**
 * El entreno terminó o se descartó: el reloj deja de medir y guarda el entreno en Apple Salud. `sesion`: cómo la conoce el reloj; así un reloj que lleva OTRA no se cierra.
 * `siempre`: aunque la guía ya no esté abierta (se finalizó desde la cápsula y el reloj todavía la llevaba).
 */
export async function terminaEnReloj(sesion = null, { siempre = false } = {}) {
  if (!enLaApp() || (!ultima && !siempre)) return;
  const habia = !!ultima;
  ultima = '';
  try { await alReloj('termina', sesion ? { sesion } : {}); } catch { /* ya no estaba */ }
  if (habia) window.dispatchEvent(new CustomEvent(AVISO_RELOJ_TERMINO, { detail: { fin: Date.now() } }));
}

/** Se salió de la guía sin terminar (24 dic 2026): el entreno sigue en el reloj. Antes el reloj se cerraba. */
export async function sueltaElReloj(sesion = null) {
  if (!enLaApp() || !ultima) return;
  ultima = '';
  try { await alReloj('suelta', sesion ? { sesion } : {}); } catch { /* sin reloj */ }
}

/** Con la guía cerrada, lo que cambió aquí (pausar, seguir) para el reloj que lleva ese entreno. `datos`: `{ sesion, enPausa, pausaMs, clave?, marcada?, marcadaMs? }`. */
export async function avisaAlRelojQueAcompana(datos) {
  if (!enLaApp() || !datos?.sesion) return;
  try { await alReloj('acompana', datos); } catch { /* sin reloj */ }
}

/** «Lo recibí» (24 dic 2026): la página hizo lo que se tocó en el reloj. Sin esto en 2.5 s, lo hace el reloj solo. */
export async function recibiElToque(id) {
  if (!enLaApp() || !id) return;
  try { await alReloj('recibida', { id }); } catch { /* el reloj ya no está */ }
}

/** La sesión que se está entrenando (lo de `sesionParaElReloj`), porque el reloj no la tiene: sin ella no podría seguir solo. */
export async function mandaSesionAlReloj(sesion) {
  if (!enLaApp() || !sesion?.pasos?.length) return;
  try { await alReloj('mandaSesion', { sesion: JSON.stringify(sesion) }); } catch { /* sin reloj */ }
}

/* LA GUÍA ABIERTA (24 dic 2026): qué sesión tiene la guía en pantalla. Mientras está, ella aplica lo que se toca en el reloj; cerrada, la cápsula. Nunca las dos. */
let guiaDe = null;
export const ponGuiaAbierta = (id) => { guiaDe = id ?? null; };
export const guiaAbierta = () => guiaDe;

/** El reloj ya terminó por fuera (la carrera nativa le dijo «fin» desde el iPhone, Entrega 2): `SincronizaReloj` va por el pulso igual que siempre. */
export function avisaQueTerminoElReloj(fin = Date.now()) {
  window.dispatchEvent(new CustomEvent(AVISO_RELOJ_TERMINO, { detail: { fin } }));
}

/**
 * Escucha lo que llega del reloj: `alAccion('listo' | 'siguiente' | 'seguir', evento)` y `alPulso(latidos)`. Devuelve cómo dejar de escuchar.
 * `evento` (reloj nuevo, 8 dic 2026): `{ accion, clave, t, id }` en un toque de un paso que el reloj pudo seguir solo; ese toque también queda en disco
 * (`accionesGuardadasDelReloj`) hasta que la página lo confirma.
 */
export function escuchaReloj({ alAccion, alPulso, alMetros, alSenal, alFaltaSesion, alNoAbrir }) {
  if (!enLaApp()) return () => {};
  /* DEJAR DE OÍR ES EN ESE INSTANTE (24 dic 2026). El plugin contesta un momento después; si la pantalla se cerraba antes de esa respuesta, su oyente se quedaba vivo y un
     solo toque del reloj contaba también en la pantalla que ya no estaba (el «Empezar» de un tramo lo daba por hecho). */
  let oye = true;
  const manejadores = [];
  const escucha = (que, hace) => {
    EntrenoWatch.addListener(que, (e) => { if (oye) hace(e); })
      .then((h) => { if (oye) manejadores.push(h); else h?.remove?.(); })
      .catch(() => {});
  };
  // Los metros del entreno del reloj, cada 2 s (4 dic 2026): el iPhone mide cada tramo restando.
  if (alMetros) escucha('metros', (e) => alMetros(Number(e?.metros) || 0));
  escucha('accion', (e) => alAccion?.(e?.accion, e));
  if (alPulso) escucha('pulso', (e) => alPulso(e?.bpm ?? null));
  // 24 dic 2026: cualquier mensaje del reloj («aquí sigo»); el reloj no tiene la sesión que se está guiando; el reloj no abrió su app (`{ dominio, codigo }`).
  if (alSenal) escucha('senal', () => alSenal());
  if (alFaltaSesion) escucha('faltaSesion', (e) => alFaltaSesion(e?.sesion ?? null));
  if (alNoAbrir) escucha('relojNoAbre', (e) => alNoAbrir(e));
  return () => { oye = false; manejadores.forEach((h) => h?.remove?.()); };
}

/** ¿Hay reloj emparejado con la app instalada? `{ emparejado, instalada }` (en la web, todo falso). Si el plugin no contestó, `sinRespuesta`: no se sabe (no se apunta en la cuenta). */
export async function estadoDelReloj() {
  if (!enLaApp()) return { emparejado: false, instalada: false };
  if (pruebaDelReloj()) return { emparejado: true, instalada: true, prueba: true };
  try {
    const r = await alReloj('estado');
    return { ...r, emparejado: !!r?.emparejado, instalada: !!r?.instalada };
  } catch { return { emparejado: false, instalada: false, sinRespuesta: true }; }
}

/**
 * Los toques del reloj que el plugin guardó en disco (8 dic 2026): `[{ id, accion, clave, t }]`, en el orden en que pasaron. Llegan aunque la página estuviera
 * dormida; la página los aplica a su hora (`aplicaLoDelReloj`) y luego los confirma.
 */
export async function accionesGuardadasDelReloj() {
  if (!enLaApp()) return [];
  try {
    const r = await alReloj('acciones');
    return (Array.isArray(r?.acciones) ? r.acciones : [])
      .map(leeToqueDelReloj).filter(Boolean)
      .sort((a, b) => a.t - b.t);
  } catch { return []; }
}
/** Ya se aplicaron: el plugin los borra de su disco. */
export async function confirmaAccionesDelReloj(ids) {
  if (!enLaApp() || !ids?.length) return;
  try { await alReloj('confirmaAcciones', { ids }); } catch { /* se quedan y se vuelven a leer: aplicarlos otra vez no hace nada */ }
}

/* ---- Sin el iPhone (parte 3) ---- */

let firmaMandada = '';
let sesionesMandadas = new Set(); // los ids de las sesiones del último plan que sí llevan sus pasos
/** ¿El último plan que se le mandó al reloj trae esta sesión con sus pasos? */
export const elRelojTiene = (id) => sesionesMandadas.has(id);
/**
 * Le manda al reloj su plan (lo de `planParaElReloj`). Va por el contexto de WatchConnectivity: llega aunque el reloj esté dormido y el reloj lo guarda.
 * Solo si cambió algo (`firmaDelPlan`), salvo `forzar` (al abrir la app). `true` si se mandó.
 */
export async function mandaPlanAlReloj(plan, { forzar = false } = {}) {
  if (!enLaApp() || !plan) return false;
  const firma = firmaDelPlan(plan);
  if (!forzar && firma === firmaMandada) return false;
  try {
    const r = await alReloj('mandaPlan', { plan: JSON.stringify(plan) });
    if (r?.enviado === false) return false;
    firmaMandada = firma;
    sesionesMandadas = new Set((plan.dias ?? []).flatMap((d) => (d.sesiones ?? []).filter((s) => s.pasos?.length).map((s) => s.id)));
    return true;
  } catch { return false; }
}

/** Lo que el reloj mandó y el plugin guardó en disco (aunque la app estuviera cerrada): `[{ id, resultado }]` (`resultado` es el texto tal cual). */
export async function pendientesDelReloj() {
  if (!enLaApp()) return [];
  try {
    const r = await alReloj('pendientes');
    return Array.isArray(r?.resultados) ? r.resultados.filter((x) => typeof x?.id === 'string') : [];
  } catch { return []; }
}

/** Ya quedó en la cola del teléfono: el plugin ya lo puede borrar de su disco. */
export async function confirmaDelReloj(id) {
  if (!enLaApp() || !id) return;
  try { await alReloj('confirma', { id }); } catch { /* se queda y se confirma la próxima vez */ }
}

/** Ya subió al servidor: si el reloj está cerca, su pantalla final pasa a «{quien} ya lo ve». */
export async function avisaAlRelojQueSubio(id) {
  if (!enLaApp() || !id) return;
  try { await alReloj('avisaSubido', { id }); } catch { /* el reloj no está cerca: no pasa nada */ }
}

/* El entreno que hay en curso EN EL RELOJ (uno que se empezó ahí). El reloj lo publica en su contexto; el plugin lo guarda y avisa. */
let enCurso = null;
const oyentesEnCurso = new Set();
/* UN RELOJ QUE NO CONTESTA NO DETIENE AL TELÉFONO (24 dic 2026): si se tocó «Seguirlo aquí» y el reloj no está, ese entreno ya no bloquea. Lo que se haga en el reloj
   llega solo cuando vuelva, como un entreno aparte: no se pierde. */
const LLAVE_SUELTO = 'tl:reloj-suelto';
let ultimoEstado = null;
export function sueltaElEntrenoDelReloj() {
  if (!enCurso) return;
  try { localStorage.setItem(LLAVE_SUELTO, String(enCurso.id ?? enCurso.desde)); } catch { /* sin almacenamiento */ }
  ponEnCurso(ultimoEstado);
}
const estaSuelto = (e) => { try { return !!e && localStorage.getItem(LLAVE_SUELTO) === String(e.id ?? e.desde); } catch { return false; } };
const ponEnCurso = (crudo) => {
  let estado = crudo;
  if (typeof crudo === 'string') { try { estado = JSON.parse(crudo); } catch { estado = null; } }
  ultimoEstado = estado;
  const leido = enCursoDelReloj(estado);
  const nuevo = estaSuelto(leido) ? null : leido;
  if (JSON.stringify(nuevo) === JSON.stringify(enCurso)) return;
  enCurso = nuevo;
  oyentesEnCurso.forEach((f) => { try { f(); } catch { /* una pantalla que ya se fue */ } });
};
const suscribeEnCurso = (f) => { oyentesEnCurso.add(f); return () => oyentesEnCurso.delete(f); };
const fotoEnCurso = () => enCurso;

/** `{ titulo, modo, sesion, desde }` mientras el reloj tiene un entreno suyo en curso; `null` si no (en la web, siempre `null`). */
export function useRelojEnCurso() {
  return useSyncExternalStore(suscribeEnCurso, fotoEnCurso, () => null);
}
/** Lo mismo, fuera de React. */
export const relojEnCursoAhora = () => enCurso;

/** Vuelve a preguntarle al plugin si el reloj tiene un entreno en curso (al abrir y al volver a la app). */
export async function revisaEnCursoDelReloj() {
  if (!enLaApp()) return;
  try { const r = await alReloj('estado'); ponEnCurso(r?.enCurso ?? null); } catch { /* sin reloj */ }
}

/**
 * Escucha lo que el reloj manda sin que nadie lo pida: `alResultado()` cuando el plugin guardó un entreno terminado (hay que pasarlo a la cola) y los
 * cambios de «en curso». Devuelve cómo dejar de escuchar.
 */
export function escuchaLoQueLlega({ alResultado }) {
  if (!enLaApp()) return () => {};
  const manejadores = [];
  EntrenoWatch.addListener('resultado', () => alResultado?.()).then((h) => manejadores.push(h)).catch(() => {});
  EntrenoWatch.addListener('enCurso', (e) => ponEnCurso(e?.enCurso ?? null)).then((h) => manejadores.push(h)).catch(() => {});
  return () => { manejadores.forEach((h) => h?.remove?.()); };
}
