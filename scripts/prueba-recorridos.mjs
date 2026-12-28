/* LOS RECORRIDOS, sin pantalla (27 dic 2026, docs/recorridos.md): los textos del encargo, a quién le salen solos y dónde cae la tarjeta. `node scripts/prueba-recorridos.mjs`.
   Que salgan de verdad, uno por uno, lo prueba `prueba-recorridos-en-pantalla.mjs` (WebKit). */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  CLAVE_APAGADOS, CUENTAS_NUEVAS_DESDE, RECORRIDOS, claveDeVisto, colocaLaTarjeta, desplazamientoParaVer, espacioLibre, huecoDe, listaDeRecorridos, pasosDe, recortaElHueco,
  recorridoDe, saleSolo, senalaLaCuenta,
} from '../src/lib/recorridos.js';

/* ------------------------------------------------ Textos: los del encargo, en su orden */
const dice = (id, contexto) => pasosDe(id, contexto).map((p) => `${p.titulo}: ${p.texto}`);
const METRICAS = (a, b) => [`Entrenos: ${a}`, `Progreso: ${b}`, 'Semanas: Esta semana comparada con las anteriores.', 'Salud: Pulso en reposo, variabilidad y sueño, con lo que mide el reloj.'];
const TEXTOS = {
  'inicio-coach': ['Agrega a tus atletas: Invítalos desde aquí y sigue su avance en esta pantalla.', 'Mensajes: Conversa con tus atletas en un solo lugar.', 'Ejercicios: Consulta el repertorio y agrega los tuyos con video.', 'Planes: Arma, guarda y asigna planes y workouts.', 'Vitrina: Publica planes para que otros los encuentren.', 'Tu cuenta: Toca tu foto para abrir tu perfil o cambiar a modo atleta.'],
  'cuenta-coach': ['Modo atleta: Usa la app como la ven tus atletas y vuelve cuando quieras.', 'Mi perfil: Tus datos, tu reloj, los avisos y todos los recorridos.', 'Conectar con IA: Consulta y edita planes desde ChatGPT o Claude.'],
  ficha: ['Edita el plan: Los cambios le llegan al atleta cuando guardas.', 'Asigna de Mis planes: Elige un programa, una rutina o un workout guardado.', 'Ver el plan: Consulta su plan como lo ve el atleta.', 'Entrenos y métricas: Revisa lo que hizo y cómo progresa.'],
  'metricas-coach': METRICAS('Cada semana, con lo que le toca y lo que hizo.', 'Cómo suben sus pesos en cada ejercicio.'),
  ejercicios: ['Agrega un ejercicio: Súmalo a tu repertorio con video, foto e indicaciones.', 'Filtra el repertorio: Por categoría o por grupo muscular.', 'Cambia la vista: En lista o en tarjetas.'],
  'mis-planes': ['Crea un plan: Workout, rutina, programa o clase.', 'Organiza en carpetas: Agrupa tus planes como prefieras.', 'Encuentra un plan: Busca por nombre o filtra por tipo.'],
  estructura: ['Define las semanas: Después puedes agregar o quitar.', 'Elige los días: Cada día tendrá su propia sesión.', 'Crea la estructura: Llena la semana 1 y cópiala al resto.'],
  sets: ['Define el formato: Series, AMRAP, EMOM, Tabata, intervalos y más.', 'Ajusta la unidad y la carga: Repeticiones, segundos o metros, con su peso o intensidad.'],
  'editor-cardio': ['Cambia la disciplina: Running, Cycling, Swimming y más.', 'Arma la sesión por partes: Agrega calentamiento, intervalos o sprints en el orden que quieras.'],
  vitrina: ['Completa tu página: Tu foto, tu frase y tu Instagram.', 'Publica un plan: Elige uno de Mis planes y comparte tu liga.'],
  'cuenta-atleta': ['Mi perfil: Tus datos, tu reloj, los avisos y todos los recorridos.', 'Conectar con IA: Pregunta por tu entrenamiento desde ChatGPT o Claude.'],
  'primer-plan': ['Empieza tu entreno: La app te guía ejercicio por ejercicio.', 'Cambia de día: Mueve la sesión si hoy no puedes entrenar.', 'Tu programa: Todas tus semanas, con lo que ya hiciste.'],
  'primer-entreno': ['Marca cada serie: Toca aquí al terminarla y empieza tu descanso.', 'Anota tus resultados: Guarda el peso y las repeticiones que hiciste.', 'Graba tu técnica: Envía un video para que tu coach la revise.', 'Ve todo el entreno: La lista completa de ejercicios.'],
  'primera-carrera': ['Elige la actividad: Correr, bici, caminar y más.', 'Ajustes: Activa la pausa automática.', 'Inicia: Tu recorrido y tu ritmo se miden desde aquí.'],
  'metricas-atleta': METRICAS('Cada semana, con lo que te toca y lo que hiciste.', 'Cómo suben tus pesos en cada ejercicio.'),
};
for (const [id, textos] of Object.entries(TEXTOS)) assert.deepEqual(dice(id), textos, id);
const semanas = ['Semanas: Toca una para editarla o agrega otra.', 'Organiza los días: Elige un día para crear su sesión.'];
assert.deepEqual(dice('editor-plan', { enCatalogo: true }), [...semanas, 'Guarda y asigna: Al guardar, puedes asignar el plan a tus atletas o a ti.']);
assert.deepEqual(dice('editor-plan', { enCatalogo: false }), [...semanas, 'Guarda los cambios: Le llegan al atleta cuando guardas.']);
const workout = (que) => ['Elige la disciplina: Cada una abre el editor que le corresponde.', 'Agrega un set: Selecciona ejercicios de tu repertorio.', 'Agrega otra sesión: Para días con entreno por la mañana y por la tarde.', `Guarda ${que}: Queda en Mis planes, listo para asignar.`];
assert.deepEqual(dice('editor-workout'), workout('el workout'));
assert.deepEqual(dice('editor-workout', { esClase: true }), workout('la clase'));
assert.equal(dice('rm', { unidad: 'kg' })[1], 'Guarda tus marcas: Los porcentajes de tu plan se convierten en kilos.');
assert.equal(dice('rm', { unidad: 'lb' })[1], 'Guarda tus marcas: Los porcentajes de tu plan se convierten en libras.');
assert.doesNotMatch(JSON.stringify(pasosDe('rm', { unidad: 'lb' })), /kg|kilos/, 'en libras, los ejemplos también');
assert.ok(RECORRIDOS.every((r) => TEXTOS[r.id] || ['editor-plan', 'editor-workout', 'rm', 'inicio-atleta'].includes(r.id)), 'ningún recorrido sin revisar aquí (el Inicio del atleta va en prueba-recorrido-del-home.mjs)');

