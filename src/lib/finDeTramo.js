/* FIN DE CADA TRAMO (3 dic 2026, maqueta «Cómo entrena el atleta con teléfono y reloj», tablero «La buena», panel «Manual / Automático»).

   Una sesión con distancias de 200 m o más pregunta UNA vez, al empezar, cómo termina cada tramo:
     · Manual      el atleta toca «Llegué» (si se puede medir, también ve «Llevas … / Faltan …»);
     · Automático  no hay «Llegué»: «Fin automático al completar 400 m», al llegar «Completado» y pasa solo a lo que sigue.
   La primera vez sale como hoja al tocar «Empezar», con «Iniciar entreno». Después se recuerda (en este teléfono) y no vuelve a salir sola: se cambia con
   la fila «Fin de cada tramo · Manual ›» antes de iniciar, o con la pastilla «Manual ›» de arriba mientras corre.

   Reglas:
     · Tramos por distancia de 200 m o más: siguen la elección.
     · Tramos de menos de 200 m: siempre manuales («Menos de 200 m: manual» si eligió Automático).
     · Tramos por tiempo: terminan solos, como siempre.
     · Gym, o una sesión con distancias pero ninguna de 200 m o más: no se pregunta. Con distancias cortas, fila fija «En menos de 200 m no se mide bien.»
     · Caminadora: la marca del coach se queda, pero ya no quita la pregunta ni pone fila fija (4 dic 2026).
   Reemplaza «¿Llevas el teléfono contigo?» (Lo llevo conmigo / Lo dejo apoyado) y «Tu teléfono no se está moviendo».

   Puro (sin pantalla), salvo lo que se guarda en el teléfono: `scripts/prueba-fin-de-tramo.mjs`. */

export const MANUAL = 'manual';
export const AUTOMATICO = 'auto';
/** Desde cuántos metros un tramo sigue la elección (la misma regla que el GPS: `METROS_PARA_GPS`). */
export const METROS_DEL_TRAMO = 200;

const LLAVE = 'tl:fin-de-tramo';

/** Lo elegido en este teléfono: 'manual' | 'auto', o `null` si nunca se ha preguntado. */
export function finDeTramoGuardado() {
  try { const v = window.localStorage.getItem(LLAVE); return v === MANUAL || v === AUTOMATICO ? v : null; } catch { return null; }
}
export function guardaFinDeTramo(v) {
  try { window.localStorage.setItem(LLAVE, v === AUTOMATICO ? AUTOMATICO : MANUAL); } catch { /* sin almacenamiento: vale mientras dure la pantalla */ }
}

const porDistancia = (p) => !!p && p.tipo === 'ejercicio' && p.termina?.por === 'distancia' && Number(p.termina.min) > 0;
/** ¿Este tramo es de 200 m o más? */
export const esTramoLargo = (p) => porDistancia(p) && Number(p.termina.min) >= METROS_DEL_TRAMO;

/** Los tramos largos de lapsos por distancia dentro de un Set con reloj cuentan igual que un paso. Y los ejercicios de 200 m o más de un «Por tiempo»
    (11 dic 2026: van uno por uno; `metros` en sus miembros, ver `lib/entreno.js`). */
const lapsosLargos = (p) => p?.tipo === 'reloj' && (
  (p.deLapsos && (p.tramos ?? []).some((t) => t.tipo === 'trabajo' && t.seg == null && Number(t.metros) >= METROS_DEL_TRAMO))
  || (p.miembros ?? []).some((m) => Number(m?.metros) >= METROS_DEL_TRAMO));

/**
 * Lo que la sesión pide (desde el 4 dic 2026 ya no depende de con qué entrena: la caminadora no cambia nada):
 *   `{ pregunta, fija }`: `pregunta` si se pregunta Manual / Automático; `fija`: `{ sub }` la fila fija «Fin de cada tramo · Manual» con su porqué, o `null`.
 */
export function finDeTramoDeLaSesion(plan) {
  const pasos = plan?.pasos ?? [];
  const largos = pasos.filter(esTramoLargo);
  const conLargos = largos.length > 0 || pasos.some(lapsosLargos);
  const conDistancias = pasos.some(porDistancia);
  if (!conLargos) return { pregunta: false, fija: conDistancias ? { sub: 'En menos de 200 m no se mide bien.' } : null };
  // La caminadora ya no cambia nada de lo que se ve (Andrés, 4 dic 2026): se pregunta igual. Si nada avanza, la regla de 15 s pone «Llegué».
  return { pregunta: true, fija: null };
}

/** Las líneas grises de la hoja, según con qué entrena. En el reloj (si empieza ahí) no llevan línea. */
export function lineasDeLaHoja(aparato = 'ambos') {
  if (aparato === 'telefono') return { manual: 'Tocas «Llegué»', auto: 'Lo mide el GPS de tu teléfono' };
  if (aparato === 'reloj') return { manual: 'Tocas «Llegué» en el reloj', auto: 'Lo mide tu reloj' };
  return { manual: 'Tocas «Llegué» en el reloj o el teléfono', auto: 'Lo mide tu reloj' };
}

/** Las opciones de la hoja «Fin de cada tramo» (para `HojaDeOpciones`). */
export const opcionesDeLaHoja = (aparato) => {
  const l = lineasDeLaHoja(aparato);
  return [{ valor: MANUAL, texto: 'Manual', detalle: l.manual }, { valor: AUTOMATICO, texto: 'Automático', detalle: l.auto }];
};

/**
 * Cómo termina ESTE tramo: 'manual' | 'auto' | null (no es un tramo por distancia: un paso por tiempo o de gym sigue como siempre).
 * `elegido`: lo de la hoja. Menos de 200 m: manual. En caminadora, Automático se porta como Automático (Andrés, 4 dic): si nada avanza, la regla de
 * 15 s pone «Llegué» (ver `PasoConGps`).
 */
export function finDelTramo(paso, { elegido = MANUAL, aparato = 'ambos' } = {}) {
  if (!porDistancia(paso)) return null;
  if (!esTramoLargo(paso)) return MANUAL;
  return elegido === AUTOMATICO ? AUTOMATICO : MANUAL;
}

/** La pastilla gris del tramo corto cuando eligió Automático. */
export const pastillaDelTramo = (paso, elegido) => (elegido === AUTOMATICO && porDistancia(paso) && !esTramoLargo(paso) ? 'Menos de 200 m: manual' : null);

/** «Fin automático al completar 400 m» (o «1 km»). */
export function textoDelFinAutomatico(paso) {
  const n = paso?.termina?.cantidad ?? paso?.termina?.min;
  const u = paso?.termina?.unidad ?? 'm';
  return `Fin automático al completar ${n} ${u}`;
}
