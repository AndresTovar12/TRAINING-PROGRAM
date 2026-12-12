// Tokens de tema en JS (estilos inline migrados verbatim del original).
// Los design tokens equivalentes en CSS estan en src/index.css (@theme).
const T = {
  bg: '#F4F5F8', bg2: '#FFFFFF', bg3: '#EDEFF3', bgInteract: '#E2E6EE',
  border: '#E5E7EB', borderHi: '#D1D5DB',
  text: '#111318', text2: '#6B7280', text3: '#9CA3AF', text4: '#C2C7D0',
  accent: '#1E40E0', accentDk: '#1733B8', accentBg: 'rgba(30, 64, 224, 0.10)',
  warning: '#E07B00', danger: '#DC2626', info: '#1E40E0', violet: '#7C5CFF',
};
const FONT = `"Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif`;
const NUM_STYLE = { fontFeatureSettings: '"tnum" 1', fontVariantNumeric: 'tabular-nums' };

// Light theme (Home y pantallas migradas)
const LT = {
  bg: '#F4F5F8', surface: '#FFFFFF', surface2: '#EDEFF3', surfaceBlue: '#1E40E0',
  text: '#111318', text2: '#6B7280', text3: '#9CA3AF',
  blue: '#1E40E0', blueDk: '#1733B8', blueSoft: '#E8ECFD',
  border: '#E5E7EB', borderHi: '#D1D5DB',
  mint: '#00A372', warning: '#E07B00', danger: '#DC2626', info: '#1E40E0',
};

const PHASE_COLORS = {
  f1: '#3DD9A0', f2: '#A0E055', f3: '#A480FF', f4: '#5DA0FF',
  f5: '#FFA047', deload: '#7A7A88', f6: '#FF7A52', f7: '#6C7A8A', f8: '#FF80B8',
};
const DAY_FULL = { Lun: 'Lunes', Mar: 'Martes', 'Mié': 'Miércoles', Mie: 'Miércoles', Jue: 'Jueves', Vie: 'Viernes', 'Sáb': 'Sábado', Sab: 'Sábado', Dom: 'Domingo' };

/* Tipos de sesión de base: los ve todo el mundo y no se pueden borrar.
   Andrés, 17 sep 2026: "qué tal que quien se registra es un instructor de yoga
   o un fisioterapeuta: la configuración no está hecha para eso". Los siete
   primeros son los de siempre (su plan los usa); los demás abren la app a
   entrenadores que no trabajan en un gimnasio.

   Un coach puede además crear los suyos: esos NO viven aquí, viajan dentro del
   día (`cat: 'otro'` + `catNombre` + `catColor`), y se resuelven con
   `tipoDeSesion`. Así el atleta lee el nombre sin consultar nada. */
const CAT_COLORS = {
  gym: { c: '#A480FF', label: 'Gym' },
  recovery: { c: '#3DD9A0', label: 'Recovery' }, football: { c: '#FF7A52', label: 'Cancha' },
  tests: { c: '#5DA0FF', label: 'Tests' }, team: { c: '#9090A0', label: 'Equipo' },
  correr: { c: '#F2555A', label: 'Correr' }, bici: { c: '#00B3C7', label: 'Bici' },
  natacion: { c: '#3AA0F5', label: 'Natación' }, yoga: { c: '#C084FC', label: 'Yoga' },
  movilidad: { c: '#22C08A', label: 'Movilidad' }, terapia: { c: '#EC7FB0', label: 'Terapia' },
  clase: { c: '#F0A81F', label: 'Clase' },
  off: { c: '#555562', label: 'OFF' },
};

/**
 * El oficio, en corto, para donde solo cabe una palabra.
 *
 * "Instructor (yoga, pilates, spinning…)" es útil al elegirlo y es un estorbo
 * en la cabecera: parte el título en dos renglones. Se corta en el paréntesis.
 */
const oficioCorto = (profesion) => {
  const texto = String(profesion ?? '').trim();
  if (!texto) return null;
  return texto.split('(')[0].trim() || texto;
};

/** El tipo de UN día: de la lista de base, o el propio que escribió el coach.
 *  EDITAR ETIQUETAS (3 dic 2026): una de la app que el coach editó («Gym» → «Pesas») también viaja copiada en el día (`catNombre`, `catColor`), así su atleta la
 *  ve sin consultar nada. La copia gana cuando existe, en un tipo propio y en uno de la app. «OFF» no se edita. */
/* «Neural» (`speed`) ya no es de la app (3 dic 2026): sus sesiones pasaron a la etiqueta propia «speed». Una que aún traiga `speed` sin copia (un teléfono
   sin red, un borrador, una copia comprada en la vitrina) se ve como «speed» en azul, no como Gym. */
const ETIQUETA_QUITADA = { speed: { c: '#5DA0FF', label: 'speed' } };

const tipoDeSesion = (day) => {
  const copia = (day?.catNombre || '').trim();
  if (copia && (day?.cat === 'otro' || (day?.cat && day.cat !== 'off' && CAT_COLORS[day.cat]))) {
    return { c: day.catColor || (CAT_COLORS[day.cat]?.c ?? '#6B7280'), label: copia };
  }
  return CAT_COLORS[day?.cat] || ETIQUETA_QUITADA[day?.cat] || CAT_COLORS.gym;
};

