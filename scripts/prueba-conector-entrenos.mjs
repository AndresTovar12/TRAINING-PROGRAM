/**
 * LO QUE LA IA PUEDE PEDIR DE LOS ENTRENOS (27 dic 2026), con las herramientas de verdad y una base en memoria. Va con `prueba-conector-entreno-completo.mjs` (que ningún dato
 * de un entreno se pierda) y vigila lo que falta entre esa función y la IA:
 *   1. de CADA disciplina y formato de la app, el coach y el atleta reciben el entreno completo, tal cual;
 *   2. la semana, el periodo, el progreso y Salud traen los números de las funciones que usan las pantallas, y un campo nuevo de esas funciones no se queda en el camino;
 *   3. las pantallas de Entrenos y métricas solo calculan con archivos que el conector también tiene;
 *   4. sin el permiso del atleta no sale nada de lo que hizo;
 *   5. un día de una semana que ya pasó da la sesión de ese día.
 * Ninguna lista de disciplinas está escrita aquí: salen de los catálogos de la app (`simula-entrenos.mjs`).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { conector, mcp } from './conector-en-node.mjs';
import { diasDeTodo, hazEntreno } from './simula-entrenos.mjs';

const { baseEnMemoria } = await import('./mcp-prueba-comun.ts');
const { accesos } = await mcp('accesoIA.ts');
const { fechaDelAtleta } = await mcp('util.ts');
const { desfaseDeLaZona } = await mcp('entrenos.ts');
const { lunesDe, sumaDias } = await mcp('app/metricas/forma.js');
const { entrenoCompleto } = await mcp('app/metricas/entrenoCompleto.js');
const { analisisDeFuerza, progresoPorEjercicio, estadoDelProgreso } = await mcp('app/metricas/fuerza.js');
const { sesionesGuiadas } = await mcp('app/metricas/porSerie.js');
const { isoWeekKey } = await mcp('app/training-utils.js');

let fallas = 0; let bienes = 0;
const revisa = (ok, t) => { if (ok) bienes += 1; else { fallas += 1; if (fallas <= 40) console.log(`✗ ${t}`); } };
const iguales = (a, b, t) => { const x = JSON.stringify(a); const y = JSON.stringify(b); revisa(x === y, `${t}\n   esperaba ${y?.slice(0, 300)}\n   salió    ${x?.slice(0, 300)}`); };

const HOY = fechaDelAtleta().texto;
const LUNES = lunesDe(HOY);
const DESFASE = desfaseDeLaZona();
const ms = (dia, hora) => Date.parse(`${dia}T00:00:00Z`) + hora * 3600000 - DESFASE * 60000;
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/* ---- El atleta de mentira: un plan con una semana por cada 6 sesiones de «todo», ya hecho hasta la semana pasada ---- */
const todo = diasDeTodo();
const POR_SEMANA = 6;
const semanas = Array.from({ length: Math.ceil(todo.length / POR_SEMANA) + 1 }, (_, w) => ({ num: w + 1, days: todo.slice(w * POR_SEMANA, (w + 1) * POR_SEMANA).map((x, i) => ({ ...x.dia, day: DIAS[i] })) }));
const ultima = semanas.length - 1;
semanas[ultima].days = [{ day: 'Lun', name: 'Lunes de esta semana', exercises: todo[0].dia.exercises }];
const lunesDeLa = (w) => sumaDias(LUNES, -7 * (ultima - w));
const fases = [{ id: 'f1', name: 'Fase 1', mode: 'progressive', weekData: semanas }];
const sesiones = {}; const actividades = []; const series = [];
todo.forEach((x, k) => {
  const w = Math.floor(k / POR_SEMANA); const i = k % POR_SEMANA;
  const dia = sumaDias(lunesDeLa(w), i);
  if (k === 3) return; // esta se la saltó
  const id = `f1-w${w + 1}-d${i}`;
  const { registro, fin } = hazEntreno(semanas[w].days[i], ms(dia, 19.5), { ...(k === 4 ? { hasta: 2 } : null), kilos: (n) => 60 + w * 2.5 + n }); // de noche: en Greenwich ya es otro día
  sesiones[id] = registro;
  if (k % 2 === 0) {
    const inicio = registro.entreno.inicio; const n = Math.max(120, Math.round((fin - inicio) / 1000));
    actividades.push({
      id: `reloj-${k}`, atleta_id: 'a1', origen: 'healthkit', formato: null, dispositivo: 'Apple Watch', deporte: k % 4 ? 'correr' : 'fuerza', titulo: null, inicio: new Date(inicio).toISOString(), fin: new Date(inicio + n * 1000).toISOString(),
      desfase_min: DESFASE, duracion_s: n, movimiento_s: n - 60, distancia_m: k % 4 ? 5200 : null, fc_media: 141, fc_max: 172, fc_min: 88, kcal_activas: 420, kcal_totales: 500, zonas_s: [100, 200, 300, 60, 20], umbrales: { fc_max: 190 }, carga: 55,
      carga_metodo: 'pulso', vueltas: [{ n: 1, tipo: 'km', dur: 300, dist: 1000, fc: 150 }], metricas: null, sesion: null,
    });
    series.push({ actividad_id: `reloj-${k}`, atleta_id: 'a1', series: { t: Array.from({ length: 60 }, (_, j) => (j * n) / 59), fc: Array.from({ length: 60 }, (_, j) => 110 + (j % 50)) } });
  }
});
const DIA_LIBRE = sumaDias(lunesDeLa(0), 6);
actividades.push({ id: 'libre', atleta_id: 'a1', origen: 'archivo', dispositivo: 'Garmin', deporte: 'bici', titulo: 'Rodada larga', inicio: new Date(ms(DIA_LIBRE, 8)).toISOString(), fin: new Date(ms(DIA_LIBRE, 10)).toISOString(), desfase_min: DESFASE, duracion_s: 7200, movimiento_s: 7000, distancia_m: 52000, fc_media: 130, carga: 90, zonas_s: [0, 7200, 0, 0, 0], vueltas: null, metricas: null, umbrales: null, sesion: null });
const recuperacion = Array.from({ length: 200 }, (_, i) => ({ atleta_id: 'a1', dia: sumaDias(HOY, i - 199), fc_reposo: 50 + (i % 5), hrv_ms: 60 + (i % 7), sueno_s: 27000, sueno_profundo_s: 5000, sueno_rem_s: 6000, pasos: 9000 + i, vo2max: 48.2, peso_kg: 72.4, spo2: 97, frec_respiratoria: 14.3 }));
const estado = { 'wr:sessions': sesiones, 'wr:cursor': { phaseId: 'f1', weekNum: ultima + 1, dayIdx: 0, fijadoEn: isoWeekKey(new Date(`${HOY}T12:00:00`)) }, 'wr:wellness': { [HOY]: { soreness: 3 } } };

