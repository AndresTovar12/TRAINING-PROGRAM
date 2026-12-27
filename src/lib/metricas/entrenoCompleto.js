/* EL ENTRENO COMPLETO (27 dic 2026): UNA sola función que recibe todo lo guardado de una sesión (su registro, su día del plan y su actividad de reloj o GPS) y lo
   devuelve con nombres claros. La usan la app (las cifras de la tarjeta: `cifrasDelEntreno`) y el conector de IA (todo: `entrenoCompleto`).

   LA REGLA (CLAUDE.md): «Todo dato nuevo de un entreno sale también por el conector». Por eso aquí nada se escoge a mano por disciplina ni por formato:
     · cada nivel de lo guardado tiene su lista de campos conocidos (CAMPOS, abajo). Los que no son del entreno (llaves, versiones) van en NO_SALE, con su porqué.
     · un campo que no está en ninguna de las dos SALE SOLO en «otros_datos», con el nombre con que se guardó. Nunca se esconde;
     · lo que no se sabe no se pone (o se dice que no se sabe): nunca se inventa.
   `scripts/prueba-conector-entreno-completo.mjs` lo cuida: cambia cada dato guardado, en todas las disciplinas y formatos, y exige que la respuesta cambie.

   Todo es puro: no importa nada de la app (ni `@/`). Los pesos llegan en KILOS y salen en la unidad de la persona. Las horas son las del entreno (`desfase_min`) o, en
   una sesión sin reloj, las de `desfaseMin` (por omisión, las de este aparato). */
import { desdeKilos, etiquetaUnidad } from '../unidades.js';
import { textoDeHecho } from '../medidas.js';
import { textoDeResultado, ANOTA } from '../formatos.js';
import { pasosDeLaSesion, vistaDelEntreno } from '../entreno.js';
import { textoDeLoPlaneado } from '../entrenoDatos.js';
import { ejerciciosDeLaSesion } from '../paginaDelEntreno.js';
import { DEPORTES, nombreDelDeporte } from './deportes.js';
import { ZONAS, rangosDeZonas, zonaDe } from './calculos.js';
import { distanciaTexto, duracionTexto, fechaLarga, horaTexto, relojTexto, ritmoTexto, velocidadTexto } from './formato.js';
import { TEXTO_DE_FUENTE, duracionDelTramoS, filasPorSerie, tramoDeLaSesion } from './porSerie.js';

/* ------------------------------------------------------------------ */
/* Qué se guarda en cada nivel                                         */
/* ------------------------------------------------------------------ */

/** Los campos conocidos de cada nivel: salen con nombre propio más abajo. Uno que no esté aquí ni en `NO_SALE` sale en «otros_datos». */
export const CAMPOS = {
  registro: ['completed', 'completedAt', 'notes', 'exercises', 'entreno', 'formatos', 'ruta', 'delReloj', 'anteriores'],
  entreno: ['nombre', 'inicio', 'fin', 'hechos', 'saltados', 'extra', 'empezados', 'pausas', 'enPausaDesde', 'msEnPausa', 'cerradaSola'],
  marca: ['t', 'n', 'p', 'reps', 'kg', 'seg', 'tecnica'],
  ejercicio: ['weight', 'repsHechas', 'unidadHecha', 'vueltas'],
  vueltaDeEjercicio: ['weight', 'repsHechas', 'unidadHecha'],
  formato: ['anota', 'valor', 'extra', 'seg', 'tramos', 'ventanas', 'lapsos', 'rondasSeg', 'rondasDe', 'rondasHechas', 'meta', 'pasoMeta', 'de', 'en'],
  lapso: ['tipo', 'plan', 'etiqueta', 'texto', 'vuelta', 'ejercicio'],
  ruta: ['lat', 'lon'],
  delReloj: ['en'],
  actividad: ['origen', 'dispositivo', 'deporte', 'deporte_original', 'titulo', 'inicio', 'fin', 'desfase_min', 'duracion_s', 'movimiento_s', 'distancia_m', 'desnivel_pos_m', 'desnivel_neg_m',
    'fc_media', 'fc_max', 'fc_min', 'kcal_activas', 'kcal_totales', 'cadencia_media', 'potencia_media', 'potencia_max', 'velocidad_max_ms', 'zonas_s', 'umbrales', 'carga', 'carga_metodo', 'vueltas', 'metricas', 'sesion'],
  metricas: ['ritmo_medio_s_km', 'velocidad_media_kmh', 'km', 'sets', 'pulso_de', 'natacion'],
  natacion: ['lugar', 'largo', 'largos'],
  umbrales: ['fc_max', 'fc_reposo', 'fc_umbral', 'metodo'],
  vuelta: ['n', 'tipo', 't0', 'dur', 'dist', 'ritmo', 'fc', 'fcmax', 'sube'],
  set: ['t0', 'dur', 'tipo', 'reps', 'kg', 'unidad'],
  series: ['t', 'fc', 'vel', 'alt', 'cad', 'pot', 'dist', 'ruta'],
  // Lo que CALCULA `filasPorSerie`: si gana un dato nuevo, sale solo en «otros_datos» de su serie o de su bloque.
  fila: ['tipo', 'nombre', 'vuelta', 'lapso', 'texto', 'durS', 'planS', 'kg', 'reps', 'unidad', 'fuente', 'valor', 'ritmoSKm', 'distM', 'fc', 'descanso', 'tecnica', 'segEscritos', 'ejercicio', 'desde', 'hasta'],
  bloque: ['nombre', 'tipo', 'filas', 'durS', 'fc', 'kcal', 'pesoMax', 'repsMax', 'tiempoMasLargoS', 'hechos', 'total', 'mejorS', 'distM', 'vueltas', 'rondas', 'tiempoFinal', 'meta', 'pasoMeta', 'resultado', 'saltado', 'numero', 'grupo'],
  resumen: ['series', 'lapsos', 'saltadas', 'descansoMedioS', 'volumenKg', 'bloques', 'bloquesHechos'],
};

