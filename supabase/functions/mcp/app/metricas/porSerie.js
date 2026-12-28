/* POR SERIE Y POR LAPSO: lo que el coach ve de cada parte de un entreno guiado.

   Andrés (10 oct 2026): «en las métricas de cada entrenamiento el coach pudiera ver, si hubo un set de lapsos, las métricas importantes de cada lapso; si hubo
   sprints de 400 m o de 13 segundos, o calorías, también; y en un set normal, igual». Esta pieza junta TRES fuentes sobre la misma línea de tiempo:

     1. el entreno guiado de la app (`sesión.entreno.hechos`): a qué hora se marcó cada serie y cada descanso, y lo que el atleta cambió de lo planeado;
     2. el resultado de cada Set con reloj (`sesión.formatos[...]`): lo que duró cada lapso y, desde el 10 oct, a qué hora corrió (`ventanas`) y qué era (`lapsos`);
     3. si hay reloj de pulsera para esa hora (una actividad de `actividades`), sus series de pulso reducidas (ver `reduceSeries`): se cortan en cada ventana.

   Y dice de DÓNDE sale cada número, con las palabras que Andrés aprobó (sin género: «a mano», no «él»):
     'app'     «Lo midió la app»      el cronómetro de la app (la duración de un lapso o de una serie)
     'reloj'   «Lo midió el reloj»    el pulso (y lo que se saca de él: lo que bajó en el descanso)
     'escrito' «Lo escribió a mano»   kilos o reps que el atleta cambió, o lo que anotó de un set (calorías de una máquina, rondas…)
     'plan'    «Dejó lo del plan»     tocó «Listo» sin cambiar nada: lo que se ve es lo que decía el plan, no algo que se haya comprobado

   Todo es puro: recibe datos ya leídos y no importa nada de la app (ni `@/`). Las horas son milisegundos (`Date.now()`), como en el avance del entreno. */
import { textoDeResultado } from '../formatos.js';

/** Una sesión guiada sin reloj, vestida como un entreno para que la lista y el detalle la traten igual: sin pulso ni gráficas. `desfaseMin`: por omisión, la hora de este aparato. */
export function comoEntreno(s, desfaseMin) {
  const inicio = new Date(s.inicio);
  return {
    id: `sesion:${s.id}`, origen: 'app', deporte: 'fuerza', titulo: s.nombre || 'Entreno guiado', dispositivo: 'App de entreno', sesionId: s.id,
    inicio: inicio.toISOString(), desfase_min: desfaseMin ?? -inicio.getTimezoneOffset(), duracion_s: duracionDelTramoS(s),
  };
}

export const TEXTO_DE_FUENTE = {
  app: 'Lo midió la app',
  reloj: 'Lo midió el reloj',
  escrito: 'Lo escribió a mano',
  plan: 'Dejó lo del plan',
};

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const finito = (x) => typeof x === 'number' && Number.isFinite(x);
const numero = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const hay = (v) => v !== undefined && v !== null && String(v).trim() !== '';

/* ------------------------------------------------------------------ */
/* Qué sesiones tienen un entreno guiado, y cuándo fue                 */
/* ------------------------------------------------------------------ */

/**
 * Cuándo empezó y terminó lo hecho en una sesión (`{ inicio, fin, pausa }` en milisegundos; `pausa`: lo que estuvo en pausa), o `null` si no hay nada hecho: un entreno que se abrió y se cerró sin
 * tocar un paso, o una sesión que solo tiene lo que el atleta escribió a mano en la pantalla de Entrenar. Cuenta lo que hizo el entreno guiado (`entreno`) y
 * lo que corrió un reloj de Set (`formatos[...].ventanas`).
 */
export function tramoDeLaSesion(registro) {
  if (!esObjeto(registro)) return null;
  const e = esObjeto(registro.entreno) ? registro.entreno : {};
  const horas = [];
  let marcas = 0;
  ['hechos', 'saltados'].forEach((k) => {
    if (!esObjeto(e[k])) return;
    Object.values(e[k]).forEach((m) => { if (esObjeto(m) && finito(m.t)) { horas.push(m.t); marcas += 1; } });
  });
  let relojes = 0;
  if (esObjeto(registro.formatos)) {
    Object.values(registro.formatos).forEach((f) => {
      if (!esObjeto(f) || !Array.isArray(f.ventanas)) return;
      f.ventanas.forEach((w) => { if (Array.isArray(w) && finito(w[0]) && finito(w[1])) { horas.push(w[0], w[1]); relojes += 1; } });
    });
  }
  if (marcas === 0 && relojes === 0) return null;
  const inicio = finito(e.inicio) ? Math.min(e.inicio, ...horas) : Math.min(...horas);
  const fin = Math.max(finito(e.fin) ? e.fin : inicio, ...horas);
  // Lo que estuvo en pausa el entreno completo (16 dic 2026, `pausaEntreno`): no cuenta en lo que duró (ver `duracionDelTramoS`).
  return { inicio, fin, pausa: finito(e.msEnPausa) && e.msEnPausa > 0 ? e.msEnPausa : 0 };
}

