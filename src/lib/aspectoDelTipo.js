/* El ASPECTO de una sesión según su TIPO: color, tinte de la tarjeta e ícono.

   Andrés, 9 oct 2026 (EXPERIENCIA DE WORKOUTS.pdf): «las cards deberían tomar el color del tipo de workout, como en
   el editor, y quitar el AM/PM»; «le estoy dando demasiada importancia al horario». Antes la tarjeta del atleta se
   pintaba por turno (naranja la mañana, azul la tarde, cada una con su sol); ahora, igual que el editor del coach,
   por el TIPO de la sesión: Gym morado con pesa, Cancha naranja con balón, Correr rojo…

   Los tipos PROPIOS de cada coach llevan el ícono que eligió en un catálogo de ~250 (`catIcono`, ver `lib/iconosDeTipo.js`); sin él, el que le va a su
   nombre, o una etiqueta. Antes todos caían a la pesa: Andrés (9 oct 2026) «no entiendo» los íconos «ligados a formas geométricas que tú le asignaste».

   Vive aparte de `theme.js` porque ese archivo se copia al conector de IA (`scripts/compartir-con-mcp.mjs`) y esto es
   solo de pantalla. Los porcentajes (9 % de fondo, 34 % de borde; el cuadro del ícono al 20 % se quitó el 6 nov 2026) son los de la maqueta
   «Modo entreno» que Andrés aprobó. */
import { createElement } from 'react';
import {
  Activity, Bike, ClipboardCheck, Dumbbell, Flower2, Goal, HeartPulse, Moon, PersonStanding, Presentation,
  Stethoscope, Users, Waves, Zap,
} from 'lucide-react';
import IconoDeTipo from '@/components/IconoDeTipo';
import { normaliza } from '@/lib/iconosDeTipo';
import { tipoDeSesion } from '@/lib/theme';

/* El ícono de un tipo PROPIO del coach (`cat: 'otro'`): el que eligió en el catálogo (`catIcono`) o, si no eligió ninguno, el que le va a su nombre.
   Es un componente, y tiene que ser EL MISMO cada vez que se pregunta por el mismo ícono: si `aspectoDelTipo` devolviera uno nuevo en cada dibujo,
   React lo desmontaría y lo volvería a montar en cada tic del reloj.
   `alternativo`: el de lucide que sale mientras baja el catálogo (lo llevan los tipos de la app: así la tarjeta del día no enseña una etiqueta y salta). */
const PROPIOS = new Map();
function iconoPropio(id, nombre, alternativo = null) {
  const clave = `${id ?? ''}|${normaliza(nombre)}`;
  let Icono = PROPIOS.get(clave);
  if (!Icono) {
    Icono = (props) => createElement(IconoDeTipo, { id, nombre, alternativo, ...props });
    Icono.displayName = `IconoDeTipo(${id ?? nombre})`;
    PROPIOS.set(clave, Icono);
  }
  return Icono;
}

/* Un ícono por tipo de base. Cualquier slug desconocido lleva la pesa, igual que `tipoDeSesion` lo trata como Gym.
   6 nov 2026 (Registrar: hoja clara): Correr, Bici, Yoga y Cancha (football) llevan el dibujo nuevo del catálogo, el mismo de las actividades; los demás se quedan con su lucide.
   Yoga pasó de loto a tapete el 6 nov 2026, igual que la actividad. */
const ICONO_DEL_TIPO = {
  gym: Dumbbell, recovery: HeartPulse, football: iconoPropio('balon-futbol', '', Goal), tests: ClipboardCheck, team: Users,
  correr: iconoPropio('tenis-correr', '', Activity), bici: iconoPropio('bicicleta', '', Bike), natacion: Waves, yoga: iconoPropio('tapete', '', Flower2), movilidad: PersonStanding, terapia: Stethoscope,
  clase: Presentation, off: Moon,
};

// «Neural» (`speed`) se quitó el 3 dic 2026; una sesión que aún traiga `speed` sin copia se ve como la etiqueta «speed»: rayo y azul (ver `tipoDeSesion`).
const ICONO_QUITADO = { speed: iconoPropio('rayo', '', Zap) };

const ES_HEX = /^#[0-9a-f]{6}$/i;

