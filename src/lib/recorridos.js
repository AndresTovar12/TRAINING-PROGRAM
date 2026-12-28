/* LOS RECORRIDOS DE LA APP (27 dic 2026, encargo «Modo atleta y recorridos»; docs/recorridos.md; dibujo aprobado https://claude.ai/artifact/Y1WPAkFjSpmPx95nQBZvtg).
   Cada pantalla importante se explica sola la primera vez que se abre. Aquí vive TODO lo que se puede probar sin pantalla (`scripts/prueba-recorridos.mjs`): qué recorridos
   hay, sus textos, a quién le salen solos y dónde cae la tarjeta. La pantalla es `components/RecorridoGuiado.jsx` y cuándo sale, `lib/useRecorridoDePantalla.jsx`.

   REGLA: toda pantalla nueva importante lleva su recorrido aquí y aparece sola en Mi perfil → Recorridos.

   Un paso señala una pieza real de la pantalla: la marcada con `data-recorrido="<pieza>"` (o la que devuelva `buscar()`). Si no existe, está apagada o no aplica
   (`aplica(contexto)`), se salta. `dibujo`: la animación (`components/DibujosDelRecorrido.jsx`), `[nombre, ...datos]`.
   Textos EXACTOS del encargo: no se retocan sin preguntarle a Andrés. */

const porEtiqueta = (texto) => document.querySelector(`[aria-label^="${texto}"]`);
// La caja más chica que tiene a las dos piezas (la unidad y el peso de una línea; los botones de las semanas…).
const cajaCon = (a, b) => {
  let n = porEtiqueta(a);
  while (n && !n.querySelector(`[aria-label^="${b}"]`)) n = n.parentElement;
  return n;
};

const encendida = (pieza) => [...document.querySelectorAll(`[data-recorrido="${pieza}"]`)].find((el) => !el.disabled && el.getClientRects().length > 0) ?? null;

const CHAT = (a, b) => ['chat', a, b];
const SEMANA = ['dias', 0, 2, 4];
const GUARDA = ['guardar', 'Guardar', 'Guardado'];
const VIDEO = ['video'];

const METRICAS = (frases) => [
  { pieza: 'met-entrenos', titulo: 'Entrenos', texto: frases[0], dibujo: SEMANA },
  { pieza: 'met-progreso', titulo: 'Progreso', texto: frases[1], dibujo: ['barras', 30, 38, 44, 54, 62, 76] },
  { pieza: 'met-semanas', titulo: 'Semanas', texto: frases[2], dibujo: ['barras', 48, 56, 44, 60, 52, 70] },
  { pieza: 'met-salud', titulo: 'Salud', texto: 'Pulso en reposo, variabilidad y sueño, con lo que mide el reloj.', dibujo: ['filas', ['bpm', 'Pulso en reposo', '54'], ['h', 'Sueño', '7 h 40 min']] },
];

