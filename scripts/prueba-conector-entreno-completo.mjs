/**
 * EL SEGURO (27 dic 2026): «Todo dato nuevo de un entreno sale también por el conector» (CLAUDE.md). Falla si la app guarda o calcula un dato de un entreno que
 * `entrenoCompleto` no entrega. No hay que tocarla cuando nace una disciplina, un formato o un campo: recorre los catálogos de la app (`simula-entrenos.mjs`) y
 *   1. CAMBIA CADA DATO GUARDADO, uno por uno, y exige que la respuesta cambie;
 *   2. mete un dato que nadie conoce en cada nivel de lo guardado, y exige que salga con su nombre en «otros_datos»;
 *   3. hace lo mismo con cada columna del reloj o GPS (`actividades`), con las que hay en la base según las migraciones;
 *   4. exige que lo que calcula la app por serie y por bloque también salga;
 *   5. y que lo privado (llaves, correos, contraseñas) nunca salga.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { CAMPOS, NO_SALE, cifrasDelEntreno, entrenoCompleto } from '../src/lib/metricas/entrenoCompleto.js';
import { rangosDeZonas } from '../src/lib/metricas/calculos.js';
import { filasPorSerie } from '../src/lib/metricas/porSerie.js';
import { diasDeTodo, hazEntreno } from './simula-entrenos.mjs';

let fallas = 0; let bienes = 0;
const mal = (t) => { fallas += 1; if (fallas <= 60) console.log(`✗ ${t}`); };
const revisa = (ok, t) => { if (ok) bienes += 1; else mal(t); };
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const copia = (x) => structuredClone(x);
const INICIO = Date.UTC(2026, 11, 20, 15);

/* En qué nivel de lo guardado cae una ruta: para saber si ese campo está declarado en `NO_SALE`, y para meter ahí un dato nuevo. */
function nivelDe(ruta) {
  const r = ruta[0] === 'anteriores' ? ruta.slice(2) : ruta;
  if (!r.length) return 'registro';
  if (r[0] === 'entreno') return r.length === 1 ? 'entreno' : ['hechos', 'saltados'].includes(r[1]) && r.length === 3 ? 'marca' : null;
  if (r[0] === 'exercises') return r.length === 2 ? 'ejercicio' : r.length === 4 ? 'vueltaDeEjercicio' : null;
  if (r[0] === 'formatos') return r.length === 2 ? 'formato' : r[2] === 'lapsos' && r.length === 4 ? 'lapso' : null;
  if (r[0] === 'ruta') return r.length === 1 ? 'ruta' : null;
  if (r[0] === 'delReloj') return r.length === 1 ? 'delReloj' : null;
  return null;
}
/* Lo único que se dice sin sus números: los puntos del mapa (dónde vive y por dónde pasa una persona). Se dice que hay recorrido y se ve en la app. */
const SOLO_EN_LA_APP = (ruta) => ruta.includes('ruta') && (ruta.includes('lat') || ruta.includes('lon'));

function hojas(x, ruta = []) {
  if (Array.isArray(x)) return x.flatMap((v, i) => hojas(v, [...ruta, i]));
  if (esObjeto(x)) return Object.entries(x).flatMap(([k, v]) => hojas(v, [...ruta, k]));
  return [ruta];
}
function objetos(x, ruta = []) {
  if (Array.isArray(x)) return x.flatMap((v, i) => objetos(v, [...ruta, i]));
  if (esObjeto(x)) return [ruta, ...Object.entries(x).flatMap(([k, v]) => objetos(v, [...ruta, k]))];
  return [];
}
const en = (x, ruta) => ruta.reduce((o, k) => o[k], x);
function otroValor(v, ruta) {
  if (typeof v === 'boolean') return !v;
  if (typeof v === 'number') return v > 1e11 ? v + 7000 : ruta.at(-1) === 'msEnPausa' ? v * 2 : v + Math.max(7, Math.round(v * 0.3));
  if (ruta.at(-1) === 'tipo' && ruta.includes('lapsos')) return v === 'descanso' ? 'trabajo' : 'descanso';
  if (typeof v === 'string') { const f = Date.parse(v); return /^\d{4}-\d\d-\d\dT/.test(v) && Number.isFinite(f) ? new Date(f + 3 * 3600 * 1000).toISOString() : ruta.at(-1) === 'unidadHecha' ? 'min' : /^\d+(\.\d+)?$/.test(v) ? String(Number(v) + 7) : `${v} zz`; }
  return 7;
}