/** Lo que NO sale, con su porqué. Solo va aquí lo que no dice nada del entreno, o lo que se protege. */
export const NO_SALE = {
  entreno: { v: 'versión del formato', oculto: 'si la tarjeta está escondida en la pantalla', senal: 'señal de vida del aparato', pausaT: 'para poner de acuerdo al teléfono y al reloj' },
  marca: { s: 'número interno del Set: sale como «parte_de»' },
  formato: {},
  ruta: { cardio: 'si el dibujo va en los stickers' },
  delReloj: { id: 'llave interna', hk: 'llave de Apple Salud' },
  actividad: {
    id: 'llave interna', atleta_id: 'llave interna', subido_por: 'llave interna', origen_clave: 'llave interna', formato: 'tipo de archivo', creada_en: 'cuándo se guardó, no cuándo entrenó',
  },
  metricas: { bateria_reloj: 'cuánta batería gastó el reloj', llego_del_reloj: 'por dónde llegó el dato' },
  series: { v: 'versión del formato' },
  fila: { clave: 'llave interna', orden: 'solo ordena', bloque: 'llave interna', s: 'número interno del Set', nombreBloque: 'es el nombre del bloque' },
  bloque: { clave: 'llave interna', s: 'número interno del Set', porTiempo: 'cómo se titula la columna' },
};

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const finito = (x) => typeof x === 'number' && Number.isFinite(x);
const vacio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (esObjeto(v) && !Object.keys(v).length);
const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
/** Un objeto sin sus campos vacíos: lo que no se sabe no se pone. */
export const sinVacios = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => !vacio(v)));

// Lo que nunca sale, aunque un día alguien lo guarde dentro de un entreno: llaves, contraseñas, correos y pagos.
const CAMPO_PRIVADO = /(pass|contras|clave|token|secret|llave|correo|e_?mail|telefono|tarjeta|pago|stripe|precio|uuid|^id$|_id$)/i;
const VALOR_PRIVADO = /[^\s@]+@[^\s@]+\.[a-z]{2,}|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-|\b(eyJ|sk_|sb_|ghp_)[\w-]{8,}/i;
const TOPE_DE_LISTA = 60;

/** Un dato desconocido, tal como se guardó pero sin nada privado y con un largo razonable. */
export function paraLeer(v, hondo = 0) {
  if (typeof v === 'string') return VALOR_PRIVADO.test(v) ? undefined : v.slice(0, 500);
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (hondo > 6) return undefined;
  if (Array.isArray(v)) {
    const lista = v.slice(0, TOPE_DE_LISTA).map((x) => paraLeer(x, hondo + 1)).filter((x) => x !== undefined);
    return v.length > TOPE_DE_LISTA ? { cuantos: v.length, primeros: lista } : lista;
  }
  if (!esObjeto(v)) return undefined;
  return sinVacios(Object.fromEntries(Object.entries(v).filter(([k]) => !CAMPO_PRIVADO.test(k)).map(([k, x]) => [k, paraLeer(x, hondo + 1)])));
}

/** Los campos de `objeto` que nadie conoce en ese nivel, listos para «otros_datos» (`undefined` si no hay). */
export function otrosDe(nivel, objeto, prefijo = '') {
  if (!esObjeto(objeto)) return undefined;
  const conocidos = new Set([...(CAMPOS[nivel] ?? []), ...Object.keys(NO_SALE[nivel] ?? {})]);
  const otros = {};
  Object.entries(objeto).forEach(([k, v]) => {
    if (conocidos.has(k) || CAMPO_PRIVADO.test(k)) return;
    const x = paraLeer(v);
    if (!vacio(x)) otros[`${prefijo}${k}`] = x;
  });
  return Object.keys(otros).length ? otros : undefined;
}

/* ------------------------------------------------------------------ */
/* Las cifras de arriba                                                */
/* ------------------------------------------------------------------ */

/**
 * Las cifras de la tarjeta de un entreno, en su orden: `[{ id, valor, unidad?, etiqueta }]`. La app les pone su ícono (`useDetalleDeEntreno`); el conector las dice igual.
 * `fila`: la actividad (o la sesión vestida de actividad, `comoEntreno`). `porSerie`: lo de `filasPorSerie`, o `null`. `soloApp`: no hubo reloj.
 */
export function cifrasDelEntreno({ fila, porSerie = null, unidadPeso = 'kg', soloApp = false }) {
  const conRitmo = DEPORTES[fila.deporte]?.ritmo;
  const fcMax = fila.umbrales?.fc_max ?? null;
  const ritmoMedio = fila.metricas?.ritmo_medio_s_km ?? (fila.distancia_m >= 100 && fila.movimiento_s ? Math.round((fila.movimiento_s / fila.distancia_m) * 1000) : null);
  const kmh = fila.distancia_m >= 100 && (fila.movimiento_s ?? fila.duracion_s) ? (fila.distancia_m / (fila.movimiento_s ?? fila.duracion_s)) * 3.6 : null;
  const kcal = fila.kcal_activas ?? fila.kcal_totales;
  const zonaMedia = fila.fc_media && fcMax ? zonaDe(fila.fc_media, fcMax) : null;
  const distancia = distanciaTexto(fila.distancia_m).split(' ');
  return [
    { id: 'tiempo', valor: duracionTexto(fila.duracion_s), etiqueta: fila.movimiento_s && fila.duracion_s - fila.movimiento_s > 60 ? `tiempo (${duracionTexto(fila.movimiento_s)} en movimiento)` : 'tiempo' },
    // Del entreno guiado: lo levantado (solo aquí, no por ejercicio) y cuántas piezas del plan hizo.
    porSerie?.resumen.volumenKg > 0 && { id: 'levantados', valor: Math.round(desdeKilos(porSerie.resumen.volumenKg, unidadPeso)).toLocaleString('en-US'), unidad: etiquetaUnidad(unidadPeso), etiqueta: 'levantados' },
    fila.distancia_m >= 100 && { id: 'distancia', valor: distancia[0], unidad: distancia[1], etiqueta: 'distancia' },
    conRitmo && ritmoMedio && { id: 'ritmo_medio', valor: ritmoTexto(ritmoMedio), unidad: '/km', etiqueta: 'ritmo medio' },
    !conRitmo && kmh && { id: 'velocidad_media', valor: (Math.round(kmh * 10) / 10).toFixed(1), unidad: 'km/h', etiqueta: 'velocidad media' },
    fila.fc_media > 0 && { id: 'pulso_medio', valor: fila.fc_media, unidad: 'lpm', etiqueta: zonaMedia ? `pulso medio · Z${zonaMedia}` : 'pulso medio' },
    fila.fc_max > 0 && { id: 'pulso_maximo', valor: fila.fc_max, unidad: 'lpm', etiqueta: 'pulso máximo' },
    soloApp && { id: 'sin_reloj', valor: '—', etiqueta: 'sin reloj' },
    kcal > 0 && { id: 'calorias', valor: Math.round(kcal), unidad: 'kcal', etiqueta: fila.kcal_activas ? 'calorías activas' : 'calorías' },
    porSerie?.resumen.bloques > 0 && { id: 'bloques_hechos', valor: `${porSerie.resumen.bloquesHechos} de ${porSerie.resumen.bloques}`, etiqueta: porSerie.resumen.bloques === 1 ? 'bloque hecho' : 'bloques hechos' },
    fila.desnivel_pos_m > 0 && { id: 'subida', valor: Math.round(fila.desnivel_pos_m), unidad: 'm', etiqueta: 'de subida' },
    fila.cadencia_media > 0 && { id: 'cadencia', valor: Math.round(fila.cadencia_media), unidad: conRitmo ? 'ppm' : 'rpm', etiqueta: 'cadencia' },
    fila.potencia_media > 0 && { id: 'potencia_media', valor: fila.potencia_media, unidad: 'W', etiqueta: 'potencia media' },
  ].filter(Boolean);
}