/** `modo`: en qué app vive. `grupo` y `nombre`: cómo sale en Mi perfil → Recorridos. `falta`: lo que dice ahí cuando todavía no se puede ver. */
export const RECORRIDOS = [
  /* ---------------------------------------------------------------- Coach */
  {
    id: 'inicio-coach', modo: 'coach', grupo: 'Al entrar', nombre: 'Inicio',
    pasos: [
      { pieza: 'agregar-atleta', titulo: 'Agrega a tus atletas', texto: 'Invítalos desde aquí y sigue su avance en esta pantalla.', dibujo: ['filas', ['1', 'Atleta 1', 'Con plan'], ['2', 'Atleta 2', 'Sin plan', 'Con plan']] },
      { pieza: 'nav-messages', titulo: 'Mensajes', texto: 'Conversa con tus atletas en un solo lugar.', dibujo: CHAT('¿Cómo te fue hoy?', 'Muy bien, completé todo') },
      { pieza: 'nav-exercises', titulo: 'Ejercicios', texto: 'Consulta el repertorio y agrega los tuyos con video.', dibujo: VIDEO },
      { pieza: 'nav-misplanes', titulo: 'Planes', texto: 'Arma, guarda y asigna planes y workouts.', dibujo: SEMANA },
      { pieza: 'nav-vitrina', titulo: 'Vitrina', texto: 'Publica planes para que otros los encuentren.', dibujo: ['plan', 'Fuerza desde cero', 'Publicado'] },
      { pieza: 'perfil', titulo: 'Tu cuenta', texto: 'Toca tu foto para abrir tu perfil o cambiar a modo atleta.', dibujo: ['modo'] },
    ],
  },
  {
    id: 'cuenta-coach', modo: 'coach', grupo: 'Al entrar', nombre: 'Tu cuenta',
    pasos: [
      { pieza: 'modo', titulo: 'Modo atleta', texto: 'Usa la app como la ven tus atletas y vuelve cuando quieras.', dibujo: ['modo'] },
      { pieza: 'mi-perfil', titulo: 'Mi perfil', texto: 'Tus datos, tu reloj, los avisos y todos los recorridos.' },
      { pieza: 'conectar-ia', titulo: 'Conectar con IA', texto: 'Consulta y edita planes desde ChatGPT o Claude.', dibujo: CHAT('Arma un plan de 4 semanas', 'Listo, ya está en su plan') },
    ],
  },
  {
    id: 'ficha', modo: 'coach', grupo: 'Atletas', nombre: 'Ficha del atleta', falta: 'Disponible cuando tengas un atleta.',
    pasos: [
      { pieza: 'editar-plan', titulo: 'Edita el plan', texto: 'Los cambios le llegan al atleta cuando guardas.', dibujo: GUARDA },
      { pieza: 'asignar', titulo: 'Asigna de Mis planes', texto: 'Elige un programa, una rutina o un workout guardado.', dibujo: ['filas', ['1', 'Atleta 1', 'Sin plan', 'Con plan']] },
      { pieza: 'ver-plan', titulo: 'Ver el plan', texto: 'Consulta su plan como lo ve el atleta.', dibujo: SEMANA },
      { pieza: 'metricas', titulo: 'Entrenos y métricas', texto: 'Revisa lo que hizo y cómo progresa.', dibujo: ['barras', 30, 38, 44, 54, 62, 76] },
    ],
  },
  {
    id: 'metricas-coach', modo: 'coach', grupo: 'Atletas', nombre: 'Entrenos y métricas', falta: 'Disponible cuando tengas un atleta.',
    pasos: METRICAS(['Cada semana, con lo que le toca y lo que hizo.', 'Cómo suben sus pesos en cada ejercicio.', 'Esta semana comparada con las anteriores.']),
  },
  {
    id: 'ejercicios', modo: 'coach', grupo: 'Planes y ejercicios', nombre: 'Ejercicios',
    pasos: [
      { pieza: 'agregar-ejercicio', titulo: 'Agrega un ejercicio', texto: 'Súmalo a tu repertorio con video, foto e indicaciones.', dibujo: VIDEO },
      { pieza: 'filtros-ejercicios', titulo: 'Filtra el repertorio', texto: 'Por categoría o por grupo muscular.', dibujo: ['opciones', 1, 'Pecho', 'Espalda', 'Pierna'] },
      { pieza: 'vista-ejercicios', titulo: 'Cambia la vista', texto: 'En lista o en tarjetas.' },
    ],
  },
  {
    id: 'mis-planes', modo: 'coach', grupo: 'Planes y ejercicios', nombre: 'Mis planes',
    pasos: [
      { pieza: 'crear-plan', titulo: 'Crea un plan', texto: 'Workout, rutina, programa o clase.', dibujo: ['opciones', 0, 'Workout', 'Rutina', 'Programa'] },
      { pieza: 'carpetas', titulo: 'Organiza en carpetas', texto: 'Agrupa tus planes como prefieras.', dibujo: ['filas', ['4', 'Fuerza', '4 planes'], ['2', 'Running', '2 planes']] },
      { pieza: 'buscar-planes', titulo: 'Encuentra un plan', texto: 'Busca por nombre o filtra por tipo.' },
    ],
  },
  {
    id: 'estructura', modo: 'coach', grupo: 'Planes y ejercicios', nombre: 'Estructura del plan',
    pasos: [
      { pieza: 'wiz-semanas', titulo: 'Define las semanas', texto: 'Después puedes agregar o quitar.', dibujo: ['opciones', 1, '2', '4', '6', '8'] },
      { pieza: 'wiz-dias', titulo: 'Elige los días', texto: 'Cada día tendrá su propia sesión.', dibujo: SEMANA },
      { pieza: 'wiz-crear', titulo: 'Crea la estructura', texto: 'Llena la semana 1 y cópiala al resto.' },
    ],
  },
  {
    id: 'editor-plan', modo: 'coach', grupo: 'Planes y ejercicios', nombre: 'Editor del plan',
    pasos: [
      { pieza: 'semanas', buscar: () => cajaCon('Agregar semana', 'Semana '), titulo: 'Semanas', texto: 'Toca una para editarla o agrega otra.', dibujo: ['opciones', 0, '1', '2', '3', '4'] },
      { pieza: 'guia', titulo: 'Organiza los días', texto: 'Elige un día para crear su sesión.' },
      {
        // Sin cambios, «Guardar» está apagado; desde Mis planes, en su lugar está «Asignar».
        pieza: 'guardar', buscar: () => encendida('guardar') ?? encendida('asignar-guardado'), dibujo: GUARDA,
        titulo: (c) => (c.enCatalogo ? 'Guarda y asigna' : 'Guarda los cambios'),
        texto: (c) => (c.enCatalogo ? 'Al guardar, puedes asignar el plan a tus atletas o a ti.' : 'Le llegan al atleta cuando guardas.'),
      },
    ],
  },
  {
    id: 'sets', modo: 'coach', grupo: 'Planes y ejercicios', nombre: 'Sets y ejercicios', falta: 'Disponible cuando guardes un workout con ejercicios.',
    pasos: [
      { pieza: 'formato', buscar: () => porEtiqueta('Formato del set'), titulo: 'Define el formato', texto: 'Series, AMRAP, EMOM, Tabata, intervalos y más.', dibujo: ['opciones', 1, 'Se repite', 'AMRAP', 'EMOM'] },
      { pieza: 'linea', buscar: () => cajaCon('Unidad', 'Peso o intensidad'), titulo: 'Ajusta la unidad y la carga', texto: 'Repeticiones, segundos o metros, con su peso o intensidad.', dibujo: ['opciones', 0, '10 reps', '30 s', '400 m'] },
    ],
  },
  {
    id: 'editor-workout', modo: 'coach', grupo: 'Planes y ejercicios', nombre: 'Editor de workout',
    pasos: [
      { pieza: 'disciplina', buscar: () => porEtiqueta('Disciplina de la sesión'), titulo: 'Elige la disciplina', texto: 'Cada una abre el editor que le corresponde.', dibujo: ['opciones', 0, 'Gym', 'Running', 'Cycling'] },
      { pieza: 'agregar-set', titulo: 'Agrega un set', texto: 'Selecciona ejercicios de tu repertorio.', dibujo: ['filas', ['1', 'Sentadilla', '3 × 10'], ['2', 'Remo', '3 × 12']] },
      { pieza: 'otra-sesion', titulo: 'Agrega otra sesión', texto: 'Para días con entreno por la mañana y por la tarde.' },
      { pieza: 'guardar', titulo: (c) => (c.esClase ? 'Guarda la clase' : 'Guarda el workout'), texto: 'Queda en Mis planes, listo para asignar.', dibujo: GUARDA },
    ],
  },
  {
    id: 'editor-cardio', modo: 'coach', grupo: 'Planes y ejercicios', nombre: 'Editor de cardio',
    pasos: [
      { pieza: 'disciplina', buscar: () => porEtiqueta('Disciplina de la sesión'), titulo: 'Cambia la disciplina', texto: 'Running, Cycling, Swimming y más.', dibujo: ['opciones', 0, 'Running', 'Cycling'] },
      { pieza: 'partes', titulo: 'Arma la sesión por partes', texto: 'Agrega calentamiento, intervalos o sprints en el orden que quieras.' },
    ],
  },
  {
    id: 'vitrina', modo: 'coach', grupo: 'Tu página', nombre: 'Vitrina',
    pasos: [
      { pieza: 'tu-pagina', titulo: 'Completa tu página', texto: 'Tu foto, tu frase y tu Instagram.' },
      { pieza: 'publicar-plan', titulo: 'Publica un plan', texto: 'Elige uno de Mis planes y comparte tu liga.', dibujo: ['plan', 'Fuerza desde cero', 'Publicado'] },
    ],
  },
  /* --------------------------------------------------------------- Atleta */
  {
    id: 'inicio-atleta', modo: 'atleta', grupo: 'Al entrar', nombre: 'Inicio',
    pasos: [
      { pieza: 'plan', titulo: 'Tu plan', texto: 'Aquí aparece el entreno de cada día.', dibujo: ['hoy', 'Cuerpo completo'] },
      {
        pieza: 'atajos', titulo: 'Salud y atajos',
        // Un paciente de fisio no tiene 1RM.
        texto: (c) => (c.salud ? 'Registra cómo te sientes y tus stickers.' : 'Registra cómo te sientes, tu 1RM y tus stickers.'),
        dibujo: (c) => (c.salud ? ['filas', ['✓', 'Salud de hoy', 'Sin registrar', 'Registrada']] : ['filas', ['1RM', 'Sentadilla', c.unidad === 'lb' ? '220 lb' : '100 kg'], ['✓', 'Salud de hoy', 'Sin registrar', 'Registrada']]),
      },
      // Con plan, «Entrenar» abre la sesión de hoy, no la lista de deportes: ese paso no aplica.
      { pieza: 'nav-plan', aplica: (c) => !c.conPlan, titulo: 'Entrenar', texto: 'Elige un deporte y empieza cuando quieras.', dibujo: ['opciones', 0, 'Correr', 'Bici', 'Natación'] },
      { pieza: 'registrar', titulo: 'Registrar', texto: 'Inicia una carrera o cualquier actividad fuera de tu plan.', dibujo: ['ruta'] },
      {
        pieza: 'nav-messages', titulo: 'Mensajes', texto: (c) => (c.esCoach ? 'Conversa con tus atletas en un solo lugar.' : 'Escríbele a tu coach desde aquí.'),
        dibujo: (c) => (c.esCoach ? CHAT('¿Cómo te fue hoy?', 'Muy bien, completé todo') : CHAT('Ya tienes tu plan', 'Gracias, empiezo hoy')),
      },
      { pieza: 'nav-explore', titulo: 'Explorar', texto: 'Encuentra planes creados por otros coaches.', dibujo: ['fotos'] },
      { pieza: 'perfil', titulo: 'Tu cuenta', texto: 'Toca tu foto para abrir tu perfil y tus ajustes.' },
    ],
  },
  {
    id: 'cuenta-atleta', modo: 'atleta', grupo: 'Al entrar', nombre: 'Tu cuenta', delCoach: 'cuenta-coach',
    pasos: [
      { pieza: 'mi-perfil', titulo: 'Mi perfil', texto: 'Tus datos, tu reloj, los avisos y todos los recorridos.' },
      { pieza: 'conectar-ia', titulo: 'Conectar con IA', texto: 'Pregunta por tu entrenamiento desde ChatGPT o Claude.', dibujo: CHAT('¿Qué me toca hoy?', 'Pierna: sentadilla 4 × 8') },
    ],
  },
  {
    id: 'primer-plan', modo: 'atleta', grupo: 'Tu plan', nombre: 'Tu primer plan', falta: 'Disponible el día que tengas un entreno en tu plan.',
    pasos: [
      { pieza: 'empezar', titulo: 'Empieza tu entreno', texto: 'La app te guía ejercicio por ejercicio.', dibujo: ['series', '3 series'] },
      { pieza: 'cambiar-de-dia', titulo: 'Cambia de día', texto: 'Mueve la sesión si hoy no puedes entrenar.', dibujo: ['dias', 1] },
      { pieza: 'programa', titulo: 'Tu programa', texto: 'Todas tus semanas, con lo que ya hiciste.', dibujo: ['barras', 76, 76, 76, 40, 40, 40] },
    ],
  },
  {
    id: 'primer-entreno', modo: 'atleta', grupo: 'Tu plan', nombre: 'Tu primer entreno', falta: 'Disponible el día que tengas un entreno en tu plan.',
    pasos: [
      { pieza: 'marcar-serie', titulo: 'Marca cada serie', texto: 'Toca aquí al terminarla y empieza tu descanso.', dibujo: ['series', '3 series'] },
      { pieza: 'anotar', titulo: 'Anota tus resultados', texto: 'Guarda el peso y las repeticiones que hiciste.', dibujo: (c) => (c.unidad === 'lb' ? ['filas', ['1', '10 reps', '90 lb'], ['2', '10 reps', '95 lb']] : ['filas', ['1', '10 reps', '40 kg'], ['2', '10 reps', '42.5 kg']]) },
      { pieza: 'tecnica', titulo: 'Graba tu técnica', texto: 'Envía un video para que tu coach la revise.', dibujo: VIDEO },
      { pieza: 'lista-entreno', titulo: 'Ve todo el entreno', texto: 'La lista completa de ejercicios.' },
    ],
  },
  {
    id: 'primera-carrera', modo: 'atleta', grupo: 'Actividades y avance', nombre: 'Tu primera carrera',
    pasos: [
      { pieza: 'actividad', titulo: 'Elige la actividad', texto: 'Correr, bici, caminar y más.', dibujo: ['opciones', 0, 'Correr', 'Bici', 'Caminar'] },
      { pieza: 'ajustes', titulo: 'Ajustes', texto: 'Activa la pausa automática.' },
      { pieza: 'iniciar', titulo: 'Inicia', texto: 'Tu recorrido y tu ritmo se miden desde aquí.', dibujo: ['ruta'] },
    ],
  },
  {
    id: 'metricas-atleta', modo: 'atleta', grupo: 'Actividades y avance', nombre: 'Entrenos y métricas', delCoach: 'metricas-coach',
    pasos: METRICAS(['Cada semana, con lo que te toca y lo que hiciste.', 'Cómo suben tus pesos en cada ejercicio.', 'Esta semana comparada con las anteriores.']),
  },
  {
    id: 'rm', modo: 'atleta', grupo: 'Actividades y avance', nombre: '1RM', aplica: (c) => !c.salud,
    pasos: [
      { pieza: 'calculadora', titulo: 'Calcula tu 1RM', texto: 'Escribe el peso y las repeticiones de una serie.', dibujo: (c) => (c.unidad === 'lb' ? ['filas', ['lb', '175 lb × 5', '201 lb']] : ['filas', ['kg', '80 kg × 5', '92 kg']]) },
      {
        pieza: 'guardados', titulo: 'Guarda tus marcas', texto: (c) => `Los porcentajes de tu plan se convierten en ${c.unidad === 'lb' ? 'libras' : 'kilos'}.`,
        dibujo: (c) => ['filas', ['75%', 'Back Squat', c.unidad === 'lb' ? '≈ 165 lb' : '≈ 75 kg']],
      },
    ],
  },
];