/** Cambia cada dato de `dato` y exige que `lee(dato)` cambie. `libre(ruta)`: los que se permite que no. */
function cadaDatoSeNota(nombre, dato, lee, libre) {
  const antes = JSON.stringify(lee(dato));
  hojas(dato).forEach((ruta) => {
    if (libre(ruta)) return;
    const otro = copia(dato);
    en(otro, ruta.slice(0, -1))[ruta.at(-1)] = otroValor(en(dato, ruta), ruta);
    revisa(JSON.stringify(lee(otro)) !== antes, `${nombre}: el conector no entrega «${ruta.join(' › ')}» (${JSON.stringify(en(dato, ruta))})`);
  });
}

const lee = (dia, extra = {}) => (registro) => entrenoCompleto({ registro, dia, desfaseMin: -360, anteriores: 'completo', ...extra });
const declarado = (ruta) => { const n = nivelDe(ruta.slice(0, -1)); return !!n && !!NO_SALE[n]?.[ruta.at(-1)]; };

const dias = diasDeTodo();
revisa(dias.length >= 20, 'se simularon muy pocas sesiones: ¿cambiaron los catálogos?');
dias.forEach(({ nombre, dia }) => {
  const { registro } = hazEntreno(dia, INICIO);
  registro.notes = 'Me sentí bien';
  registro.ruta = { lat: [19.1, 19.2], lon: [-99.1, -99.2] };
  registro.delReloj = { id: 'abc', en: INICIO + 5000 };
  // Lo que solo pasa a veces: más descanso, un descanso en pausa, el entreno en pausa, y lo que solo se escribe a mano.
  const descanso = Object.keys(registro.entreno.hechos).find((k) => k.startsWith('d.'));
  if (descanso) { registro.entreno.extra = { [descanso]: 30 }; registro.entreno.pausas = { [descanso]: INICIO + 90000 }; }
  registro.entreno.msEnPausa = 120000; registro.entreno.enPausaDesde = INICIO + 400000;
  registro.exercises = { ...registro.exercises, 9: { weight: '40', repsHechas: '12', unidadHecha: 'reps' } };
  registro.anteriores = [{ ...copia(hazEntreno(dia, INICIO - 7 * 86400000, { salta: 0 }).registro), notes: 'La vez pasada' }];

  const e = lee(dia)(registro);
  revisa((e.bloques?.length ?? 0) > 0, `${nombre}: no salió ningún bloque`);
  revisa(!JSON.stringify(e).includes('"otros_datos"'), `${nombre}: hay datos de hoy sin nombre propio: ${JSON.stringify(e).match(/"otros_datos":\{[^}]*\}/g)?.slice(0, 3)}`);
  cadaDatoSeNota(nombre, registro, lee(dia), (r) => SOLO_EN_LA_APP(r) || declarado(r));
  objetos(registro).forEach((ruta) => {
    const nivel = nivelDe(ruta);
    if (!nivel) return;
    const otro = copia(registro);
    en(otro, ruta).dato_del_futuro = 'valor-del-futuro-77';
    revisa(/dato_del_futuro[^}]*valor-del-futuro-77/.test(JSON.stringify(lee(dia)(otro))), `${nombre}: un dato nuevo en «${ruta.join(' › ') || 'la sesión'}» no sale en otros_datos`);
  });
  // A medias: se dice, con lo que faltó.
  if (registro.entreno.hechos && Object.keys(registro.entreno.hechos).length > 6) {
    const medias = hazEntreno(dia, INICIO, { salta: null, hasta: 3 }).registro;
    const m = lee(dia)(medias);
    revisa(m.estado === 'sin terminar' && m.quedo_sin_hacer?.length > 0, `${nombre}: a medias no dice qué faltó (${m.estado})`);
  }
});

