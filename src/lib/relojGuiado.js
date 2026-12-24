/* EL RELOJ SIGUE AUNQUE LA PÁGINA DUERMA (8 dic 2026, urgente: «tras el descanso no aparece el siguiente ejercicio»).

   EL PROBLEMA. En «Teléfono y reloj» el iPhone guía: decide cuándo acaba un descanso con un `setInterval` y un `setTimeout` de la página
   (`EntrenoDelDia.jsx`). Con el iPhone bloqueado o en otra app la página no corre, nadie avisa al reloj y el reloj se quedaba en «Descanso» (solo vibraba).
   Y lo que se tocaba en el reloj mientras tanto («Listo») no decía de qué paso era: al despertar podía cerrar el descanso en vez de la serie (o perderse).

   EL ARREGLO, tres piezas puras (aquí) que usan la página y el reloj:
     1. `colaDelReloj`: con cada paso, la página le manda al reloj LO QUE SIGUE (lo mismo que la pantalla bloqueada, `colaDeLaTarjeta`), con la clave de cada paso.
        El reloj, al acabar un descanso con tiempo o un paso que pasa solo (`vencidoSolo`), enseña el siguiente sin esperar al iPhone; y en un paso «simple»
        («Listo» sin nada más) avanza él mismo al tocar «Listo». Cada toque viaja con su CLAVE y su HORA y el iPhone lo guarda en disco (`EntrenoWatchPlugin`).
     2. `alcanzaLoQueVencio`: al despertar, la página se pone al día con las HORAS REALES: el descanso que venció se cierra a la hora en que venció (no al
        despertar), y un paso por tiempo que pasa solo arranca a esa hora y, si también venció, se marca a la suya. Igual que hizo el reloj.
     3. `aplicaLoDelReloj`: los toques del reloj, en orden y cada uno a su hora, sobre ese avance. Un «Listo» de un paso ya hecho no hace nada (sin doble
        «Listo»); uno de un paso que todavía no toca, tampoco (nada se salta).
   Se prueba con `scripts/prueba-reloj-guiado.mjs`. El modo «solo reloj» no pasa por aquí (el reloj entrena solo y ya termina sus descansos). */
import { colaDeLaTarjeta, textoDePiezas, aplicaAcciones } from './tarjetaEnVivo.js';
import { empiezaPaso, leeAvance, pausaEntreno, saltaPaso, sigueDeLaPausa, vistaDelEntreno, vuelveAtras } from './entreno.js';
import { sinLoAnotado } from './porVuelta.js';
import { limpiaResultado } from './formatos.js';

/**
 * Lo que el reloj enseña durante un descanso (11 dic 2026, «el reloj se queda en Descanso»). Un descanso con tiempo y sin pausa SIEMPRE lleva su hora de
 * fin (`finMs`), AUNQUE YA VENCIÓ: antes, al vencer, la página reenviaba el descanso sin `finMs` (con la hora de inicio del entreno), el reloj lo aplicaba
 * encima del paso al que ya había avanzado y se quedaba en «Descanso» esperando a la página. El descanso «cuando estés listo» (sin segundos) cuenta hacia
 * arriba desde el inicio del entreno; en pausa, el reloj se queda quieto con lo que faltaba. `descanso` es `vistaDelEntreno(...).descanso`.
 */
export function descansoAlReloj(descanso, { nombre, siguiente = '', inicioEntreno }) {
  if (descanso?.pausado && descanso.restan !== null) {
    return { nombre, tipo: 'pausa', titulo: 'En pausa', detalle: siguiente ? `Sigue: ${siguiente}` : 'Descanso', fijoS: Math.max(0, descanso.restan) };
  }
  return {
    nombre, tipo: 'descanso', titulo: 'Descanso', detalle: siguiente ? `Sigue: ${siguiente}` : '',
    ...(Number.isFinite(descanso?.fin) ? { finMs: descanso.fin } : { inicioMs: inicioEntreno }),
  };
}

/**
 * LA ÚLTIMA SERIE QUE SE MARCÓ (12 dic 2026): `{ marcada, marcadaMs }`, o `{}` si ninguna. Va en cada estado al reloj: si él seguía solo porque el iPhone se fue,
 * al volver avanza con ella. No cuenta un descanso que acabó a su hora ni un paso que pasa solo por tiempo: la página los cierra con el iPhone guardado en un cajón, y eso no prueba
 * que la persona vaya ahí. La más adelantada del plan, hecha o saltada.
 */