export const recorridoDe = (id) => RECORRIDOS.find((r) => r.id === id) ?? null;
/** ¿Uno de sus pasos es el botón de la cuenta? */
export const senalaLaCuenta = (id) => !!recorridoDe(id)?.pasos.some((p) => p.pieza === 'perfil');
const resuelve = (x, c) => (typeof x === 'function' ? x(c) : x);

/** Los pasos de un recorrido para esta persona, con sus textos ya dichos. `t`: las palabras de su oficio (`usePalabras`). */
export function pasosDe(id, contexto = {}, t = (x) => x) {
  return (recorridoDe(id)?.pasos ?? []).filter((p) => !p.aplica || p.aplica(contexto)).map((p) => ({
    pieza: p.pieza, buscar: p.buscar, titulo: t(resuelve(p.titulo, contexto)), texto: t(resuelve(p.texto, contexto)), dibujo: resuelve(p.dibujo, contexto) ?? null,
  }));
}

/** Los que salen en Mi perfil → Recorridos, por grupos y en orden. */
export function listaDeRecorridos(modo, contexto = {}) {
  const grupos = [];
  RECORRIDOS.filter((r) => r.modo === modo && (!r.aplica || r.aplica(contexto))).forEach((r) => {
    const g = grupos.find((x) => x.nombre === r.grupo);
    if (g) g.recorridos.push(r); else grupos.push({ nombre: r.grupo, recorridos: [r] });
  });
  return grupos;
}

