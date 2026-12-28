/* «VOLVER A EMPEZAR» UN PLAN (28 dic 2026): la vuelta nueva empieza sin palomitas y sin perder nada de la anterior.

   EL PROBLEMA. Lo que anota el atleta se guarda por posición en el plan (`fase-w1-d0`). Al volver a empezar, el marcador regresa al principio pero las llaves son
   las mismas: las sesiones de la vuelta pasada seguían saliendo hechas en Home, Entrenar, la tira y «Tu programa».

   LO QUE HACE. Cada sesión con algo anotado pasa ENTERA a `anteriores`, como «Hacerla otra vez» (`archivaLoHecho`), y queda en blanco. A diferencia de esa, aquí también
   se archivan la nota (era de esa vez), lo que vino del reloj y los pesos escritos en una sesión que no se finalizó. Lo leen «Tus entrenos», las métricas, la vez
   pasada y el conector.

   NO TOCA: el entreno que está en curso en este momento, ni, en una rutina que se repite, las semanas ya pasadas (su llave es la semana del calendario: no se repite).
   Puro (sin `@/`): `scripts/prueba-volver-a-empezar.mjs`. */
import { elEntrenoEnCurso } from './entrenoEnCurso.js';
import { isoWeekKey, lugarDeSesion } from './training-utils.js';

const TOPE = 20; // el mismo de `archivaLoHecho`
const DE_LA_VEZ = ['entreno', 'exercises', 'formatos', 'ruta', 'delReloj', 'notes'];
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const conAlgo = (x) => (esObjeto(x) ? Object.keys(x).length > 0 : typeof x === 'string' ? x.trim() !== '' : x != null);

/** Una sesión, lista para hacerse en la vuelta nueva: lo que tenía pasa a `anteriores`. Devuelve el MISMO registro si no tenía nada. */
export function sesionParaOtraVuelta(registro) {
  if (!esObjeto(registro)) return registro;
  const huella = { completedAt: registro.completedAt ?? null };
  DE_LA_VEZ.forEach((k) => { if (conAlgo(registro[k])) huella[k] = registro[k]; });
  if (!registro.completed && !registro.completedAt && Object.keys(huella).length === 1) return registro;
  const resto = { ...registro };
  DE_LA_VEZ.forEach((k) => { delete resto[k]; });
  return { ...resto, completed: false, completedAt: null, anteriores: [...(Array.isArray(registro.anteriores) ? registro.anteriores : []), huella].slice(-TOPE) };
}

/**
 * Todo lo anotado de un plan (`wr:sessions@…`), listo para la vuelta nueva. `kind`: 'weekly' (una rutina que se repite) o 'periodized'. `inicio`: el día en que
 * empieza la vuelta (`AAAA-MM-DD`). Devuelve el MISMO objeto si no hay nada que archivar.
 */
export function sesionesParaOtraVuelta(sesiones, { kind = 'periodized', inicio = null, ahora = Date.now() } = {}) {
  if (!esObjeto(sesiones)) return sesiones;
  const enCurso = elEntrenoEnCurso([{ clave: null }], { 'wr:sessions': sesiones }, ahora)?.id ?? null;
  const [a, m, d] = String(inicio ?? '').split('-').map(Number);
  const semanaDeInicio = isoWeekKey(a && m && d ? new Date(a, m - 1, d, 12) : new Date(ahora));
  let nuevas = sesiones;
  Object.entries(sesiones).forEach(([id, registro]) => {
    if (id === enCurso) return;
    const lugar = lugarDeSesion(id);
    if (kind === 'weekly' && (!lugar?.semanal || lugar.semanaIso < semanaDeInicio)) return;
    const nuevo = sesionParaOtraVuelta(registro);
    if (nuevo === registro) return;
    if (nuevas === sesiones) nuevas = { ...sesiones };
    nuevas[id] = nuevo;
  });
  return nuevas;
}