export function ultimaMarcada(plan, avance) {
  const { hechos, saltados, extra } = leeAvance(avance);
  const pasos = plan?.pasos ?? [];
  const horaDe = (p) => Number((hechos[p?.clave] ?? saltados[p?.clave])?.t) || 0;
  for (let i = pasos.length - 1; i >= 0; i -= 1) {
    const p = pasos[i];
    const t = horaDe(p);
    if (!(t > 0)) continue;
    // Un descanso que la persona cortó («Seguir») sí cuenta (24 dic 2026): si no, el reloj se quedaba descansando. Uno que acabó a su hora, no.
    if (p.tipo === 'descanso') {
      const antes = horaDe(pasos[i - 1]);
      if (p.seg == null || (antes > 0 && t < antes + (p.seg + (extra[p.clave] ?? 0)) * 1000 - 1500)) return { marcada: p.clave, marcadaMs: t };
      continue;
    }
    if (!pasaSoloPorTiempo(p)) return { marcada: p.clave, marcadaMs: t };
  }
  return {};
}

/** Cuántos pasos de lo que sigue van al reloj (después de uno que el reloj no puede seguir solo, ya no van más). */
export const PASOS_AL_RELOJ = 12;

/** ¿Este paso pasa solo al acabar su tiempo? (regla 4: un paso de la lista por tiempo, «Trote 10 min»). */
export const pasaSoloPorTiempo = (p) => !!p && p.tipo === 'ejercicio' && !!p.pasaSola && p.termina?.por === 'tiempo' && segDe(p) > 0;
const segDe = (p) => Number(p?.termina?.valor ?? p?.termina?.min) || 0;

/**
 * ¿El reloj puede dar «Listo» a este paso por su cuenta (sin la página)? Solo lo simple: un descanso, o un ejercicio que se cierra con «Listo» (reps o
 * cantidad; sin cronómetro que arrancar, sin límite, sin distancia, sin la pantalla del Set con reloj). Lo demás lo sigue decidiendo el iPhone, como antes.
 */
export function listoEnElReloj(p) {
  if (!p) return false;
  if (p.tipo === 'descanso') return true;
  if (p.tipo !== 'ejercicio') return false;
  if (Number(p.limiteSeg) > 0) return false;
  // Reps, una cantidad o «cuando estés listo»: se cierra con «Listo». Por tiempo (un cronómetro que arrancar) o por distancia (el tramo del iPhone), no.
  const por = p.termina?.por ?? 'boton';
  return por !== 'tiempo' && por !== 'distancia';
}

/**
 * Lo que sigue después del paso `desde` (su índice en `plan.pasos`), para el reloj: `[{ clave, tipo, titulo, detalle, seg?, auto, local }]`.
 * Sale de `colaDeLaTarjeta` (lo mismo que enseña la pantalla bloqueada): `tipo` 'descanso' | 'trabajo'; `seg`: lo que dura un descanso con tiempo o un paso
 * que pasa solo; `auto`: al acabar su tiempo pasa solo al siguiente; `local`: el reloj puede darle «Listo» y avanzar sin el iPhone. Se corta en el primer
 * paso que el reloj no puede pasar solo (ni por tiempo ni con su «Listo»): desde ahí manda el iPhone.
 */
export function colaDelReloj(plan, desde, { kilosDe = () => null, conPesoDe = () => true } = {}) {
  const porClave = new Map((plan?.pasos ?? []).map((p) => [p.clave, p]));
  const cola = [];
  for (const t of colaDeLaTarjeta(plan, desde, { kilosDe, conPesoDe })) {
    const p = porClave.get(t.clave);
    if (!p || cola.length >= PASOS_AL_RELOJ) break;
    if (p.tipo === 'descanso') {
      const seg = Number(t.seg) || null;
      cola.push({ clave: p.clave, tipo: 'descanso', titulo: 'Descanso', detalle: t.siguiente ?? '', ...(seg ? { seg } : null), auto: !!seg, local: true });
      continue;
    }
    const auto = pasaSoloPorTiempo(p);
    const local = !t.abrir && listoEnElReloj(p);
    cola.push({
      clave: p.clave, tipo: 'trabajo', titulo: t.ejercicio, detalle: [textoDePiezas(t.queHacer), t.pie].filter(Boolean).join(' · '),
      ...(auto ? { seg: segDe(p) } : null), auto, local,
    });
    if (!auto && !local) break;
  }
  return cola;
}

