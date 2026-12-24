/**
 * QUÉ PANTALLA LE TOCA A CADA PASO (23 nov 2026).
 *
 * Antes la app lo ADIVINABA: «si la sesión trae algo de la lista, todo va en negro», más unas excepciones puestas a mano (`comoGym`, `guiado`).
 * Servía mientras ninguna sesión mezclaba cosas. El Híbrido mezcla fuerza y carrera, y un calentamiento puede ir antes de unos Sets de Gym: con
 * la regla vieja, una sentadilla dentro de un Híbrido habría salido en la pantalla negra de correr, sin dónde anotar los kilos.
 *
 * Ahora CADA PASO LO DICE, en `paso.cara`, y lo pone quien arma el paso (el traductor de cada editor), que es quien sabe qué es:
 *
 *   'numeros'  la pantalla NEGRA: va avanzando (corre, rueda, nada) y necesita sus números. Regla 18: «negra solo cuando se necesita».
 *   'lejos'    la clara con el teléfono en el piso: video que se repite solo, cifra enorme, «Listo» grande (Técnica, calentamiento con ejercicios).
 *   'guiado'   un video que se sigue completo y pasa solo al terminar (calentamiento guiado; después, la clase).
 *   'gym'      la de siempre de Gym: video, cifras, kilos, anotar, grabar técnica. Es la de un paso que no dice nada: Gym no cambia.
 *   'reloj'    un Set con reloj (AMRAP, EMOM, Tabata, Por tiempo, lapsos). No se escribe: lo es todo paso de `tipo: 'reloj'`.
 *
 * Un DESCANSO no tiene cara propia: toma el color de lo que sigue (ahí se enseña lo que viene); si no sigue nada, el de lo que acaba de hacer.
 *
 * Todo es puro (sin pantalla, sin `@/`): se prueba en Node (`scripts/prueba-cara-del-paso.mjs`).
 */

export const CARAS_DE_PASO = ['numeros', 'lejos', 'guiado', 'gym'];

/** La cara de un paso de trabajo: la que dice, o la de Gym. `null` para un descanso o si no hay paso. */
export function caraDelPaso(paso) {
  if (!paso || paso.tipo === 'descanso') return null;
  if (paso.tipo === 'reloj') return 'reloj';
  return CARAS_DE_PASO.includes(paso.cara) ? paso.cara : 'gym';
}

/** ¿Este paso va en la pantalla negra de los números? */
export const esDeNumeros = (paso) => caraDelPaso(paso) === 'numeros';

/**
 * Lo que se dibuja ahora: `{ pantalla, negra }`.
 *   pantalla  'antes' · 'descanso' · 'descansoNegro' · 'numeros' · 'lejos' · 'guiado' · 'gym' · 'reloj'
 *   negra     si el fondo es el negro (para la barra de arriba, el fondo y las hojas que salen encima)
 * `siguiente` y `anterior` son los pasos de trabajo de un lado y otro de un descanso.
 */
export function pantallaDelPaso({ antes = false, paso, siguiente = null, anterior = null }) {
  if (!paso) return { pantalla: null, negra: false };
  if (antes) return { pantalla: 'antes', negra: false };
  if (paso.tipo === 'descanso') {
    const negra = esDeNumeros(siguiente ?? anterior);
    return { pantalla: negra ? 'descansoNegro' : 'descanso', negra };
  }
  const cara = caraDelPaso(paso);
  return { pantalla: cara, negra: cara === 'numeros' };
}

/**
 * LA PANTALLA DEL TRAMO (auditoría del 4 dic 2026: toda la regla en UN lugar, con pruebas en `scripts/prueba-cara-del-paso.mjs`; antes vivía en
 * condiciones sueltas de `EntrenoDelDia` y por eso natación y ciclismo cambiaron sin querer). Dice si el paso que toca va en una pantalla del tramo, y en cuál:
 *   'interactiva'  con «Teléfono y reloj» (y el reloj prendido), un tramo de 200 m o más: lo mide el reloj. Incluye remo y caminadora.
 *   'continua'     la carrera continua de Running, con o sin reloj: se ve como el registro libre.
 *   'negra'        sin reloj, un tramo de 200 m o más que mide el GPS del teléfono.
 *   'deAntes'      ciclismo en ruta: la negra de antes del cambio («sin fila» en el dibujo: se ve como estaba).
 *   'porTiempo'    una máquina por tiempo marcada por el Híbrido (bici fija, remo, esquí, caminadora): la interactiva por tiempo.
 *   null           nada de eso: la pantalla que diga el paso (`pantallaDelPaso`).
 * Natación nunca entra aquí (va «de lejos», como antes), ni lo que va por tiempo en la lista de Running.
 * `aparato`: 'ambos' | 'telefono'. `gpsDelTelefono`: el teléfono tiene GPS. `cerradoGps` / `sinGpsElegido`: lo que el atleta apagó antes (ver la limpieza
 * de la auditoría). `sinTiempo`: le quitó el tiempo a la máquina desde «···».
 */
export function pantallaDelTramo({ paso, antes = false, enDescanso = false, aparato = 'telefono', relojApagado = false, gpsDelTelefono = false, cerradoGps = false, sinGpsElegido = false, sinTiempo = false } = {}) {
  if (antes || enDescanso || !paso || paso.tipo !== 'ejercicio') return null;
  const deporte = paso.deporteDeLaParte;
  if (deporte === 'nado') return null;
  const porDistancia = paso.termina?.por === 'distancia' && !paso.transicion;
  const largo = porDistancia && Number(paso.termina.min) >= 200;
  const continua = paso.pieza === 'tr:continua';
  const conReloj = aparato === 'ambos' && !relojApagado;
  if (deporte === 'bici') {
    // Ciclismo: como antes del cambio. En ruta, la negra de antes con el GPS del teléfono; la bici fija de la lista, la de su cara.
    return largo && !paso.sinGps && gpsDelTelefono && !cerradoGps && !sinGpsElegido ? 'deAntes' : null;
  }
  if (largo && conReloj) return continua ? 'continua' : 'interactiva';
  // La caminadora sin reloj también va en la negra: el teléfono no avanza, y en Automático la regla de 15 s pone «Llegué» (Andrés, 4 dic).
  if (largo && (!paso.sinGps || paso.caminadora) && gpsDelTelefono && !cerradoGps && !sinGpsElegido) return continua ? 'continua' : 'negra';
  // El reloj dejó de responder y el teléfono no puede medir (24 dic 2026): se queda la misma pantalla, con su tiempo y «Llegué». Antes se cambiaba a la mitad y el
  // tramo que ya corría perdía su tiempo.
  if (largo && relojApagado) return continua ? 'continua' : 'interactiva';
  if (paso.sinGps && paso.termina?.por === 'tiempo' && caraDelPaso(paso) === 'gym' && !sinTiempo) return 'porTiempo';
  return null;
}
