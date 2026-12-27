/* ENTRENOS DE MENTIRA para las pruebas (27 dic 2026): una sesión de CADA disciplina y de CADA formato de Set, y lo que quedaría guardado al hacerla. Nada está escrito a mano por
   disciplina: sale de los mismos catálogos que los editores (`DISCIPLINAS`, `catalogoDe`, `FORMATOS` de Híbrido, `IDS_DE_FORMATOS`), y lo guardado lo escriben las funciones de
   la app (`marcaListo`, `saltaPaso`, `limpiaResultado`, `terminaSesion`). Una disciplina o un formato nuevo entra solo. */
import { DISCIPLINAS, catalogoDe, piezasDe, sesionDesdePalabras } from '../src/lib/sesionEnPalabras.js';
import { FORMATOS as FORMATOS_DE_HIBRIDO } from '../src/lib/hibrido.js';
import { IDS_DE_FORMATOS, expande, formatoNuevo, limpiaResultado, nombreDeFormato, ponFormato } from '../src/lib/formatos.js';
import { empiezaPaso, iniciaEntreno, marcaListo, pasosDeLaSesion, saltaPaso, terminaSesion } from '../src/lib/entreno.js';

const FICHAS = [
  { id: 'e1', name: 'Sentadilla', equipment: 'Barra', carga_tipo: 'kg', medida: 'reps' }, { id: 'e2', name: 'Remo ergómetro', equipment: 'Remo' },
  { id: 'e3', name: 'Skip A' }, { id: 'e4', name: 'Pase de pecho' },
];
const busca = (n) => FICHAS.find((e) => e.name.toLowerCase() === String(n).toLowerCase()) ?? null;

const gym = () => [
  { name: 'Sentadilla', sets: '3', reps: '5', intensity: '80 kg', descanso: '2 min', descansoSet: '3 min', carga: true },
  { name: 'Remo con barra', sets: '3', reps: '8', intensity: '60 kg', descanso: '90 seg', descansoSet: '2 min', carga: true },
  { name: 'Plancha', sets: '2', reps: '45 seg', descanso: '1 min' },
];

/** Las piezas de la lista de una disciplina, cada una con lo mínimo que la hace real. */
function piezas(id) {
  const cat = catalogoDe(id);
  return piezasDe(id).map((p) => {
    const molde = cat.opciones.find((o) => o.id === p.id).crea();
    const intentos = [
      { pieza: p.id, cuanto: '1 km', intensidad: 'zona 3' }, { pieza: p.id, cuanto: '10 min', intensidad: 'zona 2' }, { pieza: p.id, cuanto: '200 m' }, { pieza: p.id, cuanto: '2 min' },
      { pieza: p.id, sprints: [{ cuanto: '100 m', veces: 3, descanso: '1 min' }] }, { pieza: p.id, sprints: [{ cuanto: '50 m', veces: 3, descanso: '30 seg' }] },
      { pieza: p.id, sets: [{ veces: '2', ejercicios: [{ nombre: 'Skip A', cuanto: '20 m' }] }] }, { pieza: p.id, limite: '90 seg' }, { pieza: p.id },
    ];
    if (molde.rol === 'int') intentos.unshift({ pieza: p.id, tramos: [{ cuanto: '400 m', intensidad: 'zona 4' }, { cuanto: '200 m', intensidad: 'zona 1' }], veces: 3 });
    return intentos.find((x) => { try { return pasosDeLaSesion({ exercises: [], ...sesionDesdePalabras({ disciplina: id, piezas: [x] }, { busca }).dia }).pasos.some((q) => q.tipo !== 'descanso'); } catch { return false; } });
  }).filter(Boolean);
}

/** `[{ nombre, dia }]`: una sesión de cada disciplina, y una de cada formato de Set. */
export function diasDeTodo() {
  const salida = [];
  DISCIPLINAS.forEach((d) => {
    const base = { day: 'Lun', name: `Sesión de ${d.nombre}`, disciplina: d.id };
    // Toda disciplina puede llevar ejercicios con series.
    salida.push({ nombre: `${d.nombre} · ejercicios`, dia: { ...base, exercises: gym() } });
    if (catalogoDe(d.id)) salida.push({ nombre: `${d.nombre} · lista`, dia: { ...base, exercises: [], ...sesionDesdePalabras({ disciplina: d.id, piezas: piezas(d.id) }, { busca }).dia } });
    // Los Sets de Híbrido y los drills de Deporte: en la disciplina que los acepte.
    const prueba = (nombre, palabras) => {
      let dia; try { dia = { ...base, exercises: [], ...sesionDesdePalabras({ disciplina: d.id, ...palabras }, { busca }).dia }; } catch { return; }
      if (pasosDeLaSesion(dia).pasos.length) salida.push({ nombre: `${d.nombre} · ${nombre}`, dia });
    };
    if (d.editor === 'cadena') FORMATOS_DE_HIBRIDO.forEach(([fmt, nombre]) => prueba(nombre, { sets: [{ formato: fmt, ejercicios: [{ nombre: 'Sentadilla', cuanto: '10 reps', peso: '60 kg' }, { nombre: 'Remo ergómetro', cuanto: '500 m', intensidad: 'zona 3' }] }] }));
    if (d.editor === 'deporte') prueba('drills', { deporte: [{ nombre: 'Pase de pecho', veces: 3, distancia: '10 m', descanso: '1 min' }] });
    if (d.id === 'clase') salida.push({ nombre: `${d.nombre} · video`, dia: { ...base, exercises: [], clase: { url: 'https://videos.traininglabapp.com/media/clase.mp4', duracion: 1800 } } });
  });
  IDS_DE_FORMATOS.forEach((id) => {
    const f = formatoNuevo(id);
    const exercises = ponFormato([{ name: 'Sentadilla', reps: '10', grupo: 'A' }, { name: 'Remo ergómetro', reps: '500 m', grupo: 'A' }].map((e) => ({ ...e, sets: '3' })), f);
    salida.push({ nombre: `Formato ${nombreDeFormato(f)}`, dia: { day: 'Lun', name: `Set ${nombreDeFormato(f)}`, disciplina: 'libre', exercises } });
  });
  return salida;
}