/**
 * La página se pone al día con las HORAS REALES hasta `ahora` (puro): mientras el paso actual sea un descanso con tiempo que ya venció, se cierra a la hora en
 * que venció; un paso que pasa solo y al que se llegó así arranca a esa hora, y si también venció se marca a la suya. Igual que hizo el reloj.
 * `llegoEn`: se acaba de llegar al paso actual avanzando a esa hora (un «Listo» del reloj), para que un paso que pasa solo arranque ahí.
 * Devuelve el registro (el mismo objeto si nada cambió).
 */
export function alcanzaLoQueVencio(plan, registro, ahora, { kilosDe = () => null, conPesoDe = () => false, llegoEn = null } = {}) {
  let r = registro ?? {};
  let llego = llegoEn;
  for (let vueltas = 0; vueltas < 200; vueltas += 1) {
    const v = vistaDelEntreno(plan, r.entreno, ahora);
    if (v.estado !== 'curso' || !v.actual) break;
    const d = v.descanso;
    if (d && d.vencido && d.fin != null) {
      r = aplicaAcciones(plan, r, [{ accion: 'serieHecha', clave: d.paso.clave, t: d.fin }], { kilosDe, conPesoDe });
      llego = d.fin;
      continue;
    }
    const p = v.actual;
    if (!pasaSoloPorTiempo(p)) break;
    const empezo = leeAvance(r.entreno).empezados[p.clave];
    if (empezo === undefined) {
      if (llego == null || llego > ahora) break;
      r = { ...r, entreno: empiezaPaso(plan, r.entreno, llego, p.clave) };
      continue;
    }
    const fin = empezo + segDe(p) * 1000;
    if (fin > ahora || leeAvance(r.entreno).pausas[p.clave] !== undefined) break;
    r = aplicaAcciones(plan, r, [{ accion: 'serieHecha', clave: p.clave, t: fin }], { kilosDe, conPesoDe });
    llego = fin;
  }
  return r;
}

/**
 * «Deshacer» en el reloj mientras seguía solo: la misma serie se deshace aquí, con los descansos que la siguieron. Solo si es la última que está hecha y se hizo antes de
 * ese toque (si ya se volvió a marcar, o aquí se avanzó más, no se toca). También se quita lo que esa marca había anotado (reps y kilos que se cambiaron): si no, al volver
 * a marcarla sin cambios se quedaba el peso de antes. `null` si no hay nada que deshacer.
 */
function deshaceLaUltima(plan, registro, clave, t) {
  const { hechos, saltados } = leeAvance(registro.entreno);
  const marca = hechos[clave] ?? saltados[clave];
  if (!marca || !(Number(marca.t) <= t)) return null;
  const entreno = vuelveAtras(plan, registro.entreno);
  const despues = leeAvance(entreno);
  const i = plan.pasos.findIndex((p) => p.clave === clave);
  const paso = plan.pasos[i];
  // `vuelveAtras` quita la última: si no era esta, aquí ya se iba más adelante.
  if (despues.hechos[clave] || despues.saltados[clave] || plan.pasos.slice(0, i).some((p) => p.tipo !== 'descanso' && (hechos[p.clave] ?? saltados[p.clave]) && !(despues.hechos[p.clave] ?? despues.saltados[p.clave]))) return null;
  const sale = { ...registro, entreno };
  const dato = paso?.idx === undefined ? null : registro.exercises?.[paso.idx];
  if (!dato || !(marca.reps || marca.kg)) return sale;
  const campos = [...(marca.reps ? ['repsHechas', 'unidadHecha'] : []), ...(marca.kg ? ['weight'] : [])];
  const limpio = sinLoAnotado(dato, paso.vueltas > 1 ? paso.vuelta - 1 : null, campos);
  return { ...sale, exercises: { ...registro.exercises, [paso.idx]: limpio } };
}

/**
 * Un toque del reloj tal como lo guardó el plugin → `{ id, accion, clave, t, real? }`, o `null` si no se entiende. `real`: lo que la persona cambió en esa serie en el
 * reloj (`reps`, `kg` en kilos, `seg`), solo lo que traiga (12 dic 2026: antes se perdía y, si la sesión se terminaba en el iPhone, quedaba anotado lo del plan).
 */
