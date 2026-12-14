/* EL ORDEN DE LO QUE SE ENCIMA (errores visuales, 3 dic 2026).

   Antes cada pieza traía su propio número de `zIndex`: había 52 distintos, escogidos sin ver los de las demás. Así una lista quedaba debajo de una
   ventana, o la barra azul encima de un editor. Ahora el orden vive aquí, con nombre, y ninguna pieza escribe un número: usa uno de estos nombres.
   La regla de `eslint.config.js` marca como error un `zIndex` con número fuera de este archivo.

   Los mismos números están en `src/index.css` (`--capa-*`) para el CSS; `scripts/prueba-capas.mjs` revisa que coincidan.

   LO QUE SE ABRE DESDE UNA VENTANA (6 dic 2026, «Compartir no hace nada»). Dos ventanas en la misma capa dependían del orden en que React las mete al
   <body>: con la página del entreno y su hoja de stickers montadas en el mismo render, React mete primero la de adentro y la página la tapaba. Ahora cada
   `PantallaCompleta` y cada `Fijo` le dicen a lo que va adentro en qué número quedaron (`CapaDeAfuera`), y lo de adentro sube por lo menos un piso más
   (`capaEncimaDe`). Así lo que se abre desde una ventana queda arriba de ella siempre, aunque sea un portal. `scripts/prueba-capas-encimadas.mjs`. */
import { createContext } from 'react';

/** Las capas de la app, de abajo hacia arriba. */
export const CAPA = {
  /** Lo pegado de una página: un encabezado que se queda arriba al deslizar. */
  pagina: 10,
  /** Una página que se abre encima de otra dentro de la misma sección (la página de un coach en Explorar) y deja ver la barra de abajo. */
  subpagina: 50,
  /** La barra azul de abajo, los botones que flotan sobre la página y sus avisos («Sin conexión», «Viendo como atleta»). */
  barra: 100,
  /** La franja difuminada detrás de la hora: la hora se lee aunque la página pase por debajo. */
  franja: 150,
  /** Hojas, editores, fichas y páginas que se abren encima. */
  ventana: 2000,
  /** Cámara, video y lo que pinta la pantalla entera de negro. */
  pantalla: 6000,
  /** Listas desplegables y menús: siempre encima de la ventana que los abre. */
  lista: 7000,
  /** Errores y confirmaciones: lo último que se ve, encima de todo. */
  aviso: 9000,
  /** La pantalla azul del arranque (`index.html`): tapa todo hasta que la primera pantalla está lista, y se quita. */
  carga: 9500,
};

/** Las capas que acepta `PantallaCompleta` y `Fijo` (`capa="ventana"`). */
export const NOMBRES_DE_CAPA = Object.keys(CAPA);

/** El número de una capa por su nombre. Un nombre que no existe es un error de quien lo escribe: se avisa en vez de adivinar. */
export function capa(nombre) {
  const n = CAPA[nombre];
  if (n === undefined) throw new Error(`Capa desconocida: «${nombre}». Las que hay: ${NOMBRES_DE_CAPA.join(', ')}.`);
  return n;
}

/** El número de la capa de la pieza de afuera (0 = ninguna). Lo da `PantallaCompleta` / `Fijo` a lo que llevan adentro, también a través de un portal. */
export const CapaDeAfuera = createContext(0);

/**
 * El número de una capa abierta DESDE otra: el suyo, o uno más que la de afuera si el suyo no le gana. Una hoja («ventana») abierta desde la página del
 * entreno («ventana») queda un piso arriba; un aviso («aviso») abierto desde una ventana sigue en el suyo, que ya es más alto.
 */
export function capaEncimaDe(nombre, deAfuera = 0) {
  const n = capa(nombre);
  return n > deAfuera ? n : deAfuera + 1;
}

/**
 * El orden DENTRO de una misma pieza (un botón sobre un video, un encabezado pegado dentro de una ventana). Estos números solo compiten con sus
 * hermanos dentro de la pieza, nunca con las capas de arriba: una ventana crea su propio orden y lo de adentro no se sale de ella.
 */
export const DENTRO = {
  /** Detrás del fondo de la pieza, dos pisos (una foto debajo de su velo). */
  muyAtras: -2,
  /** Detrás del fondo de la pieza: una imagen o un color que va debajo del contenido. */
  atras: -1,
  /** Un tinte o una sombra encima de la imagen. */
  abajo: 1,
  /** El contenido que va sobre el tinte. */
  medio: 2,
  /** Los botones sobre el contenido. */
  arriba: 3,
  /** Una etiqueta o un indicador sobre los botones. */
  encima: 4,
  /** Lo más alto de la pieza: una insignia, un encabezado pegado. */
  tope: 5,
  /** Un encabezado pegado que tiene otro debajo (dos pisos pegados). */
  pegado: 6,
  /** Una capa que tapa toda la pieza (un velo con su aviso). */
  velo: 8,
  /** El texto que se lee en voz alta sobre el velo. */
  leyenda: 9,
  /** El encabezado pegado de una página larga. */
  cabecera: 10,
  /** Un velo oscuro dentro de una pantalla (el mapa en pausa). */
  sombra: 20,
  /** El panel que se abre sobre ese velo. */
  sobreSombra: 25,
  /** Un menú pequeño que se abre dentro de la pieza. */
  menu: 30,
  /** Una lista que cuelga de un campo dentro de la pieza. */
  desplegable: 40,
  /** Una lista que cuelga de un campo y debe pasar sobre las tarjetas vecinas. */
  flotante: 60,
  /** La franja de la hora de una pantalla que se desliza entera (`PantallaCompleta`): encima de todo lo de adentro. */
  franja: 70,
};

/**
 * Dentro del editor de Carrete: cada sticker pegado sube de uno en uno (1, 2, 3…, su `z`) al tocarlo. Lo del editor va por encima de cualquier sticker,
 * en este orden.
 */
export const SOBRE_LOS_PEGADOS = {
  /** La marca de la historia, abajo del lienzo. */
  marca: 900,
  /** «Salir» y «Agregar un sticker». */
  botones: 950,
  /** El botón grande de abajo. */
  principal: 960,
  /** El velo al elegir un sticker. */
  velo: 980,
  /** La hoja para elegir. */
  hoja: 990,
  /** «Compartir»: la imagen lista. */
  compartir: 1000,
  /** La hoja de frases. */
  frases: 1050,
  /** «Armando tu video». */
  cargando: 1080,
  /** El aviso de arriba. */
  aviso: 1100,
};

/**
 * Para dibujar algo FUERA de la vista (medir un texto, pintar un fotograma o una imagen para exportarla). No es una capa: no se ve. Va aquí para que
 * la regla de `position: 'fixed'` tenga una sola excepción con nombre.
 */
export const FUERA_DE_VISTA = { position: 'fixed', left: '-10000px', top: '0', pointerEvents: 'none' };
