/**
 * LA TARJETA EN VIVO DEL ENTRENO (pantalla bloqueada e isla dinámica), sin pantalla: qué dice en cada momento.
 *
 * Andrés, 1 dic 2026 («TARJETA EN VIVO»; dibujo de referencia con 14 tarjetas): toda la tarjeta cambia de color según el estado, para entenderse a
 * 2 metros sin leer. Azul = serie, verde = descanso, naranja = te toca y no has empezado (lo decide el iPhone solo, con `staleDate`), gris = terminado.
 * Lo más grande es el nombre del ejercicio; abajo, un poco más chico, lo que hay que hacer («8 reps · 80 kg»); lo demás va en chips chicos.
 *
 * Aquí solo se arman los DATOS (`EntrenoAtributos.ContentState`, ios/App/App/EntrenoLiveActivity.swift). El dibujo vive en ios/App/EntrenoWidget.
 * Vive aparte para poder probarse sin pantalla: `scripts/prueba-tarjeta-en-vivo.mjs` revisa las 14 situaciones.
 *
 * LA COLA. Con el teléfono bloqueado la app está dormida: los botones de la tarjeta («✓», «+15», «›») los atiende la parte nativa. Para que pueda
 * pasar de una serie a su descanso y al ejercicio que sigue sin despertar la página, la página le deja de antemano los próximos pasos ya armados
 * (`colaDeLaTarjeta`). Lo que se toca allá queda anotado y la página lo aplica al volver (ver `EntrenoDelDia`).
 *
 * REGLA: se dice SOLO lo que el coach escribió (igual que `entrenoDatos.js`). Sin reps ni peso, no hay línea de «qué hacer».
 *
 * EL DISEÑO DEL 25 DIC 2026 (https://claude.ai/artifact/KrEoTB2rQiAYm1JbdSCRk7) lee campos APARTE: `circulos`, `sigue`, `alVencer`, `despues`, `resumen` y los de la pausa
 * (`queEra`, `quietoS`, `quietoDeS`). Biseries, triseries y circuitos (arreglos del 25 dic): `grupo`, `nombresDelGrupo` y `luego`. Los de antes (`queHacer`, `pie`, `siguiente`, `vencido`, `barritas`) no se tocan: los usan el reloj (`relojGuiado.js`) y la isla.
 */

import { medida as infoMedida } from './medidas.js';
import { cuentaDe, leeAvance, marcaListo, masDescanso, sigueDeLaPausa, vistaDelEntreno } from './entreno.js';
import { exDataTrasListo } from './entrenoDatos.js';

/** Los estados de la tarjeta. El naranja (descanso vencido) no es un estado que se mande: lo pinta el iPhone al pasar `finMs` (`staleDate`). */
export const ESTADOS = { serie: 'serie', descanso: 'descanso', terminado: 'terminado', pausa: 'pausa' };

/** Cuántos pasos se le dejan de antemano a la parte nativa (series y descansos). Cada uno ocupa poco; la tarjeta en sí tiene un tope de 4 KB. */
export const PASOS_EN_COLA = 24;

const sinCeros = (n) => String(Math.round(Number(n) * 100) / 100);
const rango = (min, max) => (min === max || max === undefined || max === null ? sinCeros(min) : `${sinCeros(min)}–${sinCeros(max)}`);
const dos = (n) => String(n).padStart(2, '0');
const reloj = (seg) => { const s = Math.max(0, Math.round(seg)); return `${Math.floor(s / 60)}:${dos(s % 60)}`; };

/* ------------------------------------------------------------------ */
/* Qué hacer: «8 reps · 80 kg», en piezas (el número grande, la unidad chica)
/* ------------------------------------------------------------------ */

/**
 * La cantidad de un paso en piezas: `[{ t: '8' }, { t: 'reps', u: true }]`. `u`: es unidad (14 pt, 72 %). `null` si el coach no puso cantidad.
 * Por tiempo no hay cantidad: va la cuenta regresiva (o, si aún no corre, «45 s»).
 */