export function leeToqueDelReloj(a) {
  const id = String(a?.id ?? '');
  const accion = String(a?.accion ?? '');
  const clave = String(a?.clave ?? '');
  const t = Number(a?.t);
  if (!id || !clave || !(t > 0) || !['listo', 'siguiente', 'deshacer', 'pausa', 'seguir', 'mas15'].includes(accion)) return null;
  const real = {};
  if (Number(a.reps) > 0) real.reps = String(a.reps);
  if (Number(a.kg) > 0) real.kg = String(a.kg);
  if (Number(a.seg) > 0) real.seg = Number(a.seg);
  // `sesion` (24 dic 2026): de qué sesión es, si el reloj la llevaba. La guía de OTRA sesión no lo aplica.
  // El resultado de un Set con reloj que se hizo en el reloj (24 dic 2026): `formato` es su lugar en `registro.formatos`.
  let resultado = null;
  if (a?.formato && typeof a.resultado === 'string') { try { resultado = limpiaResultado(JSON.parse(a.resultado)); } catch { /* no se entiende: solo la marca */ } }
  return { id, accion, clave, t, ...(resultado ? { formato: String(a.formato), resultado } : null), ...(a?.sesion ? { sesion: String(a.sesion) } : null), ...(Object.keys(real).length ? { real } : null) };
}

/**
 * Los toques del reloj (`[{ accion: 'listo' | 'siguiente' | 'deshacer' | 'pausa' | 'seguir' | 'mas15', clave, t, real? }]`), cada uno a SU hora y en orden, sobre el avance puesto al día (puro). Antes de cada
 * uno, se alcanza lo que venció hasta su hora. Solo cuenta si su paso es el que tocaba a esa hora: uno ya hecho (repetido) o uno que no toca se ignora.
 * Al final, al día hasta `ahora`. Devuelve `{ registro, aplicadas }` (`aplicadas`: cuántas cambiaron algo).
 */
export function aplicaLoDelReloj(plan, registro, acciones, ahora, { kilosDe = () => null, conPesoDe = () => false } = {}) {
  let r = registro ?? {};
  let aplicadas = 0;
  const enOrden = [...(acciones ?? [])].filter((a) => a?.clave && Number(a.t) > 0).sort((a, b) => a.t - b.t);
  for (const a of enOrden) {
    const t = Number(a.t);
    r = alcanzaLoQueVencio(plan, r, t, { kilosDe, conPesoDe });
    const v = vistaDelEntreno(plan, r.entreno, t);
    if (a.accion === 'deshacer') {
      const sin = deshaceLaUltima(plan, r, a.clave, t);
      if (sin) { r = sin; aplicadas += 1; }
      continue;
    }
    // «Pausa» y «Seguir» del reloj cuando llevaba el entreno (24 dic 2026): los dos quedan igual. Si aquí se pausó o se siguió después, manda lo de aquí.
    if (a.accion === 'pausa' || a.accion === 'seguir') {
      if (v.estado !== 'curso' || t <= (leeAvance(r.entreno).pausaT ?? 0)) continue;
      const entreno = (a.accion === 'pausa' ? pausaEntreno : sigueDeLaPausa)(plan, r.entreno, t);
      if (entreno !== r.entreno) { r = { ...r, entreno }; aplicadas += 1; }
      continue;
    }
    if (v.estado === 'fin' || v.actual?.clave !== a.clave) continue;
    // «+15 s» del reloj a ese descanso (24 dic 2026).
    if (a.accion === 'mas15') {
      const con = aplicaAcciones(plan, r, [{ accion: 'mas15', clave: a.clave, t }], { kilosDe, conPesoDe });
      if (con !== r) { r = con; aplicadas += 1; }
      continue;
    }
    // Marcó una serie en el reloj después de la pausa de aquí: ya está entrenando, el tiempo vuelve a correr (como al marcarla aquí).
    if (t > (leeAvance(r.entreno).pausaT ?? 0)) {
      const entreno = sigueDeLaPausa(plan, r.entreno, t);
      if (entreno !== r.entreno) r = { ...r, entreno };
    }
    if (a.accion === 'listo' && a.resultado && !r.formatos?.[a.formato]) r = { ...r, formatos: { ...(r.formatos ?? {}), [a.formato]: a.resultado } };
    if (a.accion === 'listo') r = aplicaAcciones(plan, r, [{ accion: 'serieHecha', clave: a.clave, t, real: a.real }], { kilosDe, conPesoDe });
    else if (a.accion === 'siguiente') r = { ...r, entreno: saltaPaso(plan, r.entreno, t, a.clave) };
    else continue;
    aplicadas += 1;
    // Se llegó al siguiente avanzando a esa hora: si pasa solo, arranca ahí (como en la página).
    r = alcanzaLoQueVencio(plan, r, t, { kilosDe, conPesoDe, llegoEn: t });
  }
  return { registro: alcanzaLoQueVencio(plan, r, ahora, { kilosDe, conPesoDe }), aplicadas };
}