/** Lo que duró un tramo de sesión (`tramoDeLaSesion`), en segundos y sin sus pausas. */
export const duracionDelTramoS = (t) => Math.max(0, Math.round((t.fin - t.inicio - (finito(t.pausa) ? t.pausa : 0)) / 1000));

/**
 * Todas las sesiones con algo hecho en el entreno guiado, de la cuenta de un atleta (`user_app_state.data`): `[{ id, almacen, nombre, registro, inicio, fin }]`,
 * de la más vieja a la más nueva. Las sesiones de un programa de equipo viven en llaves aparte (`wr:sessions@<profesional>`): se leen todas.
 */
export function sesionesGuiadas(estado) {
  const salida = [];
  Object.entries(esObjeto(estado) ? estado : {}).forEach(([almacen, sesiones]) => {
    if (!/^wr:sessions(@|$)/.test(almacen) || !esObjeto(sesiones)) return;
    Object.entries(sesiones).forEach(([id, registro]) => {
      if (!esObjeto(registro)) return;
      const tramo = tramoDeLaSesion(registro);
      // Los nombres de las sesiones traen la duración estimada («Lower Strength · ~75 min»): aquí no sirve, el tiempo real está en la sesión.
      const nombre = typeof registro.entreno?.nombre === 'string' ? registro.entreno.nombre.replace(/\s*·\s*~.*$/, '').trim() : '';
      // En blanco (la va a hacer otra vez, o volvió a empezar el plan): no hay entreno de ahora, pero los de antes sí cuentan.
      if (tramo) salida.push({ id, almacen, nombre: nombre || null, registro, ...tramo });
      // Las veces ANTERIORES que se hizo esta misma sesión (el atleta la repitió: ver `archivaLoHecho`): cada una es un entreno más.
      (Array.isArray(registro.anteriores) ? registro.anteriores : []).forEach((previo, i) => {
        const t = tramoDeLaSesion(previo);
        if (!t) return;
        const n = typeof previo?.entreno?.nombre === 'string' ? previo.entreno.nombre.replace(/\s*·\s*~.*$/, '').trim() : '';
        salida.push({ id: `${id}#${i + 1}`, almacen, nombre: n || null, registro: previo, ...t });
      });
    });
  });
  return salida.sort((a, b) => a.inicio - b.inicio);
}

const tramoDeActividad = (a) => {
  const inicio = Date.parse(a.inicio);
  const fin = a.fin ? Date.parse(a.fin) : inicio + (a.duracion_s ?? 0) * 1000;
  return Number.isFinite(inicio) && Number.isFinite(fin) ? { inicio, fin: Math.max(fin, inicio) } : null;
};

/**
 * Une cada entreno del reloj con la sesión guiada que se hizo al mismo tiempo: la que más se traslape (al menos la mitad de lo más corto de los dos, y un
 * minuto). Una sesión solo une con un entreno y al revés. Devuelve `{ porActividad: Map<idDeActividad, sesión>, sueltas: [sesiones sin entreno de reloj] }`.
 */
export function uneConActividades(sesiones, actividades) {
  const candidatos = [];
  (actividades ?? []).forEach((a) => {
    const ta = tramoDeActividad(a);
    if (!ta) return;
    (sesiones ?? []).forEach((s) => {
      const traslape = Math.min(ta.fin, s.fin) - Math.max(ta.inicio, s.inicio);
      if (traslape < 60000) return;
      const corto = Math.max(60000, Math.min(ta.fin - ta.inicio, s.fin - s.inicio));
      if (traslape / corto < 0.5) return;
      // Para elegir entre varios se prefiere el que más se parece en largo y en hora (traslape sobre lo MÁS largo de los dos).
      candidatos.push({ a, s, razon: traslape / Math.max(ta.fin - ta.inicio, s.fin - s.inicio, 60000) });
    });
  });
  candidatos.sort((x, y) => y.razon - x.razon);
  const porActividad = new Map();
  const usadas = new Set();
  candidatos.forEach(({ a, s }) => {
    if (porActividad.has(a.id) || usadas.has(s)) return;
    porActividad.set(a.id, s);
    usadas.add(s);
  });
  return { porActividad, sueltas: (sesiones ?? []).filter((s) => !usadas.has(s)) };
}

