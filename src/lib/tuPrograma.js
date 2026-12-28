/* «TUS PROGRAMAS» Y LO DE ADENTRO DE UNO (14 dic 2026, diseño https://claude.ai/artifact/JAKCM1LML16THWtVD1i5vp, tableros 1 y 2). Lo puro: qué programas salen, cuánto lleva cada
   uno esta semana, en qué fase va y qué fecha tiene cada semana. Nadie es «el principal»: cada programa se cuenta solo, con su propio puntero.
   Prueba: `scripts/prueba-tu-programa.mjs`. */
import {
  abreEl, cambiosDePrograma, duenoDelPrograma, planConSuPuntero, programasAparte, rolDelPrograma, semanaUnificada,
} from '@/lib/programas';
import { aFecha, fechaCorta, fechasDeSemana, lineaDelPlan, lunesDePosicion, posicionEnFecha } from '@/lib/cambiosDeDia';
import { lunesDe, sumaDias } from '@/lib/metricas/forma';
import { claveDeDia, esDescanso } from '@/lib/training-utils';
import { diaDe } from '@/lib/semanasDelPlan';

/** Los programas de la lista, en el orden de `programas`: el abierto (`abierto`, su id) y los aparte. Lo pegado no: ya va adentro del que sigue. Los guardados ni llegan aquí. */
export function programasEnLista(programas, abierto) {
  const aparte = new Set(programasAparte(programas, abierto));
  return (programas ?? []).filter((p) => p.id === abierto || aparte.has(p));
}

/** Un programa y lo que otros le pegaron a sus días. */
export const conLoPegado = (programa, programas) => [{ ...programa, altaEn: null }, ...(programas ?? []).filter((p) => p.sobre && !p.altaEn && p.sigueA?.id === programa.id)];

/** ¿Cuenta en la suma de la semana? Uno vencido, en preparación o de quien ya dio de alta no manda sesiones. */
export const mandaSesiones = (programa) => !!programa?.hasPlan && !programa.altaEn;

/** `{ hechas, total }` de ESTA semana de un programa, con lo que le pegaron y lo que el atleta cambió de día. */
export function cuentaDeEstaSemana(programa, programas, store, hoy = new Date()) {
  const fuentes = semanaUnificada(conLoPegado(programa, programas), store, { hoy, calendario: true }).flatMap((d) => d.fuentes.filter((f) => !f.descanso));
  return { hechas: fuentes.filter((f) => f.hecha).length, total: fuentes.length };
}

/* ---- De quién es ---- */

const pesos = (n) => `$${Number(n).toLocaleString('es-MX')}`;
/** «Membresía · $349 al mes», «Tuyo para siempre», «Cancelada · la tienes hasta el 12 ene». Solo de uno comprado. */
export function textoDeCompra(compra) {
  if (compra?.tipo !== 'membresia') return 'Tuyo para siempre';
  const hasta = compra.periodoHasta ? diaDe(compra.periodoHasta) : null;
  if (compra.canceladaEn) return hasta ? `Cancelada · la tienes hasta el ${fechaCorta(hasta)}` : 'Membresía cancelada';
  return compra.precio ? `Membresía · ${pesos(compra.precio)} al mes` : 'Membresía';
}
// Las dos apps se arman con `VITE_SIN_COBROS=1`. Con `typeof` porque las pruebas leen este archivo sin Vite.
const SIN_COBROS = typeof __SIN_COBROS__ !== 'undefined' && __SIN_COBROS__;
/** De uno de la vitrina: «De Laura Paz». Lo que paga, solo si lo pagó y a quien mira le tocan los cobros (`conCobros`, ver `lib/etapa.js`). */
function deLaVitrina(programa, conCobros) {
  if (!SIN_COBROS && conCobros && programa.compra?.precio > 0) return textoDeCompra(programa.compra);
  const nombre = programa.profesional?.full_name;
  return nombre ? `De ${nombre}` : '';
}
/** La línea de la lista: «Andrés Tovar · coach», «De Laura Paz». */
export function quienEnLaLista(programa, coach, conCobros = false) {
  if (programa.comprado) return deLaVitrina(programa, conCobros);
  const nombre = duenoDelPrograma(programa, coach)?.full_name;
  return [nombre, rolDelPrograma(programa)].filter(Boolean).join(' · ');
}
/** La etiqueta de la tarjeta azul: «Tu coach · Andrés Tovar». */
export function etiquetaDeLaTarjeta(programa, coach, conCobros = false) {
  if (programa.comprado) return deLaVitrina(programa, conCobros);
  if (programa.propio) return 'Creado por ti'; // un profesional en modo atleta (27 dic 2026)
  return [`Tu ${rolDelPrograma(programa)}`, duenoDelPrograma(programa, coach)?.full_name].filter(Boolean).join(' · ');
}

/* ---- Dónde va ---- */

const linea = (programa, store) => (programa?.hasPlan ? lineaDelPlan(planConSuPuntero(programa, store)) : null);
// El número de la última semana de una fase: un plan comprado que se empezó a la mitad trae sus semanas 3 y 4, y va en la «3 de 4».
const ultimaDe = (phase) => Math.max(phase.weekData.length, ...phase.weekData.map((w) => Number(w.num) || 0));

/** Cómo se llama una semana: «Fuerza máxima · semana 2» (`conTotal`: «… de 4»), o contada de corrido si el plan no enseña fases. */
export function nombreDeSemana(programa, l, pos, conTotal = false) {
  const s = l.semanas[pos];
  if (l.semanal) return 'Se repite cada semana';
  if (programa.estructura === 'semanas') return `Semana ${pos + 1}${conTotal ? ` de ${l.semanas.length}` : ''}`;
  return `${s.phase.name} · semana ${s.week.num}${conTotal ? ` de ${ultimaDe(s.phase)}` : ''}`;
}