/* ---------------- El reloj o el GPS ---------------- */
const actividad = {
  id: '3b7c1111-0000-4000-8000-000000000001', atleta_id: '3b7c1111-0000-4000-8000-000000000002', subido_por: 'x', origen: 'healthkit', origen_clave: 'k', formato: 'healthkit', dispositivo: 'Apple Watch', deporte: 'correr',
  deporte_original: 'running/trail', titulo: 'Rodaje', inicio: new Date(INICIO).toISOString(), fin: new Date(INICIO + 2400000).toISOString(), desfase_min: -360, duracion_s: 2400, movimiento_s: 2300, distancia_m: 8000,
  desnivel_pos_m: 80, desnivel_neg_m: 70, fc_media: 150, fc_max: 178, fc_min: 95, kcal_activas: 520, kcal_totales: 610, cadencia_media: 168, potencia_media: 240, potencia_max: 390, velocidad_max_ms: 5.1,
  zonas_s: [300, 600, 900, 400, 200], umbrales: { fc_max: 190, fc_reposo: 52, fc_umbral: 168, metodo: { fc_max: 'escrito', fc_reposo: 'medido' } }, carga: 62, carga_metodo: 'pulso',
  vueltas: [{ n: 1, tipo: 'km', t0: 10, dur: 290, dist: 1000, ritmo: 290, fc: 148, fcmax: 160, sube: 9 }],
  metricas: { ritmo_medio_s_km: 288, km: [{ n: 1, dur: 291, dist: 1000, ritmo: 291, fc: 149, sube: 8 }], sets: [{ t0: 20, dur: 40, tipo: 'serie', reps: 10, kg: 40 }], pulso_de: 'apple_watch', natacion: { lugar: 'alberca', largo: 25, largos: 40 }, bateria_reloj: { inicio: 90 }, llego_del_reloj: true },
  sesion: { esfuerzo: 7 }, creada_en: '2026-12-20T20:00:00Z',
};
const t = Array.from({ length: 241 }, (_, i) => i * 10);
const series = { v: 1, t, fc: t.map((x) => 120 + (x % 60)), vel: t.map(() => 3.4), alt: t.map((x) => 2200 + x / 100), cad: t.map(() => 168), pot: t.map(() => 240), dist: t.map((x) => x * 3.3), ruta: { lat: [19.1], lon: [-99.1] } };
const deReloj = (a) => entrenoCompleto({ actividad: a, series });
const libreDelReloj = (r) => {
  const [a, b] = [r[0], r.at(-1)];
  if (NO_SALE.actividad[a]) return true;
  if (a === 'metricas' && NO_SALE.metricas[r[1]]) return true;
  return b === 'origen'; // con dispositivo, la app dice el aparato; el origen sale en «llego_de»
};
cadaDatoSeNota('Reloj', actividad, deReloj, libreDelReloj);
[['actividad', []], ['metricas', ['metricas']], ['natacion', ['metricas', 'natacion']], ['umbrales', ['umbrales']], ['vuelta', ['vueltas', 0]], ['km', ['metricas', 'km', 0]], ['set', ['metricas', 'sets', 0]]].forEach(([nivel, ruta]) => {
  const otro = copia(actividad);
  en(otro, ruta).dato_del_futuro = 'valor-del-futuro-77';
  revisa(/dato_del_futuro[^}]*valor-del-futuro-77/.test(JSON.stringify(deReloj(otro))), `Reloj: un dato nuevo en «${nivel}» no sale en otros_datos`);
});
rangosDeZonas(actividad.umbrales.fc_max).forEach((r, i) => revisa(deReloj(actividad).reloj_o_gps.zonas_de_pulso[i].pulsaciones === r, `Reloj: la zona ${i + 1} no dice de qué pulso a qué pulso va`));
const graficas = deReloj(actividad).reloj_o_gps.graficas;
revisa(Object.keys(series).filter((k) => !['v', 't', 'ruta'].includes(k)).length === Object.keys(graficas).length - 1, `Reloj: falta una gráfica (${Object.keys(graficas)})`);
revisa(JSON.stringify(entrenoCompleto({ actividad, series: { ...series, temperatura: t.map(() => 31) } })).includes('"temperatura"'), 'Reloj: una gráfica nueva no sale');
// Cada columna que las migraciones le han puesto a `actividades` tiene nombre propio o su porqué (una nueva saldría en otros_datos; aquí se pide decidir cómo se llama).
const sql = readdirSync(new URL('../supabase/migrations/', import.meta.url)).map((f) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8')).join('\n');
const columnas = new Set([...sql.matchAll(/alter table (?:if exists )?(?:only )?public\.actividades\s+add column (?:if not exists )?(\w+)/gi)].map((m) => m[1]));
columnas.forEach((c) => revisa(CAMPOS.actividad.includes(c) || !!NO_SALE.actividad[c], `la columna actividades.${c} no tiene nombre en el conector`));

/* ---------------- Lo que calcula la app ---------------- */
dias.forEach(({ nombre, dia }) => {
  const { registro } = hazEntreno(dia, INICIO + 5000);
  const calc = filasPorSerie({ registro }, { actividad, series });
  const conocido = (nivel, k) => CAMPOS[nivel].includes(k) || !!NO_SALE[nivel]?.[k];
  calc.filas.forEach((f) => Object.keys(f).forEach((k) => revisa(conocido('fila', k), `${nombre}: la app calcula «${k}» por serie y no tiene nombre en el conector`)));
  calc.bloques.forEach((b) => Object.keys(b).forEach((k) => revisa(conocido('bloque', k), `${nombre}: la app calcula «${k}» por bloque y no tiene nombre en el conector`)));
  Object.keys(calc.resumen).forEach((k) => revisa(conocido('resumen', k), `${nombre}: la app calcula «${k}» del entreno y no tiene nombre en el conector`));
  // Las cifras de la tarjeta, una por una, con el mismo número.
  const e = entrenoCompleto({ registro, dia, actividad, series });
  cifrasDelEntreno({ fila: actividad, porSerie: calc }).forEach((c) => revisa(String(e.cifras?.[c.id] ?? '').startsWith(String(c.valor)), `${nombre}: la cifra «${c.etiqueta}» no sale igual`));
  // Cada serie, intervalo y descanso que enseña la app está.
  const salen = e.bloques.flatMap((b) => b.series ?? []);
  const enLaApp = calc.filas.filter((f) => f.tipo !== 'set').length;
  revisa(salen.length >= enLaApp, `${nombre}: la app enseña ${enLaApp} series y el conector ${salen.length}`);
  if (calc.hayPulso) revisa(calc.filas.filter((f) => f.fc).every((f) => JSON.stringify(e).includes(`"pulso_medio":${f.fc.media}`)), `${nombre}: falta el pulso de una serie`);
});

/* ---------------- Lo privado, nunca ---------------- */
{
  const { registro } = hazEntreno(dias[0].dia, INICIO);
  const [NO_SALE_1, NO_SALE_2] = ['inventado-1', 'inventado-2'];
  Object.assign(registro, { correo: 'a@b.com', token_x: 'abc', clave: NO_SALE_1, texto_raro: 'escríbeme a persona@correo.com', stripe_id: 'cus_1', otra: { password: NO_SALE_2, dentro: 'ok-visible' } });
  const s = JSON.stringify(entrenoCompleto({ registro, dia: dias[0].dia, actividad, series }));
  ['a@b.com', NO_SALE_1, NO_SALE_2, 'persona@correo.com', 'cus_1', actividad.id, actividad.atleta_id, '19.1'].forEach((x) => revisa(!s.includes(x), `salió algo privado: ${x}`));
  revisa(s.includes('ok-visible'), 'un dato desconocido junto a uno privado se perdió');
}
Object.entries(NO_SALE).forEach(([nivel, campos]) => Object.entries(campos).forEach(([k, porque]) => revisa(typeof porque === 'string' && porque.length > 8, `NO_SALE.${nivel}.${k} no dice por qué`)));

console.log(fallas ? `\nprueba-conector-entreno-completo: ${fallas} falla(s), ${bienes} bien` : `prueba-conector-entreno-completo: ${bienes} comprobaciones, todo bien.`);
process.exit(fallas ? 1 : 0);