function piezasDeCantidad(paso) {
  const t = paso?.termina;
  if (!t || t.por === 'boton' || !t.cantidad) return null;
  const numero = String(t.cantidad).replace('-', '–');
  const corta = t.unidad === 'reps' || t.unidad === 'cluster' ? 'reps' : infoMedida(t.unidad).corta;
  return [{ t: numero }, { t: `${corta}${paso.porLado ? ' por lado' : ''}`, u: true }];
}

/** Los kilos ya calculados (de un peso fijo o de su %): `[{ t: '80' }, { t: 'kg', u: true }]`, o `null`. */
function piezasDeKilos(kilos) {
  if (!kilos || kilos.valor === undefined || kilos.valor === null || kilos.valor === '') return null;
  return [{ t: `${kilos.aprox ? '≈' : ''}${kilos.valor}` }, { t: kilos.unidad, u: true }];
}

/** «8 reps · 80 kg» en piezas, o `[]`. */
export function queHacerDe(paso, kilos = null) {
  const partes = [piezasDeCantidad(paso), piezasDeKilos(kilos)].filter(Boolean);
  const piezas = [];
  partes.forEach((p, i) => { if (i > 0) piezas.push({ t: ' · ' }); piezas.push(...p.map((x, k) => (k > 0 && x.u ? { ...x, t: ` ${x.t}` } : x))); });
  return piezas;
}

/** Las piezas en una línea de texto: «8 reps · 80 kg». */
export const textoDePiezas = (piezas) => (piezas ?? []).map((p) => p.t).join('');

/** Lo planeado en corto, para «Sigue:» y el aviso: «8 × 80 kg», «5 por lado × 20 kg», «8 reps», «500 m», «45 s», «80 kg». Vacío si no hay nada. */
export function enCorto(paso, kilos = null) {
  const t = paso?.termina;
  const cant = t && t.por !== 'boton' && t.cantidad ? String(t.cantidad).replace('-', '–') : null;
  const kg = kilos && kilos.valor !== undefined && kilos.valor !== null && kilos.valor !== '' ? `${kilos.aprox ? '≈' : ''}${kilos.valor} ${kilos.unidad}` : null;
  if (cant && kg && (t.unidad === 'reps' || t.unidad === 'cluster')) return `${cant}${paso.porLado ? ' por lado' : ''} × ${kg}`;
  const cantidad = piezasDeCantidad(paso);
  return [cantidad ? cantidad.map((x) => x.t).join(' ') : null, kg].filter(Boolean).join(' · ');
}

/* ------------------------------------------------------------------ */
/* Los chips: RPE, %, ritmo, peso corporal…
/* ------------------------------------------------------------------ */

/** Los chips de un paso: lo que el coach escribió aparte de la cantidad y los kilos. `conPeso`: el ejercicio lleva peso (si no, «Peso corporal»). */
export function chipsDe(paso, { kilos = null, conPeso = true } = {}) {
  if (!paso || paso.tipo !== 'ejercicio') return [];
  const chips = [];
  const m = paso.meta;
  const t = paso.termina;
  if (m && m.tipo !== 'kg') {
    if (m.tipo === 'texto' || m.min === undefined) {
      const texto = String(m.texto ?? '').trim();
      // «1:55» en un paso por distancia es un ritmo: «Ritmo 1:55 /500 m».
      if (/^\d{1,2}:\d{2}$/.test(texto) && t?.por === 'distancia' && t.cantidad) chips.push(`Ritmo ${texto} /${t.cantidad} ${infoMedida(t.unidad).corta}`);
      else if (texto) chips.push(texto);
    } else if (m.tipo === 'pct') chips.push(`${rango(m.min, m.max)} % de tu máximo`);
    else if (m.tipo === 'int') chips.push(`Intensidad ${rango(m.min, m.max)} %`);
    else if (m.tipo === 'rpe') chips.push(`RPE ${rango(m.min, m.max)}`);
    else if (m.tipo === 'rir') chips.push(`RIR ${rango(m.min, m.max)}`);
    else if (m.tipo === 'zona') chips.push(`Zona ${rango(m.min, m.max)}`);
    else if (m.tipo === 'w') chips.push(`${rango(m.min, m.max)} W`);
    else if (m.tipo === 'ritmo') chips.push(`Ritmo ${m.min === m.max || m.max == null ? reloj(m.min) : `${reloj(m.min)}–${reloj(m.max)}`} /km`);
    else if (m.tipo === 'nado') chips.push(`Ritmo ${m.min === m.max || m.max == null ? reloj(m.min) : `${reloj(m.min)}–${reloj(m.max)}`} /100 m`);
  }
  // Sin peso y por reps: «Peso corporal» (situación 6). Con un % sin máximo anotado, los kilos no salen pero sí lleva peso: no se dice nada.
  if (!conPeso && !kilos && (t?.unidad === 'reps' || t?.unidad === 'cluster')) chips.push('Peso corporal');
  if (paso.limiteSeg) chips.push(`En menos de ${paso.limiteSeg < 60 ? `${paso.limiteSeg} s` : reloj(paso.limiteSeg)}`);
  return chips;
}