/** Las cifras en un objeto que se lee solo: `{ tiempo: '45 min', pulso_medio: '142 lpm (Z3)' }`. */
function cifrasEnPalabras(cifras) {
  const o = {};
  cifras.forEach((c) => {
    if (c.id === 'sin_reloj') return;
    const nota = /·\s*(Z\d)|\((.+)\)$/.exec(c.etiqueta);
    o[c.id] = `${c.valor}${c.unidad ? ` ${c.unidad}` : ''}${nota ? ` (${nota[1] ?? nota[2]})` : ''}`;
  });
  return o;
}

/* ------------------------------------------------------------------ */
/* El entreno guiado: bloques, series, intervalos y descansos          */
/* ------------------------------------------------------------------ */

const seg = (s) => (finito(s) && s >= 0 ? (s >= 60 ? relojTexto(Math.round(s)) : `${Math.round(s * 10) / 10} s`) : undefined);
const TIPO_DE_BLOQUE = { series: 'series', intervalos: 'intervalos', sprints: 'sprints', portiempo: 'por tiempo', resultado: 'set con reloj' };
const ROTULO_DE_LO_ANOTADO = Object.fromEntries(ANOTA.map((a) => [a.id ?? a.valor, a.etiqueta ?? a.label ?? a.titulo ?? a.nombre ?? a.id]));

function serieEnPalabras(f, { hora, peso, planeado, entreno, formatos, ficha }) {
  const fuente = f.fuente ? TEXTO_DE_FUENTE[f.fuente] : undefined;
  const d = f.descanso;
  // Cuándo terminó el intervalo, sin su descanso (la fila lo estira hasta el final del descanso para la gráfica).
  const [, set, tramo] = /^r\.(\d+)#(\d+)$/.exec(f.clave) ?? [];
  const acabo = set === undefined ? null : formatos?.[set]?.ventanas?.[tramo]?.[1];
  const claveDelDescanso = `d.${f.clave}`;
  const saltoElDescanso = entreno.saltados?.[claveDelDescanso];
  const descanso = sinVacios({
    hizo: finito(d?.realS) ? seg(d.realS) : undefined,
    planeado: finito(d?.planS) ? seg(d.planS) : (finito(entreno.hechos?.[claveDelDescanso]?.p) ? seg(entreno.hechos[claveDelDescanso].p) : undefined),
    pulso_bajo_lpm: d?.bajoFc,
    le_sumo: finito(entreno.extra?.[claveDelDescanso]) ? seg(entreno.extra[claveDelDescanso]) : undefined,
    en_pausa_desde: hora(entreno.pausas?.[claveDelDescanso]),
    lo_salto: saltoElDescanso ? `a las ${hora(saltoElDescanso.t)}` : undefined,
    termino: !d && entreno.hechos?.[claveDelDescanso] ? hora(entreno.hechos[claveDelDescanso].t) : undefined,
  });
  return sinVacios({
    [f.tipo === 'lapso' ? 'intervalo' : f.tipo === 'set' ? 'resultado' : 'serie']: f.tipo === 'set' ? f.valor : f.vuelta,
    tramo: finito(f.lapso) && f.lapso > 0 ? f.lapso + 1 : undefined,
    nombre: f.tipo === 'lapso' && f.nombre !== f.nombreBloque ? f.nombre : undefined,
    ejercicio_del_set: finito(f.ejercicio) ? f.ejercicio + 1 : undefined,
    estado: f.tipo === 'saltada' ? 'la saltó' : undefined,
    planeado: planeado ?? (f.tipo === 'lapso' ? f.texto : undefined),
    peso: f.kg > 0 ? peso(f.kg) : (f.kg === 0 ? peso(0) : undefined),
    hizo: f.reps ? textoDeHecho(f.reps, f.unidad) : undefined,
    distancia: f.distM ? distanciaTexto(f.distM) : undefined,
    duro: seg(f.durS),
    tiempo_escrito: seg(f.segEscritos),
    tiempo_planeado: f.tipo === 'lapso' ? seg(f.planS) : undefined,
    ritmo: f.ritmoSKm ? `${ritmoTexto(f.ritmoSKm)} /km` : undefined,
    pulso_medio: f.fc?.media,
    pulso_maximo: f.fc?.max,
    descanso,
    de_donde_sale: fuente,
    corregido_en_su_ficha: ficha,
    cronometro_desde: hora(entreno.empezados?.[f.clave]),
    a_las: hora(f.tipo === 'lapso' ? f.desde : entreno.hechos?.[f.clave]?.t ?? entreno.saltados?.[f.clave]?.t),
    hasta: f.tipo === 'lapso' ? hora(acabo) : undefined,
    con_video_de_tecnica: f.tecnica ? true : undefined,
    otros_datos: { ...otrosDe('fila', f), ...otrosDe('marca', entreno.hechos?.[f.clave] ?? entreno.saltados?.[f.clave]), ...otrosDe('marca', entreno.hechos?.[claveDelDescanso], 'descanso.') },
  });
}

