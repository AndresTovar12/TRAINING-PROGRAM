/**
 * EN QUÉ VAS: el mismo dato en todas las pantallas del entreno (Andrés, 23 nov 2026: «hay una incongruencia… en Back Squat tienes un componente
 * que te indica serie 1 de 3… no entiendo por qué existe esa diferencia»). Antes salía de 4 formas distintas; ahora todas lo piden aquí y lo pinta
 * `EnQueVas.jsx`.
 *
 * `{ rotulo, n, de, extra }` o `null` si el paso no se repite:
 *   · un sprint (de la lista o del Híbrido): «Sprint 2 de 4», y de extra la serie («serie 1 de 3»);
 *   · un tramo de unos intervalos: «Tramo 3 de 8»;
 *   · lo que se repite (Gym, Técnica, Híbrido): «Serie 1 de 3».
 * Palabras: «Serie» es SIEMPRE la vuelta; el bloque del coach es el «Set» (como en el editor).
 */
export function cuentaDelPaso(p) {
  if (!p) return null;
  if (p.sprints > 1) {
    const extra = p.bloques > 1 ? `serie ${p.bloque} de ${p.bloques}` : (p.vueltas > 1 && p.vueltas !== p.sprints ? `serie ${p.vuelta} de ${p.vueltas}` : '');
    return { rotulo: p.pieza === 'int:series' ? 'Serie' : 'Sprint', n: p.sprint, de: p.sprints, extra };
  }
  if (p.tramos > 1 && p.tramo) return { rotulo: 'Tramo', n: p.tramo, de: p.tramos, extra: '' };
  // En una bi-serie, tri-serie o circuito lo que se cuenta es la VUELTA (las letras A, B, C dicen el ejercicio; 1 dic 2026).
  if (p.vueltas > 1) return { rotulo: p.ejerciciosEnSerie > 1 ? 'Vuelta' : 'Serie', n: p.vuelta, de: p.vueltas, extra: '' };
  return null;
}

/* ------------------------------------------------------------------ */
/* Lo que dicen los círculos (1 dic 2026, «ARREGLOS AL ENTRENAR»)       */
/* ------------------------------------------------------------------ */

// «Sprint» y «Tramo» son masculinos: «2 hechos», «Último sprint». «Serie» y «Vuelta», femeninos.
const esMasculino = (rotulo) => /^(sprint|tramo)/i.test(String(rotulo ?? ''));

/** La línea chica bajo los círculos: «Faltan 3», «1 hecha · faltan 2», «Última serie», «12 hechos · faltan 18». Cuenta la que va entre las que faltan. */
export function textoDeAvance(rotulo, n, de) {
  if (!(de > 1) || !(n >= 1)) return '';
  const m = esMasculino(rotulo);
  if (n >= de) return `${m ? 'Último' : 'Última'} ${String(rotulo).toLowerCase()}`;
  const hechas = n - 1;
  const faltan = de - hechas;
  if (hechas === 0) return `Faltan ${faltan}`;
  return `${hechas} ${m ? (hechas === 1 ? 'hecho' : 'hechos') : (hechas === 1 ? 'hecha' : 'hechas')} · faltan ${faltan}`;
}

/** El aviso chico al terminar una: «Serie 1 hecha», «Sprint 2 hecho» (la palomita verde la pone el aviso). */
export function avisoDeHecha(cuenta) {
  if (!cuenta) return '';
  return `${cuenta.rotulo} ${cuenta.n} ${esMasculino(cuenta.rotulo) ? 'hecho' : 'hecha'}`;
}

/** Un tiempo de descanso como lo diría el coach: «30 s», «2 min», «1:30». */
export function tiempoDeDescanso(seg) {
  const s = Math.round(Number(seg) || 0);
  if (s < 60) return `${s} s`;
  if (s % 60 === 0) return `${s / 60} min`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * EL DESCANSO DEL EJERCICIO, para su pastilla (técnica de carrera y donde aplique): qué pasa al terminar ESTA serie. `{ tipo, texto }` o `null`:
 *   · 'camina' / 'trota'  «Regreso caminando» / «Regreso trotando» (el descanso que eligió el coach: no tiene reloj);
 *   · 'tiempo'            «Descanso de 30 s» (el paso que sigue es un descanso con tiempo);
 *   · 'recuperar'         «Descanso hasta recuperarte»;
 *   · 'directo'           «Sin descanso: sigue directo».
 * En la ÚLTIMA serie del ejercicio no hay pastilla (`null`): «Sigue» ya dice qué viene. Tampoco si el paso no se repite.
 */
export function descansoDelPaso(plan, paso) {
  if (!paso || paso.tipo !== 'ejercicio' || !(paso.vueltas > 1) || paso.vuelta >= paso.vueltas) return null;
  const i = plan?.pasos?.findIndex((x) => x.clave === paso.clave) ?? -1;
  const sigue = i >= 0 ? plan.pasos[i + 1] : null;
  if (sigue?.tipo === 'descanso') {
    if (sigue.seg) return { tipo: 'tiempo', texto: `Descanso de ${tiempoDeDescanso(sigue.seg)}` };
    return { tipo: 'recuperar', texto: 'Descanso hasta recuperarte' };
  }
  if (paso.regreso === 'camina') return { tipo: 'camina', texto: 'Regreso caminando' };
  if (paso.regreso === 'trota') return { tipo: 'trota', texto: 'Regreso trotando' };
  return { tipo: 'directo', texto: 'Sin descanso: sigue directo' };
}