/**
 * Cómo se pinta la tarjeta de UNA sesión: { Icono, color, fondo, borde, tinta, fuerte }.
 *  - `fondo`: un velo del color que va ENCIMA del blanco de la tarjeta (`background: ${fondo}, ${LT.surface}`).
 *  - `borde`: el contorno; `tinta`: el ícono (ya sin cuadro, 6 nov 2026), más oscuro para que se lea.
 * Un color propio que no sea #RRGGBB no se puede aclarar: `fondo`, `borde` y `tinta` salen `null` y la
 * tarjeta se queda blanca de siempre.
 */
export function aspectoDelTipo(day) {
  const { c, label } = tipoDeSesion(day);
  // Un tipo propio solo cuenta como tal con nombre (así lo resuelve `tipoDeSesion`): sin él es Gym y lleva su pesa.
  const propio = day?.cat === 'otro' && !!(day?.catNombre || '').trim();
  // Una de la app que el coach editó con otro ícono (3 dic 2026): ese ícono; mientras baja el catálogo, el de la app.
  const editadaConIcono = !propio && day?.cat !== 'off' && !!(day?.catNombre || '').trim() && !!day?.catIcono;
  const Icono = propio ? iconoPropio(day.catIcono ?? null, label)
    : editadaConIcono ? iconoPropio(day.catIcono, label, ICONO_DEL_TIPO[day.cat] ?? Dumbbell)
      : (ICONO_DEL_TIPO[day?.cat] ?? ICONO_QUITADO[day?.cat] ?? Dumbbell);
  if (!ES_HEX.test(c || '')) return { Icono, color: c || null, fondo: null, borde: null, tinta: null, fuerte: null };
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const velo = (a) => `rgba(${r},${g},${b},${a})`;
  return {
    Icono,
    color: c,
    fondo: `linear-gradient(${velo(0.09)}, ${velo(0.09)})`, /* estilo-ok: fondo teñido del modo entreno (capturas aprobadas) */
    borde: velo(0.34),
    tinta: `rgb(${Math.round(r * 0.62)},${Math.round(g * 0.62)},${Math.round(b * 0.62)})`,
    fuerte: colorFuerte(r, g, b),
  };
}

/** El color del tipo oscurecido lo justo para que la letra BLANCA encima se lea (contraste ≥ 4.5 con blanco): el morado de Gym casi no cambia,
 *  el verde de Recovery o el naranja de Cancha bajan de tono. Lo usan las tarjetas llenas de color (la serie en el modo entreno). */
function colorFuerte(r, g, b) {
  const canal = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const luz = (k) => 0.2126 * canal(r * k) + 0.7152 * canal(g * k) + 0.0722 * canal(b * k);
  let k = 1;
  while (k > 0.3 && luz(k) > 0.183) k -= 0.04;
  const hex = (v) => Math.round(v * k).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/* EL TIPO PARA LOS STICKERS (28 oct 2026, decisión 9): el nombre como lo escribió el coach y el ícono del CATÁLOGO (`lib/iconosDeTipo.datos.js`), el mismo
   dibujo que ve en Configuración. Un tipo propio lleva el que eligió (`catIcono`; sin él, el sticker busca uno por el nombre). Los 14 tipos de la app usan
   lucide (`ICONO_DEL_TIPO`); aquí va el del catálogo que es el MISMO dibujo de lucide (la bici es de Tabler: lucide no está en el catálogo). Correr, Bici, Yoga y Cancha pasaron al dibujo nuevo (6 nov 2026), el mismo que ve la tarjeta del día. */
const ICONO_DEL_CATALOGO = {
  gym: 'pesa', recovery: 'corazon-pulso', football: 'balon-futbol', tests: 'prueba', team: 'equipo', correr: 'tenis-correr', bici: 'bicicleta', natacion: 'olas',
  yoga: 'tapete', movilidad: 'persona', terapia: 'estetoscopio', clase: 'pizarron', off: 'luna',
};

/** `{ nombre, icono }` del tipo de una sesión del plan, para la ficha de stickers. */
export function tipoParaStickers(day) {
  const { label } = tipoDeSesion(day);
  const propio = day?.cat === 'otro' && !!(day?.catNombre || '').trim();
  const editada = !propio && day?.cat !== 'off' && !!(day?.catNombre || '').trim() && !!day?.catIcono;
  return { nombre: label, icono: propio ? (day.catIcono ?? null) : editada ? day.catIcono : (ICONO_DEL_CATALOGO[day?.cat] ?? (day?.cat === 'speed' ? 'rayo' : 'pesa')) };
}