// Cada pieza señalada existe en el código (un nombre mal escrito saltaría el paso en silencio).
const codigo = (function lee(dir) {
  return readdirSync(dir, { withFileTypes: true }).map((e) => (e.isDirectory() ? lee(`${dir}/${e.name}`) : /\.jsx?$/.test(e.name) && e.name !== 'recorridos.js' ? readFileSync(`${dir}/${e.name}`, 'utf8') : '')).join('\n');
}(new URL('../src', import.meta.url).pathname));
const marcas = new Set([...codigo.matchAll(/(?:data-recorrido|recorrido)(?:=|: ?)\{?["'`]([\w-]+)["'`]/g)].map((m) => m[1]));
for (const r of RECORRIDOS) for (const p of r.pasos) {
  if (p.buscar || /^(nav|met)-/.test(p.pieza)) continue; // `nav-<sección>` y `met-<pestaña>` se arman con su llave
  assert.ok(marcas.has(p.pieza) || codigo.includes(`'${p.pieza}'`), `«${p.pieza}» (${r.id}) no está marcada en ninguna pantalla`);
}

/* ------------------------------------------------ La lista de Mi perfil → Recorridos */
const enLista = (modo, c) => listaDeRecorridos(modo, c).flatMap((g) => g.recorridos.map((r) => r.id));
assert.deepEqual(enLista('coach'), ['inicio-coach', 'cuenta-coach', 'ficha', 'metricas-coach', 'ejercicios', 'mis-planes', 'estructura', 'editor-plan', 'sets', 'editor-workout', 'editor-cardio', 'vitrina']);
assert.deepEqual(enLista('atleta'), ['inicio-atleta', 'cuenta-atleta', 'primer-plan', 'primer-entreno', 'primera-carrera', 'metricas-atleta', 'rm']);
assert.ok(!enLista('atleta', { salud: true }).includes('rm'), 'un paciente de fisio no tiene 1RM');

/* ------------------------------------------------ A quién le salen solos */
const NUEVA = CUENTAS_NUEVAS_DESDE;
const VIEJA = '2026-12-01T00:00:00Z';
const todos = RECORRIDOS.map((r) => r.id);
const solos = (quien) => todos.filter((id) => saleSolo(id, quien));
assert.deepEqual(solos({ creada: NUEVA }), todos, 'cuenta nueva: todos');
assert.deepEqual(solos({ creada: VIEJA }), [], 'cuenta de antes: ninguno');
assert.deepEqual(solos({}), [], 'sin saber cuándo nació: ninguno');
assert.deepEqual(solos({ creada: VIEJA, esCoach: true }), ['cuenta-coach', 'inicio-atleta'], 'coach de antes: Tu cuenta y, en modo atleta, su Inicio');
assert.deepEqual(solos({ creada: NUEVA, visto: (k) => k === CLAVE_APAGADOS }), [], 'con el interruptor apagado, ninguno');
assert.deepEqual(solos({ creada: VIEJA, esCoach: true, visto: (k) => k === CLAVE_APAGADOS }), []);
const conVistos = (...v) => ({ creada: NUEVA, esCoach: true, visto: (k) => v.includes(k) });
assert.ok(!saleSolo('cuenta-atleta', conVistos(claveDeVisto('cuenta-coach'))), 'un coach no repite Tu cuenta en modo atleta');
assert.ok(!saleSolo('metricas-atleta', conVistos(claveDeVisto('metricas-coach'))), 'ni Entrenos y métricas');
assert.ok(saleSolo('inicio-atleta', conVistos(claveDeVisto('inicio-coach'))), 'el Inicio del atleta sí es otro');
assert.notEqual(claveDeVisto('cuenta-atleta'), claveDeVisto('cuenta-coach'), 'para un atleta son otra cosa');
assert.deepEqual(todos.filter(senalaLaCuenta), ['inicio-coach', 'inicio-atleta']);
assert.equal(recorridoDe('no-existe'), null);

/* ------------------------------------------------ Dónde cae la tarjeta */
const PANTALLAS = [
  { w: 320, h: 568, arriba: 20, abajo: 0 }, { w: 375, h: 667, arriba: 20, abajo: 0 }, { w: 390, h: 844, arriba: 47, abajo: 34 }, { w: 430, h: 932, arriba: 59, abajo: 34 },
  { w: 834, h: 1194, arriba: 24, abajo: 20 }, { w: 1280, h: 800, arriba: 0, abajo: 0 },
];
const encima = (a, b) => a.left < b.x + b.w && a.left + a.ancho > b.x && a.top < b.y + b.h && a.top + a.alto > b.y;
let puestas = 0;
for (const P of PANTALLAS) {
  for (const w of [44, 90, 160, P.w - 32]) for (const h of [36, 60, 140, 300]) for (const fx of [0, 0.3, 0.5, 0.8, 1]) for (const fy of [0, 0.25, 0.5, 0.75, 1]) for (const alto of [170, 240, 330]) {
    const hueco = huecoDe({ x: fx * (P.w - w), y: fy * (P.h - h), w, h }, P);
    assert.ok(hueco.x >= 4 && hueco.y >= 4 && hueco.x + hueco.w <= P.w - 4 && hueco.y + hueco.h <= P.h - 4, 'el foco se ve entero, con su borde');
    let usado = hueco;
    let t = colocaLaTarjeta({ hueco, alto, pantalla: P });
    if (!t) { // no cabe en ningún lado: el texto se desliza en lo que queda libre o, si es muy poco, el foco se recorta
      const libre = espacioLibre({ hueco, pantalla: P });
      if (libre >= 150) { t = colocaLaTarjeta({ hueco, alto: Math.min(alto, libre), pantalla: P }); assert.ok(t, 'con el tope sí cabe'); t = { ...t, alto: Math.min(alto, libre) }; } else {
        usado = recortaElHueco({ hueco, alto, pantalla: P });
        t = colocaLaTarjeta({ hueco: usado, alto, pantalla: P });
        if (!t) continue; // una pieza pegada al fondo sin nada que recortar: antes de llegar aquí la pantalla ya la subió
      }
    }
    const caja = { alto, ...t };
    puestas += 1;
    const donde = JSON.stringify([P.w, P.h, usado, caja]);
    assert.ok(caja.left >= 16 && caja.left + caja.ancho <= P.w - 16, `se sale de lado ${donde}`);
    assert.ok(caja.top >= P.arriba + 14 - 1 && caja.top + caja.alto <= P.h - P.abajo - 14 + 1, `se sale de alto ${donde}`);
    assert.ok(!encima(caja, usado), `tapa el botón ${donde}`);
    assert.ok(caja.ancho <= 350);
  }
}
assert.ok(puestas > 5000);
const SE = PANTALLAS[1];
const limites = { arriba: 104, abajo: 591 };
const baja = (top, bottom) => desplazamientoParaVer({ rect: { top, bottom }, alto: 190, pantalla: SE, limites });
assert.equal(baja(130, 200), 0, 'ya se ve');
assert.equal(baja(640, 800), 640 - 104, 'está abajo: la pantalla baja');
assert.equal(baja(-300, -230), -404, 'está arriba: la pantalla sube');
assert.equal(baja(400, 560), 0, 'se ve entera y la tarjeta cabe arriba');
assert.equal(baja(150, 560), 46, 'se ve entera pero la tarjeta no cabe: la acomoda');

console.log(`prueba-recorridos: todo bien (${RECORRIDOS.length} recorridos, ${puestas} acomodos)`);