/* ------------------------------------------------------------------ */
/* El pulso del reloj de pulsera, cortado por ventanas                 */
/* ------------------------------------------------------------------ */

/**
 * El pulso de las series reducidas entre dos momentos (segundos desde el inicio del entreno): `{ media, max, n }`, o `null` si ahí no hay pulso. Cada punto de
 * la serie es el promedio de unos segundos (de ~3 a ~25, según lo largo del entreno): el máximo es el de esos promedios, así que un pico de un instante sale
 * algo más bajo que el real. Con una ventana de menos de un punto se usa el punto que la toca.
 */
export function pulsoEnVentana(series, desdeS, hastaS) {
  const t = series?.t;
  const fc = series?.fc;
  if (!Array.isArray(t) || !Array.isArray(fc) || !(hastaS > desdeS)) return null;
  const ancho = t.length > 1 ? Math.max(1, t[t.length - 1] - t[t.length - 2]) : 1;
  const valores = [];
  for (let i = 0; i < t.length; i += 1) {
    const ini = t[i];
    const fin = i + 1 < t.length ? t[i + 1] : ini + ancho;
    if (ini < hastaS && fin > desdeS && typeof fc[i] === 'number' && fc[i] > 0) valores.push(fc[i]);
  }
  if (!valores.length) return null;
  return { media: Math.round(valores.reduce((s, v) => s + v, 0) / valores.length), max: Math.max(...valores), n: valores.length };
}

/* ------------------------------------------------------------------ */
/* Las filas                                                           */
/* ------------------------------------------------------------------ */

// Metros que pide un lapso («400 m», «1.5 km»); `null` si pide otra cosa (tiempo, reps, calorías).
function metrosDelTexto(texto) {
  const m = String(texto ?? '').replace(',', '.').trim().match(/^(\d+(?:\.\d+)?)\s*(km|m)\b/i);
  if (!m) return null;
  const metros = parseFloat(m[1]) * (m[2].toLowerCase() === 'km' ? 1000 : 1);
  return metros > 0 ? metros : null;
}

// De qué viene lo que anotó el atleta de un set con reloj: lo tecleado (calorías, rondas…) vs lo que ya sabía el reloj de la app.
const FUENTE_DEL_RESULTADO = { rondas: 'escrito', reps: 'escrito', km: 'escrito', m: 'escrito', cal: 'escrito', tiempo: 'app' };

const HASTA_UN_DESCANSO_LARGO_S = 15 * 60;

/**
 * Las filas de «Por serie» de una sesión guiada, en el orden en que pasaron.
 *
 *   sesion      un elemento de `sesionesGuiadas`
 *   actividad   (opcional) el entreno del reloj de pulsera que se hizo a la vez, y `series` sus series reducidas: con eso cada fila trae su pulso
 *
 * Cada fila: `{ clave, tipo: 'serie' | 'lapso' | 'set' | 'saltada', nombre, vuelta, texto, orden, durS, planS, kg, reps, fuente, valor, ritmoSKm, distM,
 * fc: { media, max } | null, descanso: { realS, planS, bajoFc } | null, tecnica }`. `durS` solo viene cuando se pudo medir limpio: una serie solo tiene
 * duración si antes hubo un descanso marcado (si no, el tiempo desde la anterior incluye todo lo que pasó en medio). `fuente` es la de los KILOS y REPS
 * (`'escrito'` o `'plan'`) en una serie, y la de lo anotado (`valor`) en un set; la duración siempre es «de la app» y el pulso «del reloj».
 *
 * `{ filas, hayPulso, resumen: { series, lapsos, saltadas, descansoMedioS } }`.
 */