const PERSONA = { id: 'a1', username: 'zz_atleta', full_name: 'Atleta Prueba', role: 'user', is_owner: false, coach_id: 'c1', is_active: true, unidad_peso: 'kg', genero: null, created_at: '2026-01-01', perfil_completo: true };
const base = (cambia = {}) => baseEnMemoria({
  profiles: [PERSONA], plans: [{ id: 'p1', user_id: 'a1', title: 'Plan', status: 'active', data: { kind: 'periodized', phases: fases }, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01', profesional_id: null }],
  user_app_state: [{ user_id: 'a1', data: estado }], actividades, actividad_series: series, recuperacion_diaria: recuperacion, actividades_previas: [], recuperacion_previa: [], dispositivos_conectados: [], invitaciones: [], ...cambia,
}, {
  memoria: ['plans', 'user_app_state', 'actividades', 'actividad_series', 'recuperacion_diaria', 'dispositivos_conectados', 'invitaciones'],
  rpcs: { nombres_del_equipo: () => [{ profesional_id: 'c1', full_name: 'Coach Prueba', username: 'zz_coach', profesion: 'Coach deportivo', es_principal: true, estado: 'activo', alta_en: null }] },
}).db;
accesos.con = async (ids) => ids;
const db = base();
const coach = await conector({ id: 'c1', rol: 'coach', db });
const atleta = await conector({ id: 'a1', rol: 'atleta', coachId: 'c1', db });
const pide = async (c, nombre, datos) => { const r = await c.llama(nombre, datos); if (r.isError) { revisa(false, `${nombre} ${JSON.stringify(datos)} → ${r.texto}`); return {}; } return r.datos; };

/* ---- 1 y 5. Cada disciplina y formato, por su fecha ---- */
let masLargo = 0;
for (const [k, x] of todo.entries()) {
  const w = Math.floor(k / POR_SEMANA); const i = k % POR_SEMANA;
  const fecha = sumaDias(lunesDeLa(w), i);
  const d = semanas[w].days[i];
  const id = `f1-w${w + 1}-d${i}`;
  const suCoach = await pide(coach, 'ver_dia_de_atleta', { atleta: 'zz_atleta', fecha });
  const suyo = await pide(atleta, 'ver_mi_dia', { fecha });
  revisa(suCoach.sesiones?.length === 1 && suCoach.sesiones[0].sesion === d.name && suCoach.sesiones[0].semana === w + 1, `${x.nombre} (${fecha}): el coach no recibe la sesión de ese día`);
  const a = actividades.find((y) => y.id === `reloj-${k}`) ?? null;
  const esperado = sesiones[id] ? JSON.parse(JSON.stringify(entrenoCompleto({ registro: sesiones[id], dia: d, actividad: a, series: series.find((s) => s.actividad_id === a?.id)?.series ?? null, unidadPeso: 'kg', desfaseMin: DESFASE }))) : undefined;
  iguales(suCoach.sesiones?.[0]?.entreno_completo, esperado, `${x.nombre}: el coach no recibe el entreno completo`);
  iguales(suyo.sesiones?.[0]?.entreno_completo, esperado, `${x.nombre}: el atleta no recibe el entreno completo`);
  masLargo = Math.max(masLargo, JSON.stringify(suCoach).length);
  if (a) { const abierto = await pide(coach, 'abrir_entreno_de_atleta', { id: a.id }); iguales(abierto.entreno_completo, esperado, `${x.nombre}: abrir_entreno no trae lo mismo`); }
}
const libre = await pide(coach, 'ver_dia_de_atleta', { atleta: 'zz_atleta', fecha: DIA_LIBRE });
revisa(libre.otros_entrenos?.[0]?.deporte && libre.otros_entrenos[0].reloj_o_gps, 'lo que hizo por su cuenta sale en su día');

/* ---- 2. La semana ---- */
for (const [c, nombre, saca] of [[coach, 'ver_semana_de_atleta', (r) => r], [atleta, 'ver_mi_semana', (r) => r.como_vas]]) {
  const r = saca(await pide(c, nombre, { ...(c === coach ? { atleta: 'zz_atleta' } : null), fecha: lunesDeLa(0) }));
  const p = r?.programas?.[0];
  iguales(p?.como_va, `${POR_SEMANA - 2} de ${POR_SEMANA}, 1 saltada, 1 sin terminar`, `${nombre}: el total de la semana`);
  iguales(p?.sesiones?.map((s) => s.estado), ['hecha', 'hecha', 'hecha', 'saltada', 'sin terminar', 'hecha'], `${nombre}: el estado de cada sesión`);
  iguales(r?.otros_entrenos?.length, 1, `${nombre}: lo de su cuenta`);
  revisa(r?.en_numeros?.entrenos === POR_SEMANA && r.en_numeros.levantado && r.en_numeros.series > 0 && r.en_numeros.tiempo_por_zona, `${nombre}: los números de la semana (${JSON.stringify(r?.en_numeros)})`);
}

/* ---- 2. El periodo, el progreso y Salud ---- */
const guiadas = sesionesGuiadas(estado);
for (const [titulo, n] of [['8 semanas', 8], ['12 semanas', 12], ['6 meses', 26]]) {
  const r = await pide(coach, 'ver_metricas_de_atleta', { atleta: 'zz_atleta', periodo: titulo });
  const f = analisisDeFuerza(guiadas, { hoy: HOY, semanas: n, desfaseMin: DESFASE });
  iguales(r.ultimas_semanas?.length, n, `${titulo}: cuántas semanas`);
  iguales(r.ultimas_semanas?.map((s) => s.levantado ?? null), f.semanas.map((s) => (s.kilos ? `${Math.round(s.kilos).toLocaleString('en-US')} kg` : null)), `${titulo}: los kilos de cada semana`);
  iguales(r.ultimas_semanas?.map((s) => s.series ?? 0), f.semanas.map((s) => s.series), `${titulo}: las series de cada semana`);
  revisa(r.forma?.lectura && r.esta_semana_contra_la_pasada?.kilos && r.zonas_de_pulso_4_semanas?.pulsaciones_de_cada_zona?.Z5 && r.recuperacion && r.ultimas_semanas.some((s) => s.del_plan && s.condicion !== undefined), `${titulo}: falta algo de la pestaña Semanas`);
}
const enSemanas = await pide(atleta, 'ver_mi_progreso', { parte: 'semanas', periodo: '12 semanas' });
iguales(enSemanas.semanas?.length, 12, 'ver_mi_progreso: las semanas del atleta');
for (const [periodo, n] of [['4 semanas', 4], ['3 meses', 13], ['6 meses', 26]]) for (const [medir, m] of [['peso más alto', 'peso'], ['máximo estimado', 'e1rm']]) {
  const app = progresoPorEjercicio(guiadas, { hoy: HOY, semanas: n, medir: m, desfaseMin: DESFASE });
  const r = await pide(coach, 'ver_progreso_de_atleta', { atleta: 'zz_atleta', periodo, medir });
  const mio = await pide(atleta, 'ver_mi_progreso', { periodo, medir });
  iguales(r.ejercicios?.map((e) => [e.ejercicio, e.como_va, e.series_con_peso]), app.map((e) => [e.nombre, estadoDelProgreso(e).texto, e.veces]), `progreso ${periodo}, ${medir}`);
  iguales(mio.como_van_tus_ejercicios?.ejercicios, r.ejercicios, `progreso ${periodo}, ${medir}: el atleta y su coach`);
  revisa(![...(r.ejercicios ?? [])].some((e) => e.otros_datos), 'un dato nuevo del progreso no tiene su nombre en `progresoDicho` (entrenos.ts)');
  const uno = await pide(coach, 'ver_progreso_de_atleta', { atleta: 'zz_atleta', periodo, medir, ejercicio: app[0]?.nombre });
  iguales(uno.ejercicios?.[0]?.semana_por_semana?.length, app[0]?.puntos.length, `progreso de un ejercicio, ${periodo}`);
}
const salud = await pide(coach, 'ver_recuperacion_de_atleta', { atleta: 'zz_atleta', dias: 180 });
revisa(/ vs lo normal$/.test(salud.resumen?.pulso_en_reposo?.contra_lo_normal ?? ''), 'Salud no dice cuánto cambió contra lo normal');
iguales(salud.dias?.length, 180, 'Salud: 180 días');
revisa(salud.resumen?.lectura && salud.resumen.sueno_por_noche_7_dias === '7.5 h' && Object.keys(salud.resumen.otras_medidas).length === 5 && salud.resumen.normal_en_el_periodo.hrv, 'Salud: el resumen');
revisa(['pulso_en_reposo', 'hrv_ms', 'sueno', 'sueno_profundo', 'sueno_rem', 'sueno_ligero', 'pasos', 'vo2max', 'peso_kg', 'oxigeno_en_sangre', 'respiraciones_por_min'].every((k) => salud.dias?.[0]?.[k] !== undefined), 'Salud: falta una medida de cada día');
const enSalud = await pide(atleta, 'ver_mi_progreso', { parte: 'salud', dias: 30 });
iguales(enSalud.dias, salud.dias?.slice(0, 30), 'Salud: el atleta y su coach');

/* ---- Salud apagada para una IA ---- */
const sinSalud = await conector({ id: 'c1', rol: 'coach', db, sinSalud: true });
const sinSaludA = await conector({ id: 'a1', rol: 'atleta', coachId: 'c1', db, sinSalud: true });
revisa(!sinSalud.herramientas.has('ver_recuperacion_de_atleta') && !sinSaludA.herramientas.has('anotar_bienestar'), 'con Salud apagada no hay herramientas de Salud');
for (const c of [sinSalud, sinSaludA]) revisa(!/hrv|pulso en reposo|bienestar/i.test(c.instrucciones + [...c.herramientas.values()].filter((h) => !/anotar_|ver_atleta/.test(h.def.title)).map((h) => h.def.description).join(' ').replace(/bienestar de los últimos días, sus 1RM/g, '')), 'con Salud apagada, algo la sigue ofreciendo');
revisa(!(await pide(sinSalud, 'ver_metricas_de_atleta', { atleta: 'zz_atleta' })).recuperacion && !(await pide(sinSalud, 'ver_atleta', { atleta: 'zz_atleta' })).bienestar_reciente, 'con Salud apagada, algo la sigue diciendo');
for (const [que, args] of [['ver_metricas_de_atleta', {}], ['ver_dia_de_atleta', { fecha: sumaDias(lunesDeLa(0), 0) }]]) {
  const t = JSON.stringify(await pide(sinSalud, que, { atleta: 'zz_atleta', ...args }));
  revisa(!/pulso_en_reposo|hrv|sueno|oxigeno|vo2/.test(t) && /pulso_medio/.test(t), `con Salud apagada, ${que} debe dar el pulso del entreno y nada de Salud`);
}
const { sinSalud: apagada } = await mcp('cuidado.ts');
iguales([await apagada('x', ['chatgpt'], async () => 'ChatGPT'), await apagada('x', ['chatgpt'], async () => 'Claude'), await apagada('x', [], async () => 'ChatGPT'), await apagada(null, ['chatgpt']), await apagada('x', ['chatgpt'], async () => { throw new Error('sin red'); })], [true, false, false, false, true], 'el interruptor de Salud');

/* ---- 4. Sin permiso ---- */
accesos.con = async () => [];
const PROHIBIDO = /entreno_completo|otros_entrenos|saltada|hecha|como_va|levantado|kg|pulso|"tiempo"/;
for (const [nombre, h] of coach.herramientas) {
  if (!/_de_atleta$|^ver_atleta$|^abrir_entreno/.test(nombre) || !h.def.annotations.readOnlyHint) continue;
  const r = await coach.llama(nombre, nombre === 'abrir_entreno_de_atleta' ? { id: 'libre' } : { atleta: 'zz_atleta', ...(nombre === 'ver_dia_de_atleta' ? { fecha: DIA_LIBRE } : null) });
  if (['ver_plan_de_atleta', 'ver_historial_del_plan', 'ver_atleta', 'ver_dia_de_atleta'].includes(nombre)) { revisa(!/entreno_completo|otros_entrenos|saltada|bienestar_reciente|"hecha"/.test(JSON.stringify(r.datos)), `sin permiso, ${nombre} dice algo de lo que hizo`); continue; }
  revisa(r.datos?.acceso_autorizado === false && !PROHIBIDO.test(JSON.stringify({ ...r.datos, mensaje: '' })), `sin permiso, ${nombre} responde: ${r.texto.slice(0, 200)}`);
}
accesos.con = async (ids) => ids;

/* ---- 3. Las pantallas solo calculan con lo que el conector también tiene ---- */
const raiz = new URL('..', import.meta.url).pathname;
const compartidos = readFileSync(`${raiz}scripts/compartir-con-mcp.mjs`, 'utf8');
/* Lo que no es un dato de un entreno: importar archivos, conectar el reloj, y leer de la base (`metricasApi`; las columnas las vigila la otra prueba). */
const NO_SON_DATOS = /^(metricas\/(importa|lee|formatos?DeArchivo|conecta|salud(?!DelReloj))|metricasApi$)/;
readdirSync(`${raiz}src/features/metricas`).filter((f) => /\.jsx?$/.test(f) && !/Importar|Conecta|graficasUtil/.test(f)).forEach((f) => {
  [...readFileSync(`${raiz}src/features/metricas/${f}`, 'utf8').matchAll(/from '@\/lib\/((?:metricas\/|semanas|entrenos)[^']+)'/g)].forEach(([, m]) => {
    const archivo = m.endsWith('.js') ? m : `${m}.js`;
    revisa(NO_SON_DATOS.test(m) || compartidos.includes(`'${archivo}'`), `${f} calcula con lib/${archivo}, que el conector no tiene: agrégalo a compartir-con-mcp y dilo en entrenos.ts`);
  });
});

console.log(fallas ? `prueba-conector-entrenos: ${fallas} fallas, ${bienes} bien.` : `prueba-conector-entrenos: ${bienes} comprobaciones, todo bien (${todo.length} sesiones de todas las disciplinas y formatos; el día más largo, ${Math.round(masLargo / 1024)} KB).`);
process.exit(fallas ? 1 : 0);