/** El resultado que anota el reloj de un Set: sus tramos, a qué hora corrió cada uno y qué era. */
function resultadoDe(paso, ahora) {
  const n = Math.max(1, paso.ejercicios?.length ?? 1);
  const plan = expande(paso.formato, n).slice(0, 12);
  let t = ahora;
  const tramos = []; const ventanas = []; const lapsos = [];
  plan.forEach((x, i) => {
    const s = (x.seg ?? 60) + 1 + i;
    tramos.push(s); ventanas.push([t, t + s * 1000]); t += s * 1000 + 1500;
    lapsos.push({ tipo: x.tipo, plan: x.seg, etiqueta: x.etiqueta || (x.ejercicio === null ? 'Trabajo' : `Ejercicio ${x.ejercicio + 1}`), texto: x.tipo === 'descanso' ? 'suave' : '400 m', vuelta: x.vuelta, ...(x.ejercicio !== null ? { ejercicio: x.ejercicio } : null) });
  });
  return { fin: t, r: limpiaResultado({ anota: paso.formato.anota === 'nada' ? 'cumplido' : paso.formato.anota, valor: 7, extra: 3, seg: Math.round((t - ahora) / 1000), tramos, ventanas, lapsos, de: 10, en: new Date(t).toISOString(), ...(paso.formato.id === 'portiempo' ? { rondasSeg: [91, 95], rondasDe: 3, rondasHechas: 2, meta: 1200, pasoMeta: false } : null) }) };
}

/**
 * Lo que queda guardado al hacer `dia` desde `inicio` (ms): `{ registro, fin }`. Salta un paso (`salta`: qué paso de trabajo, contando desde 0; `null` = ninguno) y
 * con `hasta` se queda a medias (cuántos pasos de trabajo hace).
 */
export function hazEntreno(dia, inicio, { salta = 1, hasta = Infinity, kilos = (k) => 60 + k * 2.5, segPorPaso = 41 } = {}) {
  const plan = pasosDeLaSesion(dia);
  let entreno = iniciaEntreno(undefined, inicio, plan);
  const exercises = {}; const formatos = {};
  let ahora = inicio + 20000;
  let trabajo = 0;
  for (const p of plan.pasos) {
    if (trabajo >= hasta) break;
    if (p.tipo === 'descanso') { ahora += ((p.seg ?? 60) + 6) * 1000; entreno = marcaListo(plan, entreno, ahora, null, p.clave); continue; }
    const k = trabajo; trabajo += 1;
    if (k === salta && plan.total > 2) { ahora += 5000; entreno = saltaPaso(plan, entreno, ahora, p.clave); continue; }
    if (p.tipo === 'reloj') {
      const { fin, r } = resultadoDe(p, ahora);
      formatos[p.clave.slice(2)] = r; ahora = fin + 1000;
      entreno = marcaListo(plan, entreno, ahora, null, p.clave);
      continue;
    }
    const serie = /^(\d+)\.(\d+)\.\d+$/.exec(p.clave);
    if (k === 0) entreno = empiezaPaso(plan, entreno, ahora, p.clave);
    ahora += (segPorPaso + k) * 1000;
    const real = k % 2 ? null : { reps: String(5 + k), kg: String(kilos(k)) };
    entreno = marcaListo(plan, entreno, ahora, real, p.clave);
    if (serie) {
      const ex = exercises[serie[1]] ?? { weight: '', repsHechas: '', vueltas: {} };
      const v = { weight: String(kilos(k)), repsHechas: String(5 + k) };
      exercises[serie[1]] = { ...ex, ...v, vueltas: { ...ex.vueltas, [Number(serie[2]) - 1]: v } };
    }
  }
  let registro = { exercises, formatos, entreno };
  if (hasta === Infinity) registro = terminaSesion(registro, ahora + 30000);
  return { registro, fin: ahora + 30000 };
}