/* ------------------------------------------------------------------ */
/* Abajo: «Serie 2 de 4» y las rayitas
/* ------------------------------------------------------------------ */

const esEjercicio = (p) => p?.tipo === 'ejercicio' || p?.tipo === 'reloj';

/** Los ejercicios del día en orden (por `idx`; un Set con reloj es uno): para «Ejercicio 3 de 6». */
function ejerciciosDelDia(plan) {
  const vistos = [];
  for (const p of plan.pasos) {
    if (!esEjercicio(p) || p.opcional) continue;
    const llave = p.tipo === 'reloj' ? `r.${p.clave}` : `e.${p.idx ?? p.clave}`;
    if (!vistos.includes(llave)) vistos.push(llave);
  }
  return vistos;
}
const llaveDeEjercicio = (p) => (p.tipo === 'reloj' ? `r.${p.clave}` : `e.${p.idx ?? p.clave}`);

/** ¿Es superserie? (un Set con más de un ejercicio que se hacen seguidos, sin descanso entre ellos). */
const esSuperserie = (p) => (p?.ejerciciosEnSerie ?? 1) > 1;

/**
 * El pie de un paso de trabajo: `{ pie, barritas: { total, hechas, llena } }`.
 * `hechas`: cuántas rayitas van en blanco (la actual incluida, como en el dibujo). `llena`: la rayita `hechas` se llena con el tiempo (descanso o por tiempo).
 */
function pieDeSerie(plan, paso, { porTiempo = false } = {}) {
  if ((paso.vueltas ?? 1) > 1) {
    const total = paso.vueltas;
    const v = paso.vuelta ?? 1;
    const pie = esSuperserie(paso) ? `Superserie · vuelta ${v} de ${total}` : `Serie ${v} de ${total}`;
    return porTiempo ? { pie, barritas: { total, hechas: v - 1, llena: true } } : { pie, barritas: { total, hechas: v, llena: false } };
  }
  const lista = ejerciciosDelDia(plan);
  const k = Math.max(0, lista.indexOf(llaveDeEjercicio(paso)));
  const total = Math.max(1, lista.length);
  return porTiempo ? { pie: `Ejercicio ${k + 1} de ${total}`, barritas: { total, hechas: k, llena: true } } : { pie: `Ejercicio ${k + 1} de ${total}`, barritas: { total, hechas: k + 1, llena: false } };
}

/** El pie de un descanso: cuenta las series del que sigue o, si cambia de ejercicio, los ejercicios del día. La rayita que sigue se llena con el tiempo. */
function pieDeDescanso(plan, siguiente, cambia) {
  if (!siguiente) return { pie: '', barritas: null };
  if (!cambia && (siguiente.vueltas ?? 1) > 1) {
    const v = siguiente.vuelta ?? 1;
    return { pie: esSuperserie(siguiente) ? `Superserie · vuelta ${v} de ${siguiente.vueltas}` : `Serie ${v} de ${siguiente.vueltas}`, barritas: { total: siguiente.vueltas, hechas: v - 1, llena: true } };
  }
  const lista = ejerciciosDelDia(plan);
  const k = Math.max(0, lista.indexOf(llaveDeEjercicio(siguiente)));
  return { pie: `Ejercicio ${k + 1} de ${Math.max(1, lista.length)}`, barritas: { total: Math.max(1, lista.length), hechas: k, llena: true } };
}