/** Un Set con reloj (AMRAP, EMOM, Tabata, intervalos, por tiempo…): lo que se anotó, con las partes que no salgan ya como intervalos. `conFilas`: sus lapsos ya salen uno por uno. */
function setConReloj(f, { hora, conFilas }) {
  const lapsos = Array.isArray(f.lapsos) ? f.lapsos : [];
  const tramos = Array.isArray(f.tramos) ? f.tramos : [];
  const ventanas = Array.isArray(f.ventanas) ? f.ventanas : [];
  const cuantas = Math.max(lapsos.length, tramos.length, ventanas.length);
  // El primer descanso (antes de cualquier trabajo) no cuelga de ningún intervalo: las partes van enteras si hay algo que las filas no enseñan.
  const sueltas = !conFilas || lapsos.length < cuantas || lapsos[0]?.tipo === 'descanso';
  const partes = sueltas ? Array.from({ length: cuantas }, (_, k) => {
    const l = lapsos[k] ?? {};
    return sinVacios({
      parte: k + 1, tipo: l.tipo === 'descanso' ? 'descanso' : 'trabajo', nombre: l.etiqueta, planeado: l.texto, tiempo_planeado: seg(l.plan), duro: seg(tramos[k]), vuelta: l.vuelta,
      ejercicio_del_set: finito(l.ejercicio) ? l.ejercicio + 1 : undefined, a_las: hora(ventanas[k]?.[0]), hasta: hora(ventanas[k]?.[1]), otros_datos: otrosDe('lapso', l),
    });
  }) : lapsos.map((l) => otrosDe('lapso', l)).filter(Boolean).map((o) => ({ otros_datos: o }));
  // La hora en que terminó cada descanso de un intervalo (el intervalo ya dice la suya).
  const descansos = !sueltas ? lapsos.map((l, k) => (l?.tipo === 'descanso' ? sinVacios({ tras_el_intervalo: lapsos.slice(0, k).filter((x) => x?.tipo !== 'descanso').length, nombre: l.etiqueta, planeado: l.texto, vuelta: l.vuelta, a_las: hora(ventanas[k]?.[0]), hasta: hora(ventanas[k]?.[1]) }) : null)).filter(Boolean) : [];
  return sinVacios({
    resultado: textoDeResultado(f), se_anota: ROTULO_DE_LO_ANOTADO[f.anota] ?? f.anota, valor: finito(f.valor) ? f.valor : undefined, reps_sueltas: f.extra > 0 ? f.extra : undefined,
    duro: seg(f.seg), tramos_del_plan: f.de,
    meta: seg(f.meta), dentro_de_la_meta: typeof f.pasoMeta === 'boolean' ? (f.pasoMeta ? 'no: se pasó de la meta' : 'sí') : undefined,
    rondas_hechas: f.rondasHechas, rondas_del_plan: f.rondasDe, tiempo_de_cada_ronda: Array.isArray(f.rondasSeg) ? f.rondasSeg.map(seg) : undefined,
    anotado_a_las: typeof f.en === 'string' ? hora(Date.parse(f.en)) : undefined,
    partes, descansos_entre_intervalos: descansos,
    otros_datos: otrosDe('formato', f),
  });
}

function bloqueEnPalabras(b, ctx) {
  const { entreno, formatos, hora, peso, planeadoDe, fichaDe } = ctx;
  const reloj = /^r\.(\d+)$/.exec(b.clave);
  const f = reloj && esObjeto(formatos[reloj[1]]) ? formatos[reloj[1]] : null;
  const marca = f ? entreno.hechos?.[b.clave] : null; // cuándo se dio por hecho el Set (sus intervalos traen su propia hora)
  const filas = b.filas.filter((x) => x.tipo !== 'set' || !f);
  return sinVacios({
    n: b.numero,
    nombre: b.nombre,
    tipo: TIPO_DE_BLOQUE[b.tipo] ?? b.tipo,
    parte_de: b.grupo ? `${b.grupo.nombre} ${b.grupo.letra}: ejercicio ${b.grupo.posicion} de ${b.grupo.total}${b.grupo.vueltas ? `, ${b.grupo.vueltas} ${b.grupo.vueltas === 1 ? 'vuelta' : 'vueltas'}` : ''}` : undefined,
    estado: b.saltado ? 'lo saltó' : undefined,
    planeado: planeadoDe(b.clave),
    tiempo: seg(b.durS),
    pulso_medio: b.fc?.media,
    pulso_maximo: b.fc?.max,
    calorias_aproximadas: b.kcal,
    peso_mas_alto: b.pesoMax ? peso(b.pesoMax) : undefined,
    mas_reps: b.repsMax,
    tiempo_mas_largo: seg(b.tiempoMasLargoS),
    intervalos_hechos: b.total ? `${b.hechos} de ${b.total}` : undefined,
    mejor_tiempo: seg(b.mejorS),
    distancia: b.distM ? distanciaTexto(b.distM) : undefined,
    vueltas: b.vueltas,
    rondas: b.rondas ? `${b.rondas.hechas} de ${b.rondas.de}` : undefined,
    tiempo_final: seg(b.tiempoFinal),
    // Con lo que anotó el reloj del Set (`set_con_reloj`), la meta y el resultado ya van ahí.
    ...(f ? null : { meta: seg(b.meta), se_paso_de_la_meta: b.pasoMeta ? true : undefined, resultado: b.resultado }),
    set_con_reloj: f ? setConReloj(f, { ...ctx, conFilas: b.filas.some((x) => x.tipo === 'lapso') }) : undefined,
    listo_a_las: hora(marca?.t),
    series: filas.map((x) => serieEnPalabras(x, { ...ctx, planeado: x.tipo === 'lapso' ? undefined : planeadoDe(x.clave), ficha: fichaDe(x) })),
    otros_datos: { ...otrosDe('bloque', b), ...otrosDe('marca', marca) },
  });
}