/** `{ pausa, pos, texto }`: la línea de la tarjeta azul. `pos`: la semana en que va (-1: todavía no empieza; más allá de la última: ya terminó). */
export function dondeVaElPrograma(programa, store, hoy = new Date()) {
  const l = linea(programa, store);
  if (!l) return { pausa: false, pos: -1, texto: '' };
  if (l.semanal) return { pausa: l.pausa, pos: 0, texto: 'Se repite cada semana' };
  if (l.pausa) {
    const s = l.semanas[l.pos];
    return { pausa: true, pos: l.pos, texto: `En pausa · ${programa.estructura === 'semanas' ? `Semana ${l.pos + 1}` : s.phase.name}` };
  }
  const pos = posicionEnFecha(l, claveDeDia(hoy));
  if (pos < 0) return { pausa: false, pos: -1, texto: `Empieza el ${fechaCorta(lunesDePosicion(l, 0))}` };
  if (pos >= l.semanas.length) return { pausa: false, pos, texto: 'Terminado' };
  return { pausa: false, pos, texto: nombreDeSemana(programa, l, pos, true) };
}

/**
 * Las fases con UNA palabra cada una: `[{ phase, estado, texto }]`. `estado`: 'completada' · 'aqui' · 'pausa' (va aquí, en pausa) · 'viene' (con la fecha en que empieza; en pausa,
 * sin fecha) · 'cerrada' (de un plan comprado: «Se abre el 14 dic»).
 */
export function fasesDelPrograma(programa, store, hoy = new Date()) {
  const l = linea(programa, store);
  if (!l) return [];
  const { pos, pausa } = dondeVaElPrograma(programa, store, hoy);
  let primera = 0;
  return programa.phases.filter((f) => f.weekData?.length).map((phase) => {
    const desde = primera;
    const hasta = desde + phase.weekData.length - 1;
    primera = hasta + 1;
    if (hasta < pos) return { phase, estado: 'completada', texto: 'Completada' };
    if (desde <= pos) return pausa ? { phase, estado: 'pausa', texto: 'En pausa' } : { phase, estado: 'aqui', texto: 'Vas aquí' };
    if (phase.weekData[0].bloqueada) return { phase, estado: 'cerrada', texto: `Se abre el ${fechaCorta(abreEl(programa, store, desde))}` };
    return { phase, estado: 'viene', texto: pausa ? '' : fechaCorta(lunesDePosicion(l, desde)) };
  });
}

/**
 * Las semanas de una fase (o de todo el plan, sin `faseId`): `[{ pos, phase, week, nombre, lunes, fechas, esAqui, viene, cerrada }]`. `lunes` es `null` si no tiene fecha (lo que
 * sigue de un plan en pausa). `fechas`: «30 nov – 6 dic», «Se abre el 14 dic» (`cerrada`) o «Sin fecha».
 */
export function semanasDelPrograma(programa, store, faseId = null, hoy = new Date()) {
  const l = linea(programa, store);
  if (!l || l.semanal) return [];
  const { pos: aqui, pausa } = dondeVaElPrograma(programa, store, hoy);
  return l.semanas.map(({ phase, week }, pos) => {
    const cerrada = !!week.bloqueada;
    const lunes = pausa && pos > aqui ? null : lunesDePosicion(l, pos);
    return {
      pos, phase, week, cerrada, lunes, esAqui: pos === aqui, viene: pos > aqui,
      nombre: `Semana ${programa.estructura === 'semanas' ? pos + 1 : week.num}`,
      fechas: cerrada ? `Se abre el ${fechaCorta(abreEl(programa, store, pos))}` : lunes ? fechasDeSemana(lunes) : 'Sin fecha',
    };
  }).filter((s) => !faseId || s.phase.id === faseId);
}

/**
 * Los días con sesiones de una semana: `[{ clave, numero, fecha, fuentes }]` (`fuentes`: las de `semanaUnificada`). Sin `lunes` (un plan en pausa, lo que sigue) salen los del
 * plan, sin fecha.
 */
export function diasDeLaSemanaDelPrograma(programa, programas, store, semana) {
  const suyos = conLoPegado(programa, programas);
  if (semana.lunes) return semanaUnificada(suyos, store, { hoy: aFecha(semana.lunes), calendario: true }).map((d) => ({ ...d, fuentes: d.fuentes.filter((f) => !f.descanso) })).filter((d) => d.fuentes.length);
  const dias = new Map();
  (semana.week.days ?? []).forEach((day, idx) => {
    if (esDescanso(day)) return;
    if (!dias.has(day.day)) dias.set(day.day, { clave: day.day, numero: null, fecha: null, fuentes: [] });
    dias.get(day.day).fuentes.push({ programa, phase: semana.phase, week: semana.week, idx, day, id: `${semana.phase.id}-w${semana.week.num}-d${idx}`, hecha: false, descanso: false });
  });
  const orden = ['Lun', 'Mar', 'Mié', 'Mie', 'Jue', 'Vie', 'Sáb', 'Sab', 'Dom'];
  return [...dias.values()].sort((a, b) => orden.indexOf(a.clave) - orden.indexOf(b.clave));
}

/** ¿Hay entrenos cambiados de día que todavía no llegan? Al mover o pausar el plan se regresan al suyo: se avisa antes. */
export const conCambiosPendientes = (programa, programas, store, hoy = new Date()) => conLoPegado(programa, programas)
  .some((p) => [...cambiosDePrograma(p, store).values()].some((c) => c.a >= claveDeDia(hoy)));

/** El lunes de esta semana y el de `n` semanas después. */
export const lunesDeHoy = (hoy = new Date(), n = 0) => sumaDias(lunesDe(claveDeDia(hoy)), 7 * n);