/**
 * LOS CÍRCULOS (25 dic 2026): `{ total, ahora, llena }`. Cuentan series, vueltas o tramos del ejercicio, NUNCA ejercicios del día: uno de una sola serie lleva un círculo.
 * `ahora`: la que toca, desde 1 (las de antes van hechas). `llena`: se llena con el tiempo (`desdeMs` a `finMs`). `que`: cómo se llama si no es «Serie» (VoiceOver).
 */
export function circulosDe(paso, llena = false) {
  if (!paso) return null;
  const [total, ahora, que] = paso.tramos > 1 ? [paso.tramos, paso.tramo, 'Tramo']
    : paso.sprints > 1 ? [paso.sprints, paso.sprint, paso.pieza === 'int:series' ? null : 'Sprint']
      : (paso.vueltas ?? 1) > 1 ? [paso.vueltas, paso.vuelta, esSuperserie(paso) ? 'Vuelta' : null] : [1, 1, null];
  return { total, ahora: ahora ?? 1, llena, ...(que ? { que } : null) };
}

/** Los ejercicios distintos de unos pasos ya hechos (con al menos una serie). El mismo nombre dos veces en el día cuenta uno; la lista (Running…) cuenta uno por renglón. */
export function ejerciciosDistintos(pasos) {
  const vistos = new Set();
  for (const p of pasos ?? []) {
    if (!esEjercicio(p)) continue;
    const suyos = p.tipo === 'reloj' && p.miembros?.length ? p.miembros : [p];
    for (const x of suyos) {
      const nombre = String(x.nombre ?? '').trim().toLowerCase();
      vistos.add(p.deLaLista || !nombre ? `i.${x.idx ?? p.clave}` : `n.${nombre}`);
    }
  }
  return vistos.size;
}

/** Lo de abajo en el final: «9 ejercicios · 52 min». */
export const resumenDelFinal = ({ minutos = 0, ejercicios = 0 } = {}) => [
  ejercicios > 0 ? `${ejercicios} ${ejercicios === 1 ? 'ejercicio' : 'ejercicios'}` : null, minutos > 0 ? `${minutos} min` : null,
].filter(Boolean).join(' · ');

/* ------------------------------------------------------------------ */
/* Las tarjetas
/* ------------------------------------------------------------------ */

/** Qué viene al marcar este paso: `{ que: 'descanso' | 'serie' | 'final', paso? }`. En el mismo orden que `colaDeLaTarjeta`; `que` decide el movimiento de la tarjeta. */
function despuesDe(plan, paso) {
  for (let k = (paso.i ?? plan.pasos.indexOf(paso)) + 1; k < plan.pasos.length; k += 1) {
    const p = plan.pasos[k];
    if (p.opcional) continue;
    if (esEjercicio(p)) return { que: 'serie', paso: p };
    if (p.tipo === 'descanso' && trabajoDespuesDe(plan, k)) return { que: 'descanso' };
  }
  return { que: 'final' };
}

/**
 * BISERIE, TRISERIE O CIRCUITO: a qué grupo pertenece el paso (`{}` si es un ejercicio normal). Mientras `grupo` no cambie, la tarjeta mide lo mismo y los círculos son los
 * mismos; `nombresDelGrupo` sirve para escribir todos los nombres del mismo tamaño.
 */
function grupoDe(plan, paso) {
  if (paso?.tipo !== 'ejercicio' || !esSuperserie(paso)) return {};
  const suyos = plan.pasos.filter((p) => p.tipo === 'ejercicio' && p.serie === paso.serie).map((p) => p.nombre || 'Ejercicio');
  return { grupo: `s${paso.serie}`, nombresDelGrupo: [...new Set(suyos)] };
}

/** El renglón de abajo en un grupo, siempre: «Luego: Back Squat · 8–10 reps», «Luego: descanso» o «Luego: fin del entreno». */
function luegoDe({ que, paso }) {
  if (que === 'descanso') return 'Luego: descanso';
  return paso ? `Luego: ${[paso.nombre || 'Ejercicio', enCorto(paso)].filter(Boolean).join(' · ')}` : 'Luego: fin del entreno';
}

/** La nota va en un renglón: con esto sobra, y una muy larga no se acerca al tope de 4 KB. */
const enUnRenglon = (nota) => { const t = String(nota ?? '').trim().split('\n')[0]; return t.length > 120 ? `${t.slice(0, 119)}…` : t; };