/** Lo que el atleta escribió a mano en la pantalla del día y no viene de una serie marcada en el entreno guiado. */
function anotadoAMano(registro, dia, filas, { peso }) {
  const ejercicios = esObjeto(registro.exercises) ? registro.exercises : {};
  const conMarca = new Set(filas.filter((f) => f.tipo === 'serie' && finito(f.lapso)).map((f) => `${f.clave.split('.')[0]}.${f.vuelta}`));
  const lee = (x) => sinVacios({ peso: num(x?.weight) !== null ? peso(num(x.weight)) : undefined, hizo: vacio(x?.repsHechas) ? undefined : textoDeHecho(x.repsHechas, x.unidadHecha) });
  return Object.entries(ejercicios).filter(([, ex]) => esObjeto(ex)).map(([idx, ex]) => {
    const vueltas = esObjeto(ex.vueltas) ? Object.entries(ex.vueltas).filter(([, v]) => esObjeto(v)) : [];
    const porVuelta = vueltas.filter(([i]) => !conMarca.has(`${idx}.${Number(i) + 1}`)).map(([i, v]) => ({ serie: Number(i) + 1, ...lee(v), ...sinVacios({ otros_datos: otrosDe('vueltaDeEjercicio', v) }) })).filter((v) => Object.keys(v).length > 1);
    const otrosDeVueltas = vueltas.filter(([i]) => conMarca.has(`${idx}.${Number(i) + 1}`)).map(([i, v]) => [i, otrosDe('vueltaDeEjercicio', v)]).filter(([, o]) => o);
    // Con vueltas, lo de arriba es su resumen (la más pesada): solo se dice si no es ninguna de ellas.
    const suelto = !filas.some((f) => f.tipo === 'serie' && finito(f.lapso) && f.clave.startsWith(`${idx}.`));
    const esDeUnaVuelta = (campo) => vacio(ex[campo]) || vueltas.some(([, v]) => String(v[campo] ?? '') === String(ex[campo]));
    const arriba = vueltas.length ? (esDeUnaVuelta('weight') && esDeUnaVuelta('repsHechas') && esDeUnaVuelta('unidadHecha') ? {} : { resumen_del_ejercicio: lee(ex) }) : (suelto ? lee(ex) : {});
    return sinVacios({
      ejercicio: dia?.exercises?.[idx]?.name || dia?.exercises?.[idx]?.nombre || `Ejercicio ${Number(idx) + 1}`, ...arriba, por_serie: porVuelta,
      otros_datos: { ...otrosDe('ejercicio', ex), ...Object.fromEntries(otrosDeVueltas.map(([i, o]) => [`serie_${Number(i) + 1}`, o])) },
    });
  }).filter((x) => Object.keys(x).length > 1);
}

/* ------------------------------------------------------------------ */
/* Lo del reloj o el GPS                                               */
/* ------------------------------------------------------------------ */

const METODOS = { escrito: 'escrito a mano', visto: 'el más alto que se le ha visto', edad: 'estimado por su edad', medido: 'medido en reposo', estimado: 'estimado', 'por defecto': 'valor por defecto' };
const PULSO_DE = { apple_watch: 'Apple Watch' };

function vueltaEnPalabras(v, i, deporte, hora) {
  const conRitmo = DEPORTES[deporte]?.ritmo;
  return sinVacios({
    n: v.n ?? i + 1, tipo: v.tipo === 'km' ? 'kilómetro' : v.tipo, tiempo: v.dur > 0 ? relojTexto(v.dur) : undefined, distancia: v.dist > 0 ? distanciaTexto(v.dist) : undefined,
    ritmo: conRitmo && v.ritmo > 0 ? `${ritmoTexto(v.ritmo)} /km` : undefined, velocidad: !conRitmo && v.dist > 0 && v.dur > 0 ? `${velocidadTexto(v.dist / v.dur)} km/h` : undefined,
    pulso_medio: v.fc > 0 ? Math.round(v.fc) : undefined, pulso_maximo: v.fcmax > 0 ? Math.round(v.fcmax) : undefined, subida_m: finito(v.sube) && v.sube !== 0 ? Math.round(v.sube) : undefined,
    empezo: finito(v.t0) && v.t0 > 0 ? hora(v.t0) : undefined, otros_datos: otrosDe('vuelta', v),
  });
}

const PUNTOS_DE_GRAFICA = 24;
/** Las gráficas del entreno en pocos puntos (promedios de tramos iguales): para ver cómo subió y bajó, no segundo por segundo. */
function graficasEnPalabras(series, deporte) {
  const t = Array.isArray(series?.t) ? series.t : null;
  if (!t || t.length < 2) return undefined;
  const total = t[t.length - 1];
  const paso = Math.max(1, total / PUNTOS_DE_GRAFICA);
  const enTramos = (lista, dec = 0) => {
    if (!Array.isArray(lista) || !lista.some((x) => finito(x))) return undefined;
    const cubos = Array.from({ length: PUNTOS_DE_GRAFICA }, () => []);
    lista.forEach((x, i) => { if (finito(x) && finito(t[i])) cubos[Math.min(PUNTOS_DE_GRAFICA - 1, Math.floor(t[i] / paso))].push(x); });
    return cubos.map((c) => (c.length ? Math.round((c.reduce((s, x) => s + x, 0) / c.length) * 10 ** dec) / 10 ** dec : null));
  };
  const vel = enTramos(series.vel, 2);
  const conRitmo = DEPORTES[deporte]?.ritmo;
  const conocidas = sinVacios({
    pulso: enTramos(series.fc),
    ritmo_por_km: conRitmo && vel ? vel.map((v) => (v > 0.5 ? ritmoTexto(1000 / v) : null)) : undefined,
    velocidad_kmh: !conRitmo && vel ? vel.map((v) => (v === null ? null : Math.round(v * 36) / 10)) : undefined,
    altura_m: enTramos(series.alt), cadencia: enTramos(series.cad), potencia_w: enTramos(series.pot), distancia_acumulada_m: enTramos(series.dist),
  });
  const otras = {};
  Object.entries(otrosDe('series', series) ?? {}).forEach(([k]) => { otras[k] = enTramos(series[k], 2) ?? paraLeer(series[k]); });
  if (!Object.keys(conocidas).length && !Object.keys(otras).length) return undefined;
  return sinVacios({ cada_punto_es: duracionTexto(paso), ...conocidas, otros_datos: otras });
}

