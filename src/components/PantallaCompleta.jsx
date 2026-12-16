import { useContext, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { capaEncimaDe, CapaDeAfuera, DENTRO } from '@/lib/capas';
import { useCuerpoQuieto } from '@/lib/useCuerpoQuieto';
import { abrePantalla } from '@/lib/pantallasEncima';

/* LA PIEZA «PANTALLA COMPLETA» (errores visuales, 3 dic 2026).

   Todo lo que cubre la pantalla (ventanas, hojas, editores, cámara, video) sale de aquí. Antes cada pantalla se colocaba a mano con `position: 'fixed'`
   y tenía que acordarse sola de guardar el espacio de la hora y de la barrita de abajo del iPhone: la mitad no lo hacía, y la hora quedaba encima de
   «Workout» o de «Disciplinas». Ahora la pantalla nace dentro de la zona segura sin que nadie se acuerde.

   La regla, como Instagram:
   · El FONDO llega a los bordes (detrás de la hora y de la barrita): el color de la capa, una foto, el negro de la cámara.
   · Lo de ADENTRO empieza debajo de la hora y termina encima de la barrita: la capa guarda esas zonas como relleno.
   · Con `encabezado` y `pie`, el encabezado se queda fijo arriba (su fondo sube detrás de la hora), el cuerpo se desliza y el pie se queda fijo abajo.

   Las medidas de las zonas las da cada iPhone (`--zona-arriba`, `--zona-abajo` en `index.css`): nada de números por modelo. Con el teclado abierto,
   `--zona-abajo` vale 0 (el teclado tapa la barrita). */

const ZONA = {
  arriba: 'var(--zona-arriba)',
  abajo: 'var(--zona-abajo)',
  izquierda: 'var(--zona-izquierda)',
  derecha: 'var(--zona-derecha)',
};

/** Qué zonas guarda la capa como relleno. 'ambas' (lo normal) · 'arriba' (una hoja que llega al borde de abajo y pone ella su relleno) · 'abajo' · 'ninguna' (la pantalla las resuelve adentro). */
const ZONAS = {
  ambas: { arriba: true, abajo: true },
  arriba: { arriba: true, abajo: false },
  abajo: { arriba: false, abajo: true },
  ninguna: { arriba: false, abajo: false },
};

const px = (v) => (typeof v === 'number' ? `${v}px` : v);

/** `padding: '10px 16px'` → los cuatro lados. Respeta los paréntesis: `calc(12px + 4px) 16px` son dos valores, no cuatro. */
function cuatroLados(padding) {
  if (padding === undefined || padding === null || padding === '') return [0, 0, 0, 0];
  if (typeof padding === 'number') return [padding, padding, padding, padding];
  const partes = [];
  let hondo = 0, actual = '';
  for (const c of String(padding).trim()) {
    if (c === '(') hondo++;
    if (c === ')') hondo--;
    if (/\s/.test(c) && hondo === 0) { if (actual) partes.push(actual); actual = ''; } else actual += c;
  }
  if (actual) partes.push(actual);
  const [a, b = a, c = a, d = b] = partes;
  return [a, b, c, d];
}

const suma = (valor, zona) => {
  const v = px(valor);
  return !v || v === '0' || v === '0px' ? zona : `calc(${v} + ${zona})`;
};

/** El estilo de la capa con las zonas del iPhone sumadas a su relleno. */
function rellenoConZonas(style = {}, zonas = 'ambas') {
  const z = ZONAS[zonas] ?? ZONAS.ambas;
  const { padding, paddingTop, paddingRight, paddingBottom, paddingLeft, ...resto } = style;
  const [t, r, b, l] = cuatroLados(padding);
  const lado = (explicito, deLaCorta) => (explicito !== undefined ? explicito : deLaCorta);
  const conZona = zonas !== 'ninguna';
  return {
    ...resto,
    paddingTop: z.arriba ? suma(lado(paddingTop, t), ZONA.arriba) : px(lado(paddingTop, t)),
    paddingBottom: z.abajo ? suma(lado(paddingBottom, b), ZONA.abajo) : px(lado(paddingBottom, b)),
    paddingLeft: conZona ? suma(lado(paddingLeft, l), ZONA.izquierda) : px(lado(paddingLeft, l)),
    paddingRight: conZona ? suma(lado(paddingRight, r), ZONA.derecha) : px(lado(paddingRight, r)),
  };
}

/**
 * Una pantalla (o una hoja, o una ventana) encima de todo lo demás.
 *
 * `capa`         el nombre de su nivel en `lib/capas.js` ('ventana' por defecto; 'pantalla' para cámara y video; 'aviso' para confirmaciones).
 * `zonas`        qué zonas del iPhone guarda como relleno: 'ambas' (por defecto), 'arriba', 'abajo' o 'ninguna'.
 * `fondo`        lo que se pinta hasta los bordes (también se puede pasar en `style.background`).
 * `encabezado`   lo que se queda fijo arriba, debajo de la hora. Su fondo (`fondoEncabezado`) sube detrás de la hora.
 * `pie`          lo que se queda fijo abajo, encima de la barrita. Su fondo (`fondoPie`) baja detrás de ella.
 * `estiloCuerpo` el estilo del cuerpo que se desliza (solo con `encabezado` o `pie`).
 * `franja`       tapa la zona de la hora cuando lo que se desliza pasa por debajo (sin ella, la hora quedaba encima de «Disciplinas»). Se pone sola
 *                cuando la capa entera se desliza (`overflowY: 'auto'`) y guarda la zona de arriba; `franja` (sí/no, o un color) la pide o la quita.
 *                Sobre lo que debe verse hasta arriba (una foto, el azul de un encabezado: `data-hasta-arriba`) no se pinta.
 * `altoVisible`  mide la altura que se ve AHORA (`100dvh`) en vez de pegarse a los cuatro bordes: así no salta cuando Safari esconde sus barras.
 * `quieta`       congela la página de atrás mientras está abierta (en iPhone, `overflow: hidden` no basta).
 * `enPortal`     se dibuja colgada de <body>: un `transform` u `overflow` de un antepasado no la encierra ni la recorta.
 * `as`           la etiqueta ('div' por defecto). El resto (`role`, `aria-*`, `onClick`, `ref`, `className`, `data-*`) pasa tal cual.
 */
export default function PantallaCompleta({
  capa = 'ventana', zonas = 'ambas', fondo, encabezado, pie, fondoEncabezado, fondoPie, estiloCuerpo, franja,
  altoVisible = false, quieta = false, enPortal = false, as: Etiqueta = 'div', style, children, ...resto
}) {
  useCuerpoQuieto(quieta);
  // Cuenta como pantalla encima mientras está abierta (`lib/pantallasEncima.js`): la cápsula del entreno se quita.
  useEffect(() => abrePantalla(), []);
  // Por lo menos un piso arriba de la ventana que la abre (aunque las dos sean «ventana»): no depende del orden en el <body>.
  const numero = capaEncimaDe(capa, useContext(CapaDeAfuera));
  const conPiezas = encabezado !== undefined || pie !== undefined;
  const z = ZONAS[zonas] ?? ZONAS.ambas;
  const base = {
    position: 'fixed', zIndex: numero,
    ...(altoVisible ? { top: 0, left: 0, right: 0, height: '100dvh' } : { inset: 0 }),
    ...(fondo !== undefined ? { background: fondo } : {}),
    ...(conPiezas ? { display: 'flex', flexDirection: 'column' } : {}),
  };
  // Con encabezado o pie, cada uno guarda su zona adentro (así su fondo llega al borde) y la capa ya no la repite.
  const zonasDeLaCapa = conPiezas
    ? ({ ambas: 'ninguna', arriba: 'ninguna', abajo: 'ninguna', ninguna: 'ninguna' }[zonas] ?? 'ninguna')
    : zonas;
  const estilo = rellenoConZonas({ ...base, ...style }, zonasDeLaCapa);
  const seDesliza = ['auto', 'scroll'].includes(style?.overflowY ?? style?.overflow);
  const conFranja = franja === undefined ? (seDesliza && !conPiezas && z.arriba) : !!franja;
  const fondoDeFranja = typeof franja === 'string' ? franja : (fondo ?? style?.background ?? style?.backgroundColor);

  const capaDibujada = (
    <Etiqueta {...resto} style={estilo}>
      {conFranja && <FranjaDeLaCapa fondo={fondoDeFranja} />}
      {conPiezas ? (
        <>
          {encabezado !== undefined ? (
            <div data-encabezado style={{ flexShrink: 0, paddingTop: z.arriba ? ZONA.arriba : 0, background: fondoEncabezado }}>{encabezado}</div>
          ) : z.arriba ? <div aria-hidden="true" style={{ flexShrink: 0, height: ZONA.arriba }} /> : null}
          <div data-cuerpo style={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', ...estiloCuerpo }}>{children}</div>
          {pie !== undefined ? (
            <div data-pie style={{ flexShrink: 0, paddingBottom: z.abajo ? ZONA.abajo : 0, background: fondoPie }}>{pie}</div>
          ) : z.abajo ? <div aria-hidden="true" style={{ flexShrink: 0, height: ZONA.abajo }} /> : null}
        </>
      ) : children}
    </Etiqueta>
  );
  const conSuCapa = <CapaDeAfuera.Provider value={numero}>{capaDibujada}</CapaDeAfuera.Provider>;
  return enPortal ? createPortal(conSuCapa, document.body) : conSuCapa;
}

/**
 * La franja de la hora DENTRO de una capa que se desliza entera (la de la página es `lib/franjaDeLaHora.js`). Fija arriba, encima de todo lo de adentro
 * (`.franja-de-capa` en `index.css`). Trabaja solo cuando ya se deslizó: sobre el contenido pone el fondo de la capa (`data-velo="tinte"`); sobre una
 * foto o un azul que deben verse hasta arriba (`data-hasta-arriba`), solo difumina (`"borroso"`). Su capa es su padre: no hace falta su referencia.
 */
function FranjaDeLaCapa({ fondo }) {
  const ref = useRef(null);
  useEffect(() => {
    const franja = ref.current;
    const capaEl = franja?.parentElement;
    if (!capaEl) return undefined;
    let pendiente = false;
    const revisa = () => {
      pendiente = false;
      const alto = franja.getBoundingClientRect().height;
      const debajo = alto < 1 ? null : document.elementFromPoint(window.innerWidth / 2, alto / 2);
      const hay = capaEl.scrollTop > 2 && !!debajo && capaEl.contains(debajo);
      if (!hay) franja.removeAttribute('data-velo');
      else franja.setAttribute('data-velo', debajo.closest('[data-hasta-arriba]') ? 'borroso' : 'tinte');
    };
    const pide = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(revisa); } };
    capaEl.addEventListener('scroll', pide, { passive: true });
    pide();
    return () => capaEl.removeEventListener('scroll', pide);
  }, []);
  return <div ref={ref} aria-hidden="true" className="franja-de-capa" style={{ zIndex: DENTRO.franja, ...(fondo ? { '--fondo-franja': fondo } : null) }} />;
}

/**
 * El espacio de la hora, pintado del color del encabezado que va justo debajo. Para una pantalla con `zonas="abajo"` cuyo encabezado no está en
 * `encabezado` (porque cambia según el paso): va como primer hijo, y el color del encabezado sube hasta el borde, detrás de la hora.
 */
export function ZonaDeLaHora({ fondo }) {
  return <div aria-hidden="true" style={{ flexShrink: 0, height: ZONA.arriba, background: fondo }} />;
}

/**
 * Algo fijo que NO cubre la pantalla: la barra azul de abajo, un botón que flota, un aviso pegado arriba, un menú junto a un botón.
 * Lleva su capa por nombre (`capa="barra"`) y su sitio en `style` (con `var(--zona-abajo)` si va pegado abajo).
 */
export function Fijo({ capa = 'barra', as: Etiqueta = 'div', style, enPortal = false, children, ...resto }) {
  const numero = capaEncimaDe(capa, useContext(CapaDeAfuera));
  const pieza = <CapaDeAfuera.Provider value={numero}><Etiqueta {...resto} style={{ position: 'fixed', zIndex: numero, ...style }}>{children}</Etiqueta></CapaDeAfuera.Provider>;
  return enPortal ? createPortal(pieza, document.body) : pieza;
}