/** El siguiente paso de trabajo después de `i` (se salta descansos y notas). */
function trabajoDespuesDe(plan, i) {
  for (let k = i + 1; k < plan.pasos.length; k += 1) if (esEjercicio(plan.pasos[k])) return plan.pasos[k];
  return null;
}
/** ¿Es el último paso de trabajo del plan (sin contar opcionales)? */
function esElUltimoDelPlan(plan, paso) {
  for (let k = (paso.i ?? plan.pasos.indexOf(paso)) + 1; k < plan.pasos.length; k += 1) if (esEjercicio(plan.pasos[k]) && !plan.pasos[k].opcional) return false;
  return true;
}

/* Los tres campos de siempre de la tarjeta (`titulo`, `detalle`, `tipo`) van también: la parte nativa los pide para leer una tarjeta (sin ellos, no la entiende)
   y la isla los usa si algo falla. */
const conLoDeSiempre = (t) => ({
  ...t, titulo: t.ejercicio, detalle: t.siguiente ?? t.pie ?? '', tipo: t.estado === ESTADOS.descanso ? 'descanso' : 'trabajo',
});

/** «Sentadilla · serie 3 de 4 · 8 × 80 kg»: el paso que toca, en una línea (el naranja y el aviso). */
export function lineaDelPaso(paso, kilos = null) {
  if (!paso) return '';
  const serie = (paso.vueltas ?? 1) > 1 ? `serie ${paso.vuelta} de ${paso.vueltas}` : '';
  return [paso.nombre, serie, enCorto(paso, kilos)].filter(Boolean).join(' · ');
}

/**
 * La tarjeta de un paso de trabajo (azul). `ultimo`: es el último que queda (situación 13). `cuenta`: la del paso por tiempo, si ya corre
 * (`{ desde, fin }` en milisegundos). `kilos` y `conPeso`: como en la pantalla del paso.
 */
export function tarjetaDeSerie(plan, paso, { kilos = null, conPeso = true, ultimo = false, cuenta = null } = {}) {
  const porTiempo = paso.termina?.por === 'tiempo';
  const corriendo = porTiempo && cuenta?.fin ? cuenta : null;
  const sigueEnGrupo = esSuperserie(paso) ? trabajoDespuesDe(plan, paso.i ?? plan.pasos.indexOf(paso)) : null;
  const luego = sigueEnGrupo && sigueEnGrupo.serie === paso.serie && sigueEnGrupo.vuelta === paso.vuelta ? sigueEnGrupo : null;
  const { pie, barritas } = pieDeSerie(plan, paso, { porTiempo: !!corriendo });
  const despues = despuesDe(plan, paso);
  const grupo = grupoDe(plan, paso);
  const tarjeta = {
    estado: ESTADOS.serie,
    clave: paso.clave,
    ejercicio: paso.nombre || 'Ejercicio',
    // Por tiempo y corriendo, lo grande es la cuenta (`finMs`); si aún no corre, «45 s» como cualquier cantidad.
    queHacer: corriendo ? [] : queHacerDe(paso, kilos),
    chips: chipsDe(paso, { kilos, conPeso }),
    nota: enUnRenglon(paso.nota) || null,
    siguiente: luego ? `Luego: ${[luego.nombre, enCorto(luego)].filter(Boolean).join(' · ')}` : null,
    pie,
    barritas,
    etiqueta: ultimo ? 'Última serie del entreno' : null,
    porTiempo,
    superserie: !!luego,
    // Lo que dice el naranja cuando se acaba un paso por tiempo (situación 12, «lo mismo cuando acaba un paso por tiempo»).
    vencido: corriendo ? lineaDelPaso(paso, kilos) : null,
    circulos: circulosDe(paso, !!corriendo),
    despues: despues.que,
    ...grupo,
    ...(grupo.grupo ? { luego: luegoDe(despues) } : null),
  };
  // Al vencer, el iPhone pinta el naranja con la app dormida: lo que pedía («45 seg») ya va aquí.
  if (corriendo) { tarjeta.finMs = corriendo.fin; tarjeta.desdeMs = corriendo.desde; tarjeta.alVencer = { nombre: tarjeta.ejercicio, queHacer: queHacerDe(paso, kilos), circulos: circulosDe(paso) }; }
  return conLoDeSiempre(tarjeta);
}