function relojEnPalabras(a, series, { hora, peso }) {
  const m = esObjeto(a.metricas) ? a.metricas : {};
  const u = esObjeto(a.umbrales) ? a.umbrales : null;
  const zonas = Array.isArray(a.zonas_s) ? a.zonas_s.map((z) => num(z) ?? 0) : [];
  const totalZ = zonas.reduce((s, v) => s + v, 0);
  const inicio = Date.parse(a.inicio);
  const desde = (s) => hora(inicio + s * 1000);
  const n = esObjeto(m.natacion) ? m.natacion : null;
  const puntos = Array.isArray(series?.ruta?.lat) ? series.ruta.lat.length : 0;
  return sinVacios({
    deporte: nombreDelDeporte(a.deporte),
    deporte_segun_el_aparato: a.deporte_original,
    titulo: a.titulo,
    medido_con: a.dispositivo || a.origen,
    llego_de: a.origen,
    empezo: hora(inicio), termino: a.fin ? hora(Date.parse(a.fin)) : undefined,
    tiempo: finito(a.duracion_s) ? duracionTexto(a.duracion_s) : undefined,
    en_movimiento: a.movimiento_s > 0 ? duracionTexto(a.movimiento_s) : undefined,
    distancia: a.distancia_m > 0 ? distanciaTexto(a.distancia_m) : undefined, metros: a.distancia_m > 0 ? Math.round(a.distancia_m) : undefined,
    ritmo_medio: m.ritmo_medio_s_km ? `${ritmoTexto(m.ritmo_medio_s_km)} /km` : undefined,
    velocidad_media: m.velocidad_media_kmh ? `${m.velocidad_media_kmh} km/h` : undefined,
    velocidad_maxima: a.velocidad_max_ms > 0 ? `${velocidadTexto(a.velocidad_max_ms)} km/h` : undefined,
    subida_m: a.desnivel_pos_m > 0 ? Math.round(a.desnivel_pos_m) : undefined, bajada_m: a.desnivel_neg_m > 0 ? Math.round(a.desnivel_neg_m) : undefined,
    pulso_medio: a.fc_media, pulso_maximo: a.fc_max, pulso_minimo: a.fc_min, pulso_medido_con: PULSO_DE[m.pulso_de] ?? m.pulso_de,
    calorias_activas: a.kcal_activas > 0 ? Math.round(a.kcal_activas) : undefined, calorias_totales: a.kcal_totales > 0 ? Math.round(a.kcal_totales) : undefined,
    cadencia_media: a.cadencia_media > 0 ? Math.round(a.cadencia_media) : undefined,
    potencia_media_w: a.potencia_media > 0 ? Math.round(a.potencia_media) : undefined, potencia_maxima_w: a.potencia_max > 0 ? Math.round(a.potencia_max) : undefined,
    carga: a.carga > 0 ? Math.round(a.carga) : undefined,
    carga_de: a.carga > 0 ? ({ pulso: 'calculada con su pulso', estimada: 'estimada por el deporte y el tiempo (sin pulso)' }[a.carga_metodo] ?? a.carga_metodo) : undefined,
    zonas_de_pulso: totalZ > 0 ? zonas.map((s, i) => ({ zona: `Z${i + 1}${ZONAS[i] ? ` ${ZONAS[i].nombre}` : ''}`, pulsaciones: rangosDeZonas(u?.fc_max)?.[i], tiempo: duracionTexto(s), por_ciento: Math.round((s / totalZ) * 100) })) : undefined,
    zonas_calculadas_con: u ? sinVacios({
      pulso_maximo: u.fc_max, de: METODOS[u.metodo?.fc_max] ?? u.metodo?.fc_max, pulso_en_reposo: u.fc_reposo, reposo_de: METODOS[u.metodo?.fc_reposo] ?? u.metodo?.fc_reposo, pulso_de_umbral: u.fc_umbral,
      umbral_de: METODOS[u.metodo?.fc_umbral] ?? u.metodo?.fc_umbral, otros_datos: otrosDe('umbrales', u),
    }) : undefined,
    nado: n ? sinVacios({ lugar: n.lugar, largo_de_la_alberca_m: n.largo, largos: n.largos, otros_datos: otrosDe('natacion', n) }) : undefined,
    vueltas: Array.isArray(a.vueltas) ? a.vueltas.map((v, i) => vueltaEnPalabras(v, i, a.deporte, desde)) : undefined,
    por_kilometro: Array.isArray(m.km) ? m.km.map((v, i) => vueltaEnPalabras(v, i, a.deporte, desde)) : undefined,
    series_que_conto_el_reloj: Array.isArray(m.sets) ? m.sets.map((s, i) => sinVacios({
      n: i + 1, tipo: s.tipo, hizo: s.reps ? textoDeHecho(s.reps, s.unidad) : undefined, peso: s.kg ? peso(s.kg) : undefined, duro: seg(s.dur), empezo: finito(s.t0) ? desde(s.t0) : undefined, otros_datos: otrosDe('set', s),
    })) : undefined,
    anotado_en_el_entreno: vacio(a.sesion) ? undefined : paraLeer(a.sesion),
    graficas: graficasEnPalabras(series, a.deporte),
    recorrido: puntos ? 'Con mapa: se ve en la app.' : undefined,
    otros_datos: { ...otrosDe('actividad', a), ...otrosDe('metricas', m) },
  });
}