/* ---------------------------------------------------------------- A quién le sale solo */

/** Lo guardado en la cuenta (`ui:avisos-vistos`): `recorrido-visto:<id>` y el interruptor «Mostrar automáticamente» (la llave está solo cuando se apagó). */
export const CLAVE_APAGADOS = 'recorridos:apagados';
/** Un profesional ve «Tu cuenta» y «Entrenos y métricas» una vez, en el modo en que le toque: los dos modos comparten la llave. */
export function claveDeVisto(id, { esCoach = false } = {}) {
  const r = recorridoDe(id);
  return `recorrido-visto:${esCoach && r?.delCoach ? r.delCoach : id}`;
}

/** Las cuentas creadas antes de esta versión ya conocen la app: no les sale ninguno solo. (28 dic 2026, 00:00 en México.) */
export const CUENTAS_NUEVAS_DESDE = '2026-12-28T06:00:00Z';
/** Lo que cambió para un profesional que ya estaba: «Tu cuenta» (el modo atleta es nuevo) y, al entrar a modo atleta por primera vez, el Inicio del atleta. */
const TAMBIEN_A_UN_COACH_DE_ANTES = ['cuenta-coach', 'inicio-atleta'];

/** ¿Sale solo? `creada`: cuándo nació la cuenta. `visto(clave)`: lo guardado. */
export function saleSolo(id, { creada, esCoach = false, visto = () => false } = {}) {
  if (visto(CLAVE_APAGADOS) || visto(claveDeVisto(id, { esCoach }))) return false;
  if (creada && Date.parse(creada) >= Date.parse(CUENTAS_NUEVAS_DESDE)) return true;
  return esCoach && TAMBIEN_A_UN_COACH_DE_ANTES.includes(id);
}