/**
 * La tarjeta de un descanso (verde). `descanso`: `{ fin, desde }` si cuenta hacia atrás (si no, cuenta hacia arriba desde `desde`). `anterior`: el paso que se
 * acaba de hacer (para saber si cambia de ejercicio). `siguiente`: el que sigue, con sus `kilosSiguiente`.
 */
export function tarjetaDeDescanso(plan, paso, { anterior = null, siguiente = null, kilosSiguiente = null, descanso = null } = {}) {
  const cambia = !!siguiente && !!anterior && llaveDeEjercicio(siguiente) !== llaveDeEjercicio(anterior) && !(esSuperserie(siguiente) && siguiente.serie === anterior.serie);
  const { pie, barritas } = pieDeDescanso(plan, siguiente, cambia);
  const queSigue = siguiente ? [siguiente.nombre, enCorto(siguiente, kilosSiguiente)].filter(Boolean).join(' · ') : '';
  const tarjeta = {
    estado: ESTADOS.descanso,
    clave: paso.clave,
    ejercicio: 'Descanso',
    queHacer: [],
    chips: [],
    nota: null,
    siguiente: siguiente ? `${cambia ? 'Prepara' : 'Sigue'}: ${queSigue}` : null,
    pie,
    barritas,
    etiqueta: cambia ? 'Descanso · otro ejercicio' : 'Descanso',
    porTiempo: false,
    superserie: false,
    vencido: siguiente ? lineaDelPaso(siguiente, kilosSiguiente) : 'Sigue lo que toca',
    sigue: siguiente ? siguiente.nombre || 'Ejercicio' : null,
    circulos: circulosDe(siguiente, !!descanso?.fin || !!paso.seg),
    ...grupoDe(plan, siguiente),
    alVencer: siguiente ? { nombre: siguiente.nombre || 'Ejercicio', queHacer: siguiente.tipo === 'reloj' ? [] : queHacerDe(siguiente, kilosSiguiente), circulos: circulosDe(siguiente) } : null,
  };
  if (descanso?.fin) { tarjeta.finMs = descanso.fin; tarjeta.desdeMs = descanso.desde ?? null; } else if (descanso?.desde) tarjeta.inicioMs = descanso.desde;
  return conLoDeSiempre(tarjeta);
}

/**
 * La misma tarjeta, EN PAUSA (gris, con ▶). `datos`: lo que la isla dice en pausa (`titulo`, `detalle`). `tiempos`: los de `tiemposAlPausar`. Sin horas que corran: el
 * tiempo va fijo donde se quedó (`quietoS`, de `quietoDeS` en total).
 */
export function tarjetaEnPausa(tarjeta, datos, tiempos) {
  const { finMs, inicioMs, desdeMs, aviso: _aviso, alVencer: _alVencer, ...quieta } = tarjeta;
  const desde = desdeMs ?? (tarjeta.estado === ESTADOS.descanso ? inicioMs : null);
  const seg = (ms) => Math.max(0, Math.round(ms / 1000));
  return {
    ...quieta, estado: ESTADOS.pausa, queEra: tarjeta.estado, titulo: datos.titulo, detalle: datos.detalle, tipo: 'pausa',
    ...(finMs ? { quietoS: seg(finMs - tiempos.pausadaEn), ...(desde ? { quietoDeS: seg(finMs - desde) } : null) } : desde ? { quietoS: seg(tiempos.pausadaEn - desde) } : null),
  };
}

/** La tarjeta del final (gris): «9 ejercicios · 52 min» (`ejercicios`: los que hizo, no los planeados). Se queda unos minutos en la pantalla bloqueada y se quita sola. */
export function tarjetaDeTerminado(nombre, { minutos = 0, series = 0, ejercicios = 0 } = {}) {
  const queHacer = [];
  if (minutos > 0) queHacer.push({ t: String(minutos) }, { t: ' min', u: true });
  if (series > 0) { if (queHacer.length) queHacer.push({ t: ' · ' }); queHacer.push({ t: String(series) }, { t: series === 1 ? ' serie' : ' series', u: true }); }
  return conLoDeSiempre({
    estado: ESTADOS.terminado, clave: 'fin', ejercicio: nombre || 'Entreno', queHacer, chips: [], nota: null, siguiente: 'Toca para ver tu resumen',
    pie: '', barritas: null, etiqueta: 'Entreno terminado', porTiempo: false, superserie: false, vencido: null,
    ejercicios, resumen: resumenDelFinal({ minutos, ejercicios }),
  });
}