/** Los colores que se ofrecen al crear un tipo propio. */
const COLORES_TIPO = ['#A480FF', '#FFA047', '#3DD9A0', '#5DA0FF', '#F2555A', '#00B3C7', '#EC7FB0', '#22C08A', '#F0A81F', '#9090A0'];

/* ============================================================
   KINETIC PRECISION — sistema visual (dirección elegida en Stitch)
   Misma paleta de siempre, lenguaje visual elevado: sombras planas
   y suaves, tarjetas de 22px, etiquetas "eyebrow" en mayúsculas,
   acentos con fondo suave y una escala de espaciado de 8pt.
   ============================================================ */
const KP = {
  // Superficies
  bg: '#F4F5F8',
  surface: '#FFFFFF',
  surfaceMuted: '#F7F8FB',
  // Tinta (contraste AA sobre blanco)
  ink: '#111318',
  ink2: '#5B616E',
  ink3: '#9CA3AF',
  // Hairlines
  line: '#ECEEF2',
  lineHi: '#E1E4EA',
  // Marca + acentos (con su fondo suave)
  blue: '#1E40E0', blueDk: '#1733B8', blueSoft: '#EEF1FE',
  mint: '#00A372', mintSoft: '#E3F6EF',
  violet: '#7C5CFF', violetSoft: '#EFEBFF',
  amber: '#E07B00', amberSoft: '#FCF1E1',
  danger: '#DC2626', dangerSoft: '#FCEBEB',
  // Radii
  rChip: 10, rBtn: 14, rField: 16, rCard: 22, rPill: 999,
  // Sombras: muy suaves y planas (el sello Kinetic)
  // Reestructura visual (16 oct 2026): la sombra de tarjeta es la mínima de los grupos; «levantada» apenas más.
  shCard: '0 1px 2px rgba(17,19,24,0.04)',
  shRaise: '0 4px 14px rgba(17,19,24,0.08)',
  shBtn: '0 8px 22px rgba(30,64,224,0.24)',
  shPop: '0 16px 44px rgba(17,19,24,0.13)',
};

// Escala de espaciado base 8pt
const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, x2: 32, x3: 48 };

// Mapa de acentos para tarjetas de métrica / chips de estado
const ACCENTS = {
  blue: { c: KP.blue, soft: KP.blueSoft },
  mint: { c: KP.mint, soft: KP.mintSoft },
  violet: { c: KP.violet, soft: KP.violetSoft },
  amber: { c: KP.amber, soft: KP.amberSoft },
  danger: { c: KP.danger, soft: KP.dangerSoft },
};

// Etiqueta superior. Reestructura visual (16 oct 2026): ya no va en mayúsculas grises con espaciado, sino en letra normal y
// seminegrita, como los títulos de grupo de `components/ui`.
const eyebrow = (color = KP.ink2) => ({
  fontSize: 13.5, fontWeight: 700, color, lineHeight: 1.2,
});

// Tarjeta base: blanca, sin contorno, con la sombra mínima de los grupos (reestructura visual, 16 oct 2026).
const kpCard = (extra = {}) => ({
  background: KP.surface, borderRadius: 20, boxShadow: '0 1px 2px rgba(17,19,24,0.04)',
  ...extra,
});

/* ============================================================
   REESTRUCTURA VISUAL (15 oct 2026) — lo que comparten las piezas de `components/ui/`.
   Viene de las 43 capturas de Andrés en «REESTRUCTURA VISUAL»: mismo azul de siempre, pero en
   degradado hacia marino para lo que resume una pantalla, listas agrupadas blancas sobre gris claro,
   títulos de grupo en negro (ya no la etiqueta gris en mayúsculas) y botones altos.
   ============================================================ */
const UI = {
  // El degradado de la tarjeta que resume una pantalla y de la barra lateral.
  azul: 'linear-gradient(140deg, #2448E8 0%, #1733B8 48%, #0D1A66 100%)',
  azulVertical: 'linear-gradient(180deg, #1E40E0 0%, #1530A8 55%, #0C1A5E 100%)',
  azulSombra: '0 14px 32px rgba(23,51,184,0.26)',
  // Lo que hace fuera de su plan (pestaña Entrenos, 12 dic 2026): el mismo degradado, en morado.
  morado: 'linear-gradient(140deg, #4B3BB5 0%, #2E2378 100%)',
  // Superficies y hilos
  fondo: '#F2F3F7',
  tarjeta: '#FFFFFF',
  relleno: '#EBEDF1', // botón secundario, buscador, fondo del segmentado
  hilo: '#ECEEF2',
  // Medidas
  rTarjeta: 20, rGrupo: 18, rBoton: 16, rCampo: 14, rPastilla: 8,
  altoBoton: 52, altoFila: 56,
  sombraGrupo: '0 1px 2px rgba(17,19,24,0.04)',
};

/**
 * El tamaño de letra de un campo de texto con letra chica (13-15 px, para que quepa en el editor de la compu). En el teléfono sube a 16 px: con menos,
 * el iPhone acerca la pantalla al escribir y no la regresa (errores visuales, 3 dic 2026). `--letra-minima-campo` lo pone `index.css` solo en pantallas táctiles.
 */
const letraDeCampo = (px) => `max(${px}px, var(--letra-minima-campo, 0px))`;

export {
  letraDeCampo,
  T, FONT, NUM_STYLE, LT, PHASE_COLORS, DAY_FULL, CAT_COLORS, tipoDeSesion, COLORES_TIPO, oficioCorto,
  KP, SPACE, ACCENTS, eyebrow, kpCard, UI,
};