/* ---------------------------------------------------------------- Dónde cae la tarjeta */

/** Lo que el foco abraza alrededor de la pieza, y la distancia del foco a la tarjeta. */
export const MARGEN_DEL_FOCO = 5;
const SEPARACION = 15;
const ORILLA = 16;
export const ANCHO_DE_LA_TARJETA = 350;
const entre = (n, min, max) => Math.min(Math.max(n, min), max);

/** El hueco del foco sobre una pieza: su rectángulo con margen, sin salirse de la pantalla (el borde blanco y azul necesita 4 px más). `radio`: la esquina de la pieza. */
export function huecoDe(r, pantalla, radio = 14) {
  const o = 4 + MARGEN_DEL_FOCO;
  const x = Math.max(r.x, o); const y = Math.max(r.y, o);
  const w = Math.max(0, Math.min(r.x + r.w, pantalla.w - o) - x); const h = Math.max(0, Math.min(r.y + r.h, pantalla.h - o) - y);
  const caja = { x: x - MARGEN_DEL_FOCO, y: y - MARGEN_DEL_FOCO, w: w + MARGEN_DEL_FOCO * 2, h: h + MARGEN_DEL_FOCO * 2 };
  return { ...caja, radio: Math.min(radio + MARGEN_DEL_FOCO, caja.h / 2, caja.w / 2) };
}