/**
 * La cola para la parte nativa: los próximos pasos DESPUÉS del actual (`desde`, su índice en `plan.pasos`), ya armados y en orden. Un descanso lleva
 * `seg` (el iPhone le pone la hora de fin al tocar «✓») y su `aviso` (título y texto del aviso de 3 segundos). Un Set con reloj no se lleva desde la
 * pantalla bloqueada: su tarjeta va con `abrir` (el botón abre la app) y ahí se acaba la cola. Si se llega al final, va la tarjeta del terminado con
 * `series` y `ejercicios` (los que habrá hecho); los minutos los pone el iPhone. `hechas`: las series que ya lleva; `pasosHechos`: sus pasos. `kilosDe(p)` y `conPesoDe(p)`: como en la página.
 */
export function colaDeLaTarjeta(plan, desde, { kilosDe = () => null, conPesoDe = () => true, nombre = 'Entreno', hechas = 0, pasosHechos = [] } = {}) {
  const cola = [];
  const suyos = [...pasosHechos];
  const actual = plan.pasos[desde];
  let series = hechas + (esEjercicio(actual) ? 1 : 0);
  if (esEjercicio(actual)) suyos.push(actual);
  for (let k = desde + 1; k < plan.pasos.length; k += 1) {
    if (cola.length >= PASOS_EN_COLA) return cola;
    const p = plan.pasos[k];
    if (p.opcional) continue;
    if (p.tipo === 'reloj') {
      cola.push({ ...tarjetaDeSerie(plan, p, { ultimo: esElUltimoDelPlan(plan, p) }), queHacer: [], siguiente: 'Abre la app para empezar', abrir: true });
      return cola;
    }
    if (esEjercicio(p)) {
      series += 1;
      suyos.push(p);
      cola.push(tarjetaDeSerie(plan, p, { kilos: kilosDe(p), conPeso: conPesoDe(p), ultimo: esElUltimoDelPlan(plan, p) }));
    } else if (p.tipo === 'descanso') {
      const anterior = [...plan.pasos.slice(0, k)].reverse().find(esEjercicio) ?? null;
      const siguiente = trabajoDespuesDe(plan, k);
      // Un descanso al final, sin nada después, no se enseña: el entreno ya acabó.
      if (!siguiente) continue;
      const t = tarjetaDeDescanso(plan, p, { anterior, siguiente, kilosSiguiente: kilosDe(siguiente) });
      if (p.seg) { t.seg = p.seg; t.aviso = avisoDelDescanso(siguiente, kilosDe(siguiente)); }
      cola.push(t);
    }
  }
  cola.push({ ...tarjetaDeTerminado(nombre, { series, ejercicios: ejerciciosDistintos(suyos) }), series });
  return cola;
}

/** El aviso de 3 segundos de un descanso: «Descanso: 3 segundos» · «Sigue: Sentadilla · serie 3 de 4 · 8 × 80 kg». */
export function avisoDelDescanso(siguiente, kilos = null) {
  return { titulo: 'Descanso: 3 segundos', cuerpo: siguiente ? `Sigue: ${lineaDelPaso(siguiente, kilos)}` : 'Se acaba el descanso.' };
}

/** El aviso de 3 segundos de un paso por tiempo: «Plancha: 3 segundos» · «Serie 2 de 3». */
export function avisoDelPasoPorTiempo(paso) {
  const serie = (paso?.vueltas ?? 1) > 1 ? `Serie ${paso.vuelta} de ${paso.vueltas}` : 'Se acaba el tiempo.';
  return { titulo: `${paso?.nombre || 'Tiempo'}: 3 segundos`, cuerpo: serie };
}