export function filasPorSerie(sesion, { actividad = null, series = null } = {}) {
  const reg = sesion?.registro ?? {};
  const e = esObjeto(reg.entreno) ? reg.entreno : {};
  const ejercicios = esObjeto(reg.exercises) ? reg.exercises : {};
  const formatos = esObjeto(reg.formatos) ? reg.formatos : {};

  const inicioReloj = actividad && series ? Date.parse(actividad.inicio) : NaN;
  const conReloj = Number.isFinite(inicioReloj);
  const aS = (ms) => (ms - inicioReloj) / 1000;
  const pulso = (desde, hasta) => (conReloj && finito(desde) && finito(hasta) ? pulsoEnVentana(series, aS(desde), aS(hasta)) : null);
  // Lo que bajó el pulso en un descanso: el pico de lo que se acaba de hacer menos lo que había al terminar de descansar (los últimos 8 s).
  const bajoEnDescanso = (pico, finDelDescanso) => {
    const al = pulso(finDelDescanso - 8000, finDelDescanso);
    return pico && al && pico >= al.media ? pico - al.media : null;
  };

  // Todo lo marcado en el entreno, en el orden en que pasó.
  const marcas = [];
  [['hechos', 'hecho'], ['saltados', 'saltado']].forEach(([llave, estado]) => {
    if (!esObjeto(e[llave])) return;
    Object.entries(e[llave]).forEach(([clave, m]) => { if (esObjeto(m) && finito(m.t)) marcas.push({ ...m, clave, estado }); });
  });
  marcas.sort((a, b) => a.t - b.t);
  const marcaDe = new Map(marcas.map((m) => [m.clave, m]));

  const filas = [];
  const descansos = [];
  const sinDescansos = !marcas.some((m) => m.clave.startsWith('d.'));

  marcas.forEach((m, i) => {
    const previa = marcas[i - 1] ?? null;
    const dePrevia = (c) => previa?.clave.startsWith(c);

    // Un descanso no es fila: se cuelga de la serie que lo precede (ver abajo).
    if (m.clave.startsWith('d.') || m.clave.startsWith('n.')) return;

    // Un Set con reloj: sus filas salen de lo que anotó el reloj.
    const reloj = /^r\.(\d+)$/.exec(m.clave);
    if (reloj) {
      const deBloque = { bloque: m.clave, s: finito(m.s) ? m.s : null, nombreBloque: m.n || 'Set con reloj' };
      if (m.estado === 'saltado') { filas.push({ clave: m.clave, tipo: 'saltada', nombre: m.n || 'Set con reloj', orden: m.t, ...deBloque }); return; }
      const f = formatos[reloj[1]];
      if (!esObjeto(f)) { filas.push({ clave: m.clave, tipo: 'set', nombre: m.n || 'Set con reloj', orden: m.t, valor: null, fuente: null, ...deBloque }); return; }
      const nombreDelSet = m.n || 'Set con reloj';
      const trabajoDelSet = [];
      const lapsos = Array.isArray(f.lapsos) ? f.lapsos : [];
      const ventanas = Array.isArray(f.ventanas) ? f.ventanas : [];
      const tramos = Array.isArray(f.tramos) ? f.tramos : [];
      const ventanaDe = (k) => (Array.isArray(ventanas[k]) && finito(ventanas[k][0]) && finito(ventanas[k][1]) ? ventanas[k] : null);
      const empiezaEn = ventanaDe(0)?.[0] ?? (finito(f.seg) ? m.t - f.seg * 1000 : m.t);
      // Lo que anotó del set entero (calorías de la máquina, rondas…): una fila aparte arriba.
      if (f.anota && f.anota !== 'nada' && f.anota !== 'cumplido' && finito(f.valor)) {
        filas.push({
          clave: `${m.clave}#set`, tipo: 'set', nombre: nombreDelSet, orden: empiezaEn - 1, valor: textoDeResultado(f), durS: finito(f.seg) ? f.seg : null,
          fuente: FUENTE_DEL_RESULTADO[f.anota] ?? 'escrito', ...deBloque,
        });
      }
      lapsos.forEach((l, k) => {
        if (!esObjeto(l)) return;
        const v = ventanaDe(k);
        const durS = finito(tramos[k]) ? tramos[k] : (v ? Math.round((v[1] - v[0]) / 1000) : null);
        if (l.tipo === 'descanso') {
          const ultima = trabajoDelSet[trabajoDelSet.length - 1];
          if (!ultima) return;
          ultima.descanso = { realS: durS, planS: finito(l.plan) ? l.plan : null, bajoFc: v ? bajoEnDescanso(ultima.fc?.max ?? null, v[1]) : null };
          if (v) ultima.hasta = v[1];
          return;
        }
        const distM = metrosDelTexto(l.texto);
        const fila = {
          clave: `${m.clave}#${k}`, tipo: 'lapso', nombre: l.etiqueta || nombreDelSet, vuelta: finito(l.vuelta) ? l.vuelta : 1, texto: l.texto || '',
          orden: v ? v[0] : empiezaEn + k, durS, planS: finito(l.plan) ? l.plan : null,
          distM, ritmoSKm: distM && durS > 0 ? Math.round((durS / distM) * 1000) : null,
          fc: v ? pulso(v[0], v[1]) : null, descanso: null,
          ...(finito(l.ejercicio) ? { ejercicio: l.ejercicio } : null),
          desde: v ? v[0] : null, hasta: v ? v[1] : null, ...deBloque,
        };
        trabajoDelSet.push(fila);
        filas.push(fila);
      });
      // Un Set sin la huella de sus tramos (resultado viejo): una sola fila con lo anotado.
      if (!lapsos.length && !(f.anota && f.anota !== 'nada' && finito(f.valor))) {
        filas.push({ clave: m.clave, tipo: 'set', nombre: nombreDelSet, orden: empiezaEn, valor: textoDeResultado(f), durS: finito(f.seg) ? f.seg : null, fuente: FUENTE_DEL_RESULTADO[f.anota] ?? null, ...deBloque });
      }
      return;
    }

    // Una serie de un ejercicio: «<ejercicio>.<vuelta>.<lapso>».
    const paso = /^(\d+)\.(\d+)\.(\d+)$/.exec(m.clave);
    /* UN PASO QUE NO ES DE GYM (23 nov 2026: la lista de Running, Cycling, Swimming y Triatlón, Deporte, la clase, los calentamientos): su clave no es
       «<ejercicio>.<vuelta>.<lapso>», y antes no contaba. Por eso la página del final decía «Lo marcaste como hecho, sin el entreno guiado». Lo que hizo
       viaja en su marca (reps, kilos, segundos). */
    if (!paso) {
      // «dep.<i>.<vuelta>»: el paso i de una lista de deporte (cada uno es su bloque); los demás (la clase) son un bloque cada uno.
      const dep = /^dep\.(\d+)\.(\d+)$/.exec(m.clave);
      const deBloque = dep
        ? { bloque: `dep.${dep[1]}`, s: finito(m.s) ? m.s : Number(dep[1]) + 1 }
        : { bloque: m.clave, s: finito(m.s) ? m.s : null };
      const vueltaDep = dep ? Number(dep[2]) : null;
      if (m.estado === 'saltado') { filas.push({ clave: m.clave, tipo: 'saltada', nombre: m.n || 'Paso', vuelta: vueltaDep, orden: m.t, ...deBloque }); return; }
      const limpia = !!previa && dePrevia('d.');
      const desde = previa ? previa.t : (finito(e.inicio) ? e.inicio : m.t);
      const duro = m.t - desde;
      const durS = limpia && duro > 0 && duro / 1000 <= HASTA_UN_DESCANSO_LARGO_S ? Math.round(duro / 1000) : null;
      const fc = durS !== null ? pulso(desde, m.t) : null;
      const descanso = marcaDe.get(`d.${m.clave}`);
      const finDescanso = descanso?.estado === 'hecho' && descanso.t > m.t ? descanso.t : null;
      const fila = {
        clave: m.clave, tipo: 'serie', nombre: m.n || 'Paso', vuelta: vueltaDep, lapso: null, orden: m.t, durS,
        kg: hay(m.kg) ? numero(m.kg) : null, reps: hay(m.reps) ? String(m.reps) : null, unidad: null, fuente: hay(m.reps) || hay(m.kg) ? 'escrito' : null,
        segEscritos: hay(m.seg) ? numero(m.seg) : null, fc, descanso: null, tecnica: typeof m.tecnica === 'string' ? m.tecnica : null,
        desde, hasta: finDescanso ?? m.t, ...deBloque,
      };
      if (finDescanso !== null) {
        fila.descanso = { realS: Math.round((finDescanso - m.t) / 1000), planS: finito(descanso.p) ? descanso.p : null, bajoFc: bajoEnDescanso(fc?.max ?? null, finDescanso) };
        descansos.push(fila.descanso.realS);
      }
      filas.push(fila);
      return;
    }
    const [, idx, vuelta, lapso] = paso;
    const deBloque = { bloque: `e.${idx}`, s: finito(m.s) ? m.s : null };
    if (m.estado === 'saltado') {
      filas.push({ clave: m.clave, tipo: 'saltada', nombre: m.n || `Ejercicio ${Number(idx) + 1}`, vuelta: Number(vuelta), orden: m.t, ...deBloque });
      return;
    }
    // La ventana de la serie: del descanso anterior (o del paso anterior) a su «Listo». Solo es limpia si lo anterior fue un descanso.
    // Sin ningún descanso escrito en la sesión, las series van una tras otra: la ventana de cada una es del «Listo» anterior al suyo (si no, jamás habría pulso por serie).
    const limpia = !!previa && (dePrevia('d.') || (sinDescansos && /^\d+\.\d+\.\d+$/.test(previa.clave)));
    const desde = previa ? previa.t : (finito(e.inicio) ? e.inicio : m.t);
    const duro = m.t - desde;
    const durS = limpia && duro > 0 && duro / 1000 <= HASTA_UN_DESCANSO_LARGO_S ? Math.round(duro / 1000) : null;
    // Los kilos y reps: lo que cambió el atleta (viaja en la marca) o, si no, lo que el «Listo» dejó anotado (que es lo del plan).
    const exData = ejercicios[idx];
    const dato = esObjeto(exData?.vueltas) ? (esObjeto(exData.vueltas[Number(vuelta) - 1]) ? exData.vueltas[Number(vuelta) - 1] : null) : exData;
    const reps = hay(m.reps) ? m.reps : (hay(dato?.repsHechas) ? dato.repsHechas : null);
    const kg = hay(m.kg) ? numero(m.kg) : numero(dato?.weight);
    const cambio = hay(m.reps) || hay(m.kg);
    const descanso = marcaDe.get(`d.${m.clave}`);
    const finDescanso = descanso?.estado === 'hecho' && descanso.t > m.t ? descanso.t : null;
    const fc = durS !== null ? pulso(desde, m.t) : null;
    const fila = {
      clave: m.clave, tipo: 'serie', nombre: m.n || `Ejercicio ${Number(idx) + 1}`, vuelta: Number(vuelta), lapso: Number(lapso), orden: m.t, durS,
      kg, reps: reps === null ? null : String(reps), unidad: hay(dato?.unidadHecha) ? String(dato.unidadHecha) : null, fuente: cambio ? 'escrito' : (kg !== null || reps !== null ? 'plan' : null),
      segEscritos: hay(m.seg) ? numero(m.seg) : null,
      fc, descanso: null, tecnica: typeof m.tecnica === 'string' ? m.tecnica : null,
      desde, hasta: finDescanso ?? m.t, ...deBloque,
    };
    if (finDescanso !== null) {
      fila.descanso = { realS: Math.round((finDescanso - m.t) / 1000), planS: finito(descanso.p) ? descanso.p : null, bajoFc: bajoEnDescanso(fc?.max ?? null, finDescanso) };
    }
    filas.push(fila);
    if (fila.descanso) descansos.push(fila.descanso.realS);
  });

  // El descanso de los lapsos también cuenta para el promedio.
  filas.forEach((f) => { if (f.tipo === 'lapso' && f.descanso && finito(f.descanso.realS)) descansos.push(f.descanso.realS); });
  filas.sort((a, b) => a.orden - b.orden);

  const medio = descansos.length ? Math.round(descansos.reduce((s, x) => s + x, 0) / descansos.length) : null;
  const kcal = conReloj ? numero(actividad?.kcal_activas ?? actividad?.kcal_totales) : null;
  const { bloques, unidades, unidadesHechas } = armaBloques(filas, { formatos, pulso, kcal });
  const volumen = filas.reduce((s, f) => {
    const r = f.tipo === 'serie' && f.kg > 0 ? repsQueCuentan(f) : null;
    return r ? s + f.kg * r : s;
  }, 0);
  return {
    filas,
    bloques,
    hayPulso: filas.some((f) => f.fc),
    resumen: {
      series: filas.filter((f) => f.tipo === 'serie').length,
      lapsos: filas.filter((f) => f.tipo === 'lapso').length,
      saltadas: filas.filter((f) => f.tipo === 'saltada').length,
      descansoMedioS: medio,
      volumenKg: volumen > 0 ? Math.round(volumen) : null,
      bloques: unidades,
      bloquesHechos: unidadesHechas,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Los bloques: lo que el coach ve, una tarjeta por ejercicio o Set     */
/* ------------------------------------------------------------------ */

// Las reps de una serie si son un número de repeticiones (no segundos ni metros): para el volumen y «más reps».
function repsQueCuentan(f) {
  if (f.unidad && !/^rep/i.test(f.unidad)) return null;
  const n = /^\s*\d+(\.\d+)?\s*$/.test(String(f.reps ?? '')) ? Number(f.reps) : null;
  return n > 0 ? n : null;
}

// Los segundos de una serie «por tiempo» (una plancha: 60 seg, 1.5 min); `null` si se midió en otra cosa.
function segundosQueAguanto(f) {
  if (f.unidad !== 'seg' && f.unidad !== 'min') return null;
  const n = numero(f.reps);
  return n > 0 ? Math.round(n * (f.unidad === 'min' ? 60 : 1)) : null;
}

/**
 * Las rondas de un «Por tiempo»: `{ hechas, de, seg }`. Desde el 11 dic 2026 el resultado guarda las que pedía el plan (`rondasDe`) y las COMPLETAS
 * (`rondasHechas`): dejarlo a media ronda 2 de 3 es «1 de 3». Un resultado sin esos campos (guardado el 11 dic antes del arreglo) solo sabe lo que se
 * hizo: cuenta cada ronda con tiempo, aunque la última haya quedado a medias.
 */
function rondasDelResultado(f, rondasSeg, vueltas) {
  const de = finito(f?.rondasDe) && f.rondasDe >= 1 ? f.rondasDe : Math.max(vueltas, rondasSeg.length);
  const hechas = finito(f?.rondasHechas) ? f.rondasHechas : rondasSeg.length;
  return { hechas: Math.min(hechas, de), de, seg: rondasSeg };
}

const NOMBRE_DEL_GRUPO = (n) => (n >= 4 ? 'Circuito' : n === 3 ? 'Triserie' : 'Biserie');
// Un intervalo de esta distancia o menos es un sprint: lo que importa es su mejor tiempo.
const HASTA_UN_SPRINT_M = 150;

/**
 * Las filas juntas en BLOQUES, en el orden en que empezaron. Un bloque es lo que el coach puso como una pieza: un ejercicio de Gym (todas sus series), un
 * Set con reloj (sus intervalos o sus rondas) o un paso de una lista de deporte. Los ejercicios de un mismo Set (biserie, triserie, circuito) son bloques
 * aparte con el mismo `grupo`: así cada uno lleva su tarjeta y su tabla, y la pantalla los une con la barra A1/A2. El Set de cada marca (`s`) se guarda desde
 * el 11 dic 2026; un entreno de antes no lo trae y sus ejercicios salen sueltos (no se adivina del plan: el coach pudo cambiarlo después).
 *
 * Cada bloque: `{ clave, numero, nombre, tipo: 'series' | 'intervalos' | 'sprints' | 'portiempo' | 'resultado', filas, grupo, durS, fc, kcal, pesoMax,
 * repsMax, hechos, total, mejorS, distM, vueltas, rondas, tiempoFinal, meta, pasoMeta, resultado, saltado }`. `kcal` es un reparto (≈): el reloj solo da el
 * total del entreno, y aquí se reparte según el tiempo y el pulso de cada bloque. Sin reloj de pulsera no hay `fc` ni `kcal`.
 */
function armaBloques(filas, { formatos, pulso, kcal }) {
  const mapa = new Map();
  filas.forEach((f) => {
    const k = f.bloque ?? f.clave;
    if (!mapa.has(k)) mapa.set(k, { clave: k, s: null, filas: [] });
    const b = mapa.get(k);
    if (b.s === null && finito(f.s)) b.s = f.s;
    b.filas.push(f);
  });

  const bloques = [...mapa.values()].map((b) => {
    const reloj = /^r\.(\d+)$/.exec(b.clave);
    const f = reloj && esObjeto(formatos[reloj[1]]) ? formatos[reloj[1]] : null;
    const series = b.filas.filter((x) => x.tipo === 'serie');
    const lapsos = b.filas.filter((x) => x.tipo === 'lapso');
    const deSet = b.filas.find((x) => x.tipo === 'set');

    let tipo = 'series';
    if (reloj) {
      if (f && (finito(f.meta) || Array.isArray(f.rondasSeg))) tipo = 'portiempo';
      else if (lapsos.length) tipo = lapsos.every((x) => x.distM && x.distM <= HASTA_UN_SPRINT_M) ? 'sprints' : 'intervalos';
      else tipo = 'resultado';
    }

    // El tiempo y el pulso del bloque: lo de sus ventanas (cada serie con su descanso; en una biserie, solo lo de ESTE ejercicio).
    const ventanas = b.filas.filter((x) => finito(x.desde) && finito(x.hasta) && x.hasta > x.desde);
    let durS = ventanas.length ? Math.round(ventanas.reduce((s, x) => s + (x.hasta - x.desde), 0) / 1000) : null;
    if (!durS && f && finito(f.seg)) durS = f.seg;
    let suma = 0; let n = 0; let max = null; let peso = 0;
    ventanas.forEach((x) => {
      const p = pulso(x.desde, x.hasta);
      if (!p) return;
      suma += p.media * p.n; n += p.n; max = Math.max(max ?? 0, p.max);
      peso += ((x.hasta - x.desde) / 1000) * p.media;
    });

    const kgs = series.map((x) => x.kg).filter((k) => k > 0);
    const reps = series.map(repsQueCuentan).filter(Boolean);
    const aguanto = series.map(segundosQueAguanto).filter(Boolean);
    const hechos = lapsos.filter((x) => x.durS > 0);
    const vueltas = Math.max(0, ...b.filas.map((x) => (finito(x.vuelta) ? x.vuelta : 0)));
    const rondasSeg = f && Array.isArray(f.rondasSeg) ? f.rondasSeg : [];
    return {
      clave: b.clave,
      s: b.s,
      nombre: (reloj ? b.filas[0]?.nombreBloque : null) ?? b.filas[0]?.nombre ?? 'Ejercicio',
      tipo,
      filas: b.filas,
      durS,
      fc: n ? { media: Math.round(suma / n), max } : null,
      peso,
      kcal: null,
      pesoMax: kgs.length ? Math.max(...kgs) : null,
      repsMax: !kgs.length && reps.length ? Math.max(...reps) : null,
      tiempoMasLargoS: !kgs.length && !reps.length && aguanto.length ? Math.max(...aguanto) : null,
      porTiempo: series.length > 0 && series.every((x) => !x.reps || segundosQueAguanto(x) !== null) && aguanto.length > 0,
      hechos: hechos.length,
      total: lapsos.length,
      mejorS: hechos.length ? Math.min(...hechos.map((x) => x.durS)) : null,
      distM: hechos.reduce((s, x) => s + (x.distM ?? 0), 0) || null,
      vueltas: vueltas || null,
      rondas: tipo === 'portiempo' ? rondasDelResultado(f, rondasSeg, vueltas) : null,
      tiempoFinal: tipo === 'portiempo' && f && finito(f.seg) ? f.seg : null,
      meta: tipo === 'portiempo' && f && finito(f.meta) ? f.meta : null,
      pasoMeta: tipo === 'portiempo' && f ? f.pasoMeta === true : false,
      resultado: deSet?.valor ?? null,
      saltado: b.filas.every((x) => x.tipo === 'saltada'),
    };
  });

  // Las calorías (≈): el total del reloj, repartido según el tiempo × el pulso de cada bloque.
  const pesoTotal = bloques.reduce((s, b) => s + b.peso, 0);
  if (kcal > 0 && pesoTotal > 0) bloques.forEach((b) => { if (b.peso > 0) b.kcal = Math.round((kcal * b.peso) / pesoTotal); });

  // Los grupos (un Set de 2 o más ejercicios) y el número de cada pieza: un grupo cuenta como UNA pieza, con su letra (A, B…) en orden.
  const porSet = new Map();
  bloques.forEach((b) => { if (b.s !== null) porSet.set(b.s, (porSet.get(b.s) ?? 0) + 1); });
  const letras = new Map();
  let numero = 0;
  const hechas = new Set();
  bloques.forEach((b) => {
    delete b.peso;
    const total = b.s !== null ? porSet.get(b.s) : 1;
    if (total > 1) {
      if (!letras.has(b.s)) { numero += 1; letras.set(b.s, { numero, letra: String.fromCharCode(65 + letras.size), posicion: 0 }); }
      const g = letras.get(b.s);
      g.posicion += 1;
      b.numero = g.numero;
      b.grupo = { s: b.s, numero: g.numero, letra: g.letra, nombre: NOMBRE_DEL_GRUPO(total), total, posicion: g.posicion };
    } else {
      numero += 1;
      b.numero = numero;
      b.grupo = null;
    }
    if (!b.saltado) hechas.add(b.numero);
  });
  // Las vueltas de un grupo: las del ejercicio que más hizo.
  bloques.forEach((b) => { if (b.grupo) b.grupo.vueltas = Math.max(...bloques.filter((x) => x.grupo?.s === b.s).map((x) => x.vueltas ?? 0)) || null; });
  return { bloques, unidades: numero, unidadesHechas: hechas.size };
}