/**
 * Dónde va la tarjeta: DEBAJO del botón si cabe; si no, arriba; si no, a un lado. `null` si no cabe en ninguno (se quita la animación y se vuelve a intentar).
 * `pantalla` { w, h, arriba, abajo }: el tamaño y lo que tapan la hora y la barrita del iPhone. Devuelve `{ left, top, lado, pico }`: `pico` es el centro del pico, medido
 * desde la esquina de la tarjeta (a lo ancho si va arriba o abajo; a lo alto si va a un lado).
 */
export function colocaLaTarjeta({ hueco, alto, pantalla, ancho = Math.min(ANCHO_DE_LA_TARJETA, pantalla.w - ORILLA * 2) }) {
  const tope = pantalla.arriba + 14;
  const fondo = pantalla.h - pantalla.abajo - 14;
  const cx = hueco.x + hueco.w / 2;
  const cy = hueco.y + hueco.h / 2;
  const left = entre(cx - ancho / 2, ORILLA, pantalla.w - ORILLA - ancho);
  const picoX = entre(cx - left, 24, ancho - 24);
  const debajo = hueco.y + hueco.h + SEPARACION;
  if (debajo + alto <= fondo) return { left, top: Math.max(debajo, tope), lado: 'abajo', pico: picoX, ancho };
  const arriba = hueco.y - SEPARACION - alto;
  if (arriba >= tope) return { left, top: arriba, lado: 'arriba', pico: picoX, ancho };
  if (alto > fondo - tope) return null;
  const top = entre(cy - alto / 2, tope, fondo - alto);
  const picoY = entre(cy - top, 22, alto - 22);
  const izquierda = hueco.x - SEPARACION - ancho;
  if (izquierda >= ORILLA) return { left: izquierda, top, lado: 'izquierda', pico: picoY, ancho };
  const derecha = hueco.x + hueco.w + SEPARACION;
  if (derecha + ancho <= pantalla.w - ORILLA) return { left: derecha, top, lado: 'derecha', pico: picoY, ancho };
  return null;
}