/* ------------------------------------------------------------------ */
/* Lo que se tocó en la pantalla bloqueada, de vuelta en la página
/* ------------------------------------------------------------------ */

/**
 * EN PAUSA (24 dic 2026, el botón ▶ de la tarjeta): cómo iban los tiempos JUSTO al pausar, `{ pausadaEn, descanso: { fin?, desde }, cuenta: { fin, desde } | null }`, o `null` si nada
 * está en pausa. La tarjeta que sigue a la pausa se deja armada con esas horas; al tocar ▶ con el teléfono bloqueado, la parte nativa solo las corre lo que duró la pausa.
 */
export function tiemposAlPausar(plan, entreno, paso) {
  const av = leeAvance(entreno);
  const pausadaEn = av.enPausaDesde ?? av.pausas[paso?.clave] ?? null;
  if (pausadaEn === null) return null;
  const sinPausa = sigueDeLaPausa(plan, entreno, pausadaEn);
  const d = vistaDelEntreno(plan, sinPausa, pausadaEn).descanso;
  const c = cuentaDe(paso, sinPausa, pausadaEn);
  return {
    pausadaEn,
    descanso: d ? { ...(d.fin && !d.vencido ? { fin: d.fin } : null), desde: d.desde } : null,
    cuenta: c && !c.vencido ? { fin: c.fin, desde: c.desde } : null,
  };
}

/**
 * Aplica al registro lo que el atleta tocó en la tarjeta con el teléfono bloqueado: `acciones` = `[{ accion: 'serieHecha'|'empezarYa'|'mas15'|'seguir', clave, t }]`,
 * en el orden en que pasaron (las anota la parte nativa). Cada una con SU hora: la serie queda hecha cuando se tocó «✓», no cuando se abrió la app, y su
 * descanso empezó ahí (igual que en la tarjeta). «Que nunca se pierda una serie marcada desde la pantalla bloqueada.»
 *
 * Es seguro repetirla: una serie ya marcada no se vuelve a marcar, y «+15» solo suma si ese descanso es el que va. Una acción de un paso que ya no existe
 * (el coach cambió el plan) se ignora. Escribe también el registro de siempre (`exercises[idx]`: reps y peso planeados), como el «Listo» de la página.
 * `real` (`{ reps, kg, seg }`, solo del reloj): lo que la persona cambió en esa serie; se anota en lugar de lo del plan.
 * `kilosDe(p)` → `{ kg }` o `null`; `conPesoDe(p)` → si el ejercicio lleva peso.
 */
export function aplicaAcciones(plan, registro, acciones, { kilosDe = () => null, conPesoDe = () => false } = {}) {
  let r = registro ?? {};
  for (const a of acciones ?? []) {
    const t = Number(a?.t);
    if (!a?.clave || !(t > 0)) continue;
    const p = plan.pasos.find((x) => x.clave === a.clave);
    if (!p) continue;
    const av = leeAvance(r.entreno);
    // ▶ en la tarjeta en pausa (24 dic 2026): sigue a la hora en que se tocó. Si la pausa de ahora empezó después, ese toque era de otra.
    if (a.accion === 'seguir') {
      const desde = av.enPausaDesde ?? av.pausas[p.clave];
      if (desde !== undefined && desde <= t) r = { ...r, entreno: sigueDeLaPausa(plan, r.entreno, t) };
      continue;
    }
    if (a.accion === 'mas15') {
      if (p.tipo === 'descanso' && !av.hechos[p.clave]) r = { ...r, entreno: masDescanso(plan, r.entreno, 15) };
      continue;
    }
    if (a.accion !== 'serieHecha' && a.accion !== 'empezarYa') continue;
    if (av.hechos[p.clave]) continue;
    r = { ...r, entreno: marcaListo(plan, r.entreno, t, a.real, p.clave) };
    if (p.tipo === 'ejercicio' && p.idx !== undefined) {
      const dato = exDataTrasListo({ paso: p, exData: r.exercises?.[p.idx], kgPlaneados: kilosDe(p)?.kg ?? null, conPeso: !!conPesoDe(p), real: a.real });
      if (dato) r = { ...r, exercises: { ...(r.exercises || {}), [p.idx]: dato } };
    }
  }
  return r;
}