/* ------------------------------------------------------------------ */
/* Todo junto                                                          */
/* ------------------------------------------------------------------ */

/**
 * EL ENTRENO COMPLETO, con nombres claros. Todo es opcional: sirve igual una sesión del plan sin reloj, una con reloj, o un entreno libre.
 *   registro     lo guardado de la sesión (`wr:sessions[…][id]`), o `null` si fue un entreno libre
 *   dia          el día del plan (con los ejercicios que tocaban), si se sabe: de ahí sale lo planeado y lo que quedó sin hacer
 *   actividad    la fila COMPLETA de `actividades` (reloj, archivo o GPS), o `null`
 *   series       sus series reducidas (`actividad_series.series`), o `null`
 *   unidadPeso   'kg' | 'lb'
 *   desfaseMin   minutos contra UTC de las horas de una sesión sin actividad (por omisión, los de este aparato)
 *   anteriores   'resumen' (por omisión: cuándo y sus cifras) | 'completo'
 */
export function entrenoCompleto({ registro = null, dia = null, actividad = null, series = null, unidadPeso = 'kg', desfaseMin, anteriores = 'resumen' } = {}) {
  const reg = esObjeto(registro) ? registro : {};
  const entreno = esObjeto(reg.entreno) ? reg.entreno : {};
  const formatos = esObjeto(reg.formatos) ? reg.formatos : {};
  const desfaseDe = (ms) => (finito(actividad?.desfase_min) ? actividad.desfase_min : desfaseMin ?? -new Date(ms).getTimezoneOffset());
  const hora = (ms) => {
    if (!finito(ms)) return undefined;
    const s = Math.floor((ms + desfaseDe(ms) * 60000) / 1000) % 60;
    return `${horaTexto(ms, desfaseDe(ms))}:${String(s).padStart(2, '0')}`;
  };
  const cuando = (ms) => (finito(ms) ? `${fechaLarga(ms, desfaseDe(ms))}, ${horaTexto(ms, desfaseDe(ms))}` : undefined);
  const peso = (kg) => `${desdeKilos(kg, unidadPeso)} ${etiquetaUnidad(unidadPeso)}`;

  const tramo = tramoDeLaSesion(reg);
  const guiado = registro ? filasPorSerie({ registro: reg }, { actividad, series }) : null;
  const filas = guiado?.filas ?? [];

  /* Lo planeado, por paso y por bloque, con las mismas palabras que la guía del atleta. */
  let plan;
  try { plan = dia ? pasosDeLaSesion(dia) : null; } catch { plan = null; }
  const pasos = new Map((plan?.pasos ?? []).map((p) => [p.clave, p]));
  const planeadoDe = (clave) => (pasos.has(clave) ? textoDeLoPlaneado(pasos.get(clave)) || undefined : undefined);
  const vista = plan && registro ? vistaDelEntreno(plan, entreno, entreno.fin ?? Date.now()) : null;
  const pendientes = new Map();
  (plan?.pasos ?? []).forEach((p, i) => { if (vista && p.tipo !== 'descanso' && !p.opcional && vista.estados[i] === 'pendiente') pendientes.set(p.nombre || 'Paso', (pendientes.get(p.nombre || 'Paso') ?? 0) + 1); });

  // Lo que su ficha dice hoy de una serie, si no es lo mismo que marcó en el entreno (la corrigió después).
  const fichaDe = (f) => {
    if (f.tipo !== 'serie' || !finito(f.lapso)) return undefined;
    const ex = reg.exercises?.[f.clave.split('.')[0]];
    const dato = esObjeto(ex?.vueltas) ? ex.vueltas[f.vuelta - 1] : ex;
    if (!esObjeto(dato)) return undefined;
    const otroPeso = num(dato.weight) !== null && num(dato.weight) !== f.kg ? peso(num(dato.weight)) : null;
    const otrasReps = !vacio(dato.repsHechas) && String(dato.repsHechas) !== String(f.reps ?? '') ? textoDeHecho(dato.repsHechas, dato.unidadHecha) : null;
    return [otroPeso, otrasReps].filter(Boolean).join(' × ') || undefined;
  };

  const ctx = { hora, peso, entreno, formatos, planeadoDe, fichaDe };
  const bloques = (guiado?.bloques ?? []).map((b) => bloqueEnPalabras(b, ctx));
  const conBloque = new Set((guiado?.bloques ?? []).map((b) => /^r\.(\d+)$/.exec(b.clave)?.[1]).filter(Boolean));
  const setsSueltos = Object.entries(formatos).filter(([n, f]) => esObjeto(f) && !conBloque.has(n)).map(([n, f]) => ({ set: dia?.exercises?.[n]?.name || `Set ${Number(n) + 1}`, ...setConReloj(f, { hora, conFilas: false }) }));

  /* Marcas que no son una serie ni cuelgan de una: notas del plan, descansos sueltos. Y lo que se sumó, pausó o cronometró de ellas. */
  const deFilas = new Set(filas.flatMap((f) => [f.clave.split('#')[0], `d.${f.clave.split('#')[0]}`]));
  const sueltas = [['hechos', 'hecho'], ['saltados', 'lo saltó']].flatMap(([k, estado]) => Object.entries(esObjeto(entreno[k]) ? entreno[k] : {}).filter(([clave, m]) => esObjeto(m) && !deFilas.has(clave))
    .map(([clave, m]) => sinVacios({
      paso: m.n || pasos.get(clave)?.nombre || (clave.startsWith('d.') ? 'Descanso' : clave.startsWith('n.') ? 'Nota del plan' : 'Paso'), estado, a_las: hora(m.t), planeado: seg(m.p), hizo: m.reps, peso: num(m.kg) !== null ? peso(num(m.kg)) : undefined,
      tiempo_escrito: seg(num(m.seg)), con_video_de_tecnica: m.tecnica ? true : undefined, otros_datos: otrosDe('marca', m),
    })));
  const tiemposSueltos = [['extra', 'le_sumo', seg], ['empezados', 'cronometro_desde', hora], ['pausas', 'en_pausa_desde', hora]].flatMap(([k, nombre, lee]) => Object.entries(esObjeto(entreno[k]) ? entreno[k] : {})
    .filter(([clave]) => (k === 'empezados' ? !deFilas.has(clave) || clave.startsWith('d.') || clave.startsWith('r.') : !clave.startsWith('d.') || !deFilas.has(clave)))
    .map(([clave, v]) => ({ paso: pasos.get(clave)?.nombre || (clave.startsWith('d.') ? 'Descanso' : 'Paso'), [nombre]: lee(v) })));
  const raros = {};
  ['hechos', 'saltados'].forEach((k) => Object.entries(esObjeto(entreno[k]) ? entreno[k] : {}).forEach(([clave, m]) => { if (!esObjeto(m) || !finito(m.t)) { const x = paraLeer(m); if (!vacio(x)) raros[`${k}.${clave}`] = x; } }));

  const ms = tramo?.inicio ?? (actividad ? Date.parse(actividad.inicio) : null) ?? Date.parse(reg.completedAt ?? '');
  const comoFila = actividad ?? (tramo ? { deporte: 'fuerza', duracion_s: duracionDelTramoS(tramo) } : null);
  const estado = !registro ? undefined
    : reg.completed ? (entreno.cerradaSola ? 'hecha (se cerró sola)' : tramo ? 'hecha' : 'marcada como hecha, sin registrar el entreno')
      : vista && vista.hechos + vista.saltados > 0 ? 'sin terminar' : tramo ? 'sin terminar' : 'sin empezar';
  const lista = Array.isArray(reg.anteriores) ? reg.anteriores.filter(esObjeto) : [];
  const r = guiado?.resumen;
  const lat = Array.isArray(reg.ruta?.lat) ? reg.ruta.lat.length : 0;

  return sinVacios({
    nombre: entreno.nombre || dia?.name || actividad?.titulo || undefined,
    estado,
    cuando: cuando(ms),
    empezo: hora(entreno.inicio),
    termino: tramo ? hora(tramo.fin) : undefined,
    finalizado_el: reg.completedAt ? cuando(Date.parse(reg.completedAt)) : undefined,
    en_pausa_desde: hora(entreno.enPausaDesde),
    tiempo_en_pausa: entreno.msEnPausa > 0 ? duracionTexto(entreno.msEnPausa / 1000) : undefined,
    cifras: comoFila ? cifrasEnPalabras(cifrasDelEntreno({ fila: comoFila, porSerie: guiado, unidadPeso, soloApp: !actividad })) : undefined,
    series_hechas: vista?.total ? `${vista.hechos} de ${vista.total}` : undefined,
    totales: r && (r.series || r.lapsos || r.saltadas) ? sinVacios({
      series: r.series || undefined, intervalos: r.lapsos || undefined, saltadas: r.saltadas || undefined, descanso_medio: seg(r.descansoMedioS), levantado: r.volumenKg ? `${Math.round(desdeKilos(r.volumenKg, unidadPeso)).toLocaleString('en-US')} ${etiquetaUnidad(unidadPeso)}` : undefined,
      bloques_hechos: `${r.bloquesHechos} de ${r.bloques}`, otros_datos: otrosDe('resumen', r),
    }) : undefined,
    planeado_y_hecho: dia && registro ? ejerciciosDeLaSesion(dia, reg, { kilos: peso }).map((e) => ({ ejercicio: e.nombre, planeado: e.programado, hechas: `${e.hechas} de ${e.programadas}` })) : undefined,
    quedo_sin_hacer: vista && (vista.hechos + vista.saltados > 0 || reg.completed) && tramo ? [...pendientes.entries()].map(([paso, n]) => (n > 1 ? `${paso} (${n})` : paso)) : undefined,
    bloques,
    sets_con_reloj: setsSueltos,
    otros_pasos: sueltas,
    otros_tiempos: tiemposSueltos,
    anotado_a_mano: anotadoAMano(reg, dia, filas, ctx),
    nota_del_atleta: typeof reg.notes === 'string' ? reg.notes.trim() : paraLeer(reg.notes),
    registrado_en_el_reloj: reg.delReloj?.en ? hora(typeof reg.delReloj.en === 'number' ? reg.delReloj.en : Date.parse(reg.delReloj.en)) ?? 'sí' : undefined,
    recorrido: lat ? 'Con mapa: se ve en la app.' : undefined,
    reloj_o_gps: actividad ? relojEnPalabras(actividad, series, { hora, peso }) : undefined,
    veces_anteriores: lista.map((previo) => {
      const todo = entrenoCompleto({ registro: { ...previo, completed: previo.completed ?? !!previo.completedAt }, dia, unidadPeso, desfaseMin, anteriores });
      return anteriores === 'completo' ? todo : sinVacios({ estado: todo.estado, cuando: todo.cuando, cifras: todo.cifras, series_hechas: todo.series_hechas, nota_del_atleta: todo.nota_del_atleta });
    }),
    de_donde_sale: guiado?.filas.length ? sinVacios({
      tiempos: `${TEXTO_DE_FUENTE.app} (cronómetro).`, pulso: guiado.hayPulso ? `${TEXTO_DE_FUENTE.reloj}.` : 'Sin pulso por serie: no hubo reloj a esa hora.',
      calorias_por_bloque: guiado.bloques.some((b) => b.kcal) ? 'Aproximadas: el total del reloj, repartido según el tiempo y el pulso.' : undefined,
    }) : undefined,
    otros_datos: {
      ...otrosDe('registro', reg), ...otrosDe('entreno', entreno), ...otrosDe('ruta', reg.ruta, 'ruta.'), ...otrosDe('delReloj', reg.delReloj, 'reloj.'), ...raros,
      ...Object.assign({}, ...Object.entries(formatos).filter(([, f]) => !esObjeto(f)).map(([n, f]) => { const x = paraLeer(f); return vacio(x) ? {} : { [`set_${Number(n) + 1}`]: x }; })),
    },
  });
}