/**
 * Cuando una pieza es tan alta que ni sin animación cabe la tarjeta junto a ella (la lista de los días en un iPhone chico): el foco abraza solo la parte de arriba, lo justo para
 * que la tarjeta quepa debajo sin taparla. Nunca menos de 56 px.
 */
export function recortaElHueco({ hueco, alto, pantalla }) {
  const fondo = pantalla.h - pantalla.abajo - 14;
  const y = Math.max(hueco.y, pantalla.arriba + 9);
  const h = Math.max(56, Math.min(hueco.h - (y - hueco.y), fondo - alto - SEPARACION - y));
  return { ...hueco, y, h, radio: Math.min(hueco.radio, h / 2) };
}

/** Lo más alto que puede ser una tarjeta arriba o abajo de la pieza, sin taparla ni salirse. */
export const espacioLibre = ({ hueco, pantalla }) => Math.floor(Math.max(pantalla.h - pantalla.abajo - 14 - (hueco.y + hueco.h + SEPARACION), hueco.y - SEPARACION - (pantalla.arriba + 14)));

/**
 * Cuánto hay que bajar (o subir) la pantalla para ver una pieza: 0 si se ve entera y la tarjeta cabe junto a ella; si no, lo que falta para dejarla arriba de la franja libre, que es
 * donde más espacio le queda a la tarjeta. `rect` { top, bottom }; `limites` { arriba, abajo }: la franja entre las barras fijas de esa pantalla.
 */
export function desplazamientoParaVer({ rect, alto, pantalla, limites }) {
  const seVe = rect.top >= limites.arriba && rect.bottom <= limites.abajo;
  const junto = SEPARACION + MARGEN_DEL_FOCO;
  const cabe = rect.bottom + junto + alto <= pantalla.h - pantalla.abajo - 14 || rect.top - junto - alto >= pantalla.arriba + 14;
  if (seVe && cabe) return 0;
  return Math.round(rect.top - limites.arriba);
}
