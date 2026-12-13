/* LAS SEMANAS DE LA TIRA DE «ENTRENAR» (12 dic 2026): las mismas que en Home. La página 0 es esta semana y las demás, las que le quedan al plan; con equipo, hasta donde llegue
   el programa que más lejos va (`equipo`). Una rutina que se repite tiene una sola. Una semana de ANTES (solo se llega por «Ver todo el programa») es una página negativa.

   Cada semana del plan tiene un lugar fijo contado desde donde va el atleta, así que la página sale de la semana que se mira y no hay que guardarla. Solo hay un caso en que no basta:
   con equipo, cuando el programa del coach ya se acabó (o es una rutina) y el del fisio sigue. Ahí varias páginas enseñan la misma semana del coach: `mas` dice cuántas van de más.
   Sin React. Prueba: `scripts/prueba-tira-de-entrenar.mjs`. */
import { diasDeLaSemana, esDescanso, semanasPorDelante } from './training-utils.js';

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** El mismo día de la semana que `hoy`, `n` semanas después (o antes). */
export function fechaDePagina(n, hoy = new Date()) {
  const d = new Date(hoy);
  d.setDate(d.getDate() + n * 7);
  return d;
}

/** Cuántas semanas de calendario hay de la semana de `hoy` a la de `fecha`. */
export function paginaDeFecha(fecha, hoy = new Date()) {
  const lunes = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate() - ((x.getDay() + 6) % 7));
  return Math.round((lunes(fecha) - lunes(hoy)) / (7 * 86400000));
}

/**
 * `plan`: sus fases · `cursor`: dónde va · `equipo`: las semanas que le quedan al programa que más lejos llega (0 sin equipo).
 * Devuelve `{ hasta, semanaDe(n), paginaDe({ phase, week, mas }) }`: la última página, la semana del plan de una página (`{ phase, week, mas }`) y la página de una semana.
 */
export function semanasDeEntrenar({ plan, kind, cursor, equipo = 0 }) {
  const lista = (plan ?? []).flatMap((phase) => (phase.weekData ?? []).map((week) => ({ phase, week })));
  const semanal = kind === 'weekly';
  const lugar = (faseId, semana) => (semanal ? 0 : lista.findIndex((x) => x.phase.id === faseId && x.week.num === semana));
  const ultima = semanal ? 0 : lista.length - 1;
  const aqui = cursor || semanal ? lugar(cursor?.phaseId, cursor?.weekNum) : -1;
  const hasta = Math.max(semanal || aqui < 0 ? 0 : semanasPorDelante(plan, cursor), equipo);
  return {
    hasta,
    semanaDe: (n) => {
      const i = Math.max(0, aqui) + n;
      const s = lista[Math.max(0, Math.min(ultima, i))];
      return s ? { ...s, mas: Math.max(0, i - ultima) } : null;
    },
    paginaDe: (vista) => {
      const i = vista?.week ? lugar(vista.phase?.id, vista.week.num) : -1;
      return i < 0 || aqui < 0 ? 0 : Math.min(hasta, i - aqui + (vista.mas ?? 0));
    },
  };
}

/** La posición del primer día con sesión (de lunes a domingo, sin contar descansos); `null` si la semana no trae ninguna. */
export function primerDiaConSesion(week) {
  const dias = diasDeLaSemana(week);
  for (const clave of DIAS) {
    const i = dias.findIndex((d) => d?.day === clave && !esDescanso(d));
    if (i >= 0) return i;
  }
  return null;
}

/**
 * Qué día se ve, arriba del título: «Hoy · sábado 12 de diciembre»; otro día, «Jueves 10 de diciembre», y en otra semana, además su número («· Semana 4»), contado desde el
 * principio del plan, como «vas en la 3» de la hoja del programa. `fecha` null (una semana sin días): solo su número.
 */
export function textoDelDia({ fecha, esHoy = false, semana = null }) {
  const parte = (o) => fecha.toLocaleDateString('es-MX', o);
  const dia = fecha ? `${parte({ weekday: 'long' })} ${fecha.getDate()} de ${parte({ month: 'long' })}` : '';
  if (esHoy) return `Hoy · ${dia}`;
  return [dia.charAt(0).toUpperCase() + dia.slice(1), semana ? `Semana ${semana}` : ''].filter(Boolean).join(' · ');
}
