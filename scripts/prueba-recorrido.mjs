/* El GPS dentro del entreno guiado: qué paso lleva mapa, la ruta que se guarda y el avance del paso. `node scripts/prueba-recorrido.mjs`. */
import assert from 'node:assert/strict';
import { pasosDeLaSesion, sinAvance, alEntrarAlPrimerPaso, salidaDelEntreno, empiezaPaso, marcaListo } from '../src/lib/entreno.js';
import { agregaPunto } from '../src/lib/ubicacion.js';
import { esPasoConGps, metrosDelPaso, rutaParaGuardar, rutaDelEntreno, largoDeMuestras, leeTramos, agregaAlRecorrido, tramoPrincipal, segundosDeMeta, muestrasDeRuta, avanceDelPaso, sinSenal, ritmoObjetivo, estadoDeRitmo, pedidoEnUnaLinea, MAX_PUNTOS } from '../src/lib/recorrido.js';

const ex = (name, extra) => ({ name, sets: '2', set: 1, ...extra });
const pasoDe = (e) => pasosDeLaSesion({ day: 'Lun', cat: 'gym', name: 'S', exercises: [e] }).pasos.find((p) => p.tipo === 'ejercicio');

// Qué paso lleva GPS: 200 m o más; un salto de 2 m, unas reps o un tiempo, no.
assert.equal(esPasoConGps(pasoDe(ex('Sprint', { reps: '400', unidad: 'm' }))), true, '400 m sí');
assert.equal(esPasoConGps(pasoDe(ex('Correr', { reps: '1', unidad: 'km' }))), true, '1 km sí');
assert.equal(esPasoConGps(pasoDe(ex('Sprint corto', { reps: '150', unidad: 'm' }))), false, '150 m no');
assert.equal(esPasoConGps(pasoDe(ex('Broad jump', { reps: '2', unidad: 'm' }))), false, 'saltos de 2 m no');
assert.equal(esPasoConGps(pasoDe(ex('Squat', { reps: '8-10' }))), false, 'reps no');
assert.equal(esPasoConGps(pasoDe(ex('Plancha', { reps: '45', unidad: 'seg' }))), false, 'tiempo no');
assert.equal(esPasoConGps(pasoDe(ex('Tempo', { reps: '400-600', unidad: 'm' }))), true, 'un rango desde 400 sí');
assert.equal(metrosDelPaso(pasoDe(ex('Tempo', { reps: '400-600', unidad: 'm' }))), 400, 'de un rango, el menor');
assert.equal(metrosDelPaso(pasoDe(ex('Correr', { reps: '1', unidad: 'km' }))), 1000, 'km en metros');
assert.equal(esPasoConGps(null), false);

// La ruta que se guarda: la forma de la activity card, con un tope de puntos y siempre el último.
assert.equal(rutaParaGuardar([]), null);
assert.deepEqual(rutaParaGuardar([{ t: 0, lat: 19.4, lon: -99.1 }]), { lat: [19.4], lon: [-99.1] }, 'un punto se guarda: el sticker pinta el puntito');
// La línea del entreno, sin preguntar (3 dic 2026): 200 m o más siempre; menos, solo si la sesión trae cardio.
{
  const norte = (m) => ({ t: 0, lat: 19.4 + m / 111320, lon: -99.1 });
  assert.ok(Math.abs(largoDeMuestras([norte(0), norte(250)]) - 250) < 1);
  assert.ok(rutaDelEntreno([norte(0), norte(250)]), '250 m: la línea en cualquier entreno');
  assert.equal(rutaDelEntreno([norte(0), norte(40)]), null, '40 m sin cardio: nada');
  assert.ok(rutaDelEntreno([norte(0), norte(40)], { conCardio: true }), '40 m con cardio: la línea chiquita');
  assert.deepEqual(rutaDelEntreno([norte(0)], { conCardio: true }), { lat: [19.4], lon: [-99.1], cardio: true }, 'sin moverse con cardio: el puntito');
  assert.equal(rutaDelEntreno([], { conCardio: true }), null);
}
const muchas = Array.from({ length: 1001 }, (_, i) => ({ t: i * 2, lat: 19.4 + i * 1e-5, lon: -99.1 - i * 1e-5 }));
const r = rutaParaGuardar(muchas);
assert.ok(r.lat.length <= MAX_PUNTOS + 1, `con muchos puntos se adelgaza (${r.lat.length})`);
assert.equal(r.lat.at(-1), Math.round(muchas.at(-1).lat * 1e5) / 1e5, 'termina donde terminó');
assert.equal(r.lat.length, r.lon.length);
assert.equal(muestrasDeRuta(r).length, r.lat.length, 'de vuelta a muestras');
assert.deepEqual(muestrasDeRuta(null), []);

// El avance del paso
assert.deepEqual(avanceDelPaso(212, 400), { faltan: 188, parte: 0.53, llego: false });
assert.deepEqual(avanceDelPaso(405, 400), { faltan: 0, parte: 1, llego: true });
assert.deepEqual(avanceDelPaso(0, 400), { faltan: 400, parte: 0, llego: false });

// La señal perdida: más de 5 s sin un punto bueno
assert.equal(sinSenal(1000, 5500), false);
assert.equal(sinSenal(1000, 6100), true);
assert.equal(sinSenal(NaN, 9e9), false, 'sin ningún punto todavía no es «se perdió»');

// El ritmo que pidió el coach y cómo va el de ahora (la pantalla de cardio del plan)
assert.deepEqual(ritmoObjetivo('4:30 min/km'), { min: 265, max: 275 }, 'un ritmo suelto lleva 5 s de margen');
assert.deepEqual(ritmoObjetivo('4:25-4:35 min/km'), { min: 265, max: 275 }, 'un rango se respeta');
assert.deepEqual(ritmoObjetivo('4:35 - 4:25 min / km'), { min: 265, max: 275 }, 'al revés también');
assert.equal(ritmoObjetivo('100% intensidad'), null, 'una carga que no es ritmo no hay medidor');
assert.equal(ritmoObjetivo(''), null);
const obj = { min: 265, max: 275 };
assert.equal(estadoDeRitmo(270, obj).estado, 'bien');
assert.equal(estadoDeRitmo(250, obj).estado, 'rapido', 'menos segundos por km = más rápido');
assert.equal(estadoDeRitmo(290, obj).estado, 'lento');
assert.equal(estadoDeRitmo(null, obj), null);
assert.equal(estadoDeRitmo(270, null), null);
const mid = estadoDeRitmo(270, obj);
assert.ok(mid.pos > mid.zona[0] && mid.pos < mid.zona[1], 'en ritmo el marcador cae dentro de la zona');
assert.ok(estadoDeRitmo(200, obj).pos === 1 && estadoDeRitmo(400, obj).pos === 0, 'el marcador no se sale del medidor');
assert.equal(pedidoEnUnaLinea('400 m', '4:30 min/km'), '400 m a 4:30 min/km');
assert.equal(pedidoEnUnaLinea('400 m', '100% intensidad'), '400 m · 100% intensidad');
assert.equal(pedidoEnUnaLinea('400 m', ''), '400 m');


// La meta de tiempo de un tramo (4 dic 2026): «en menos de» tal cual; con ritmo, el lado lento × la distancia; sin nada, null.
assert.equal(segundosDeMeta({ limiteSeg: 45, carga: '4:30 min/km', metros: 400 }), 45);
assert.equal(segundosDeMeta({ carga: '4:30 min/km', metros: 400 }), 108, '4:30/km en 400 m = 1:48');
assert.equal(segundosDeMeta({ carga: '4:20-4:30 min/km', metros: 400 }), 108, 'el lado lento del rango');
assert.equal(segundosDeMeta({ carga: 'Zona 3', metros: 400 }), null);
assert.equal(segundosDeMeta({}), null);

/* ---------------- LOS TRAMOS (16 dic 2026): nunca una recta entre dos lugares ---------------- */
{
  const A = { lat: 19.4, lon: -99.1 };
  const mueve = (p, norte, este) => ({ lat: p.lat + norte / 111320, lon: p.lon + este / (111320 * Math.cos((p.lat * Math.PI) / 180)) });
  const B = mueve(A, 0, 5000); // a 5 km
  /** Una apertura de la pantalla, como `useRecorrido`: `recienAbierto` hasta el primer punto que entra. `pts`: `[{ t, lat, lon, vel?, precision? }]`. */
  const abre = (tramos, pts) => {
    let rec = true; let tr = tramos;
    for (const p of pts) {
      const n = agregaAlRecorrido(tr, { precision: 5, ...p }, p.t, { recienAbierto: rec });
      if (n !== tr) { rec = false; tr = n; }
    }
    return tr;
  };
  // Caminar `metros` hacia el norte desde `p` a 1.3 m/s, un punto por segundo, empezando en el segundo `t0`. `idaYVuelta`: en un pasillo de ese largo.
  const camina = (p, metros, t0, { pasillo = null } = {}) => Array.from({ length: Math.round(metros / 1.3) + 1 }, (_, i) => {
    const d = i * 1.3;
    const y = pasillo ? (Math.floor(d / pasillo) % 2 ? pasillo - (d % pasillo) : d % pasillo) : d;
    return { t: t0 + i, ...mueve(p, y, 0), vel: 1.3 };
  });
  const quieto = (p, s, t0) => Array.from({ length: s }, (_, i) => ({ t: t0 + i, ...mueve(p, (i % 3) - 1, ((i + 1) % 3) - 1), vel: 0 }));
  const ultimoT = (tr) => tr.at(-1).at(-1).t;

  // 60 m en A; salir; reabrir a 5 km, quieto 30 s y 60 m más.
  const enA = abre([], camina(A, 60, 0));
  const t1 = ultimoT(enA) + 2;
  const dos = abre(enA, [...quieto(B, 30, t1), ...camina(B, 60, t1 + 30)]);
  assert.equal(dos.length, 2, 'reabrir a 5 km empieza otro tramo');
  assert.equal(rutaDelEntreno(tramoPrincipal(dos)), null, 'entreno sin cardio, 60 m en cada lugar: sin línea');
  assert.ok(largoDeMuestras(tramoPrincipal(dos)) < 100);
  // Con el código de antes (todo en una lista) salía una línea con un segmento de más de 4 km.
  let antes = [];
  for (const p of [...camina(A, 60, 0), ...quieto(B, 30, t1), ...camina(B, 60, t1 + 30)]) antes = agregaPunto(antes, { precision: 5, ...p }, p.t);
  const vieja = rutaDelEntreno(antes);
  assert.ok(vieja, 'antes sí guardaba línea');
  const saltos = vieja.lat.slice(1).map((lat, i) => largoDeMuestras([{ lat: vieja.lat[i], lon: vieja.lon[i] }, { lat, lon: vieja.lon[i + 1] }]));
  assert.ok(Math.max(...saltos) > 4000, `antes había una recta de ${Math.round(Math.max(...saltos))} m`);

  // 240 m ida y vuelta en un pasillo de 30 m: un tramo, y sí hay línea (la regla de los 200 m caminados no cambia).
  const pasillo = abre([], camina(A, 240, 0, { pasillo: 30 }));
  assert.equal(pasillo.length, 1);
  assert.ok(rutaDelEntreno(tramoPrincipal(pasillo)), `ida y vuelta 240 m (${Math.round(largoDeMuestras(pasillo[0]))} m): sí hay línea`);

  // Reabrir a 20 m: el mismo tramo. Hueco de 3 min a 40 m: el mismo. Hueco de 11 min a 5 km (sin reabrir): uno nuevo.
  const fin = enA[0].at(-1);
  const cerca = abre(enA, camina(mueve(fin, 20, 0), 20, ultimoT(enA) + 2));
  assert.equal(cerca.length, 1, 'reabrir a 20 m sigue el mismo tramo');
  const conHueco = abre(enA, [...camina(fin, 1, ultimoT(enA) + 1), ...camina(mueve(fin, 40, 0), 10, ultimoT(enA) + 180)]);
  assert.equal(conHueco.length, 1, 'un hueco de 3 min a 40 m sigue el mismo tramo');
  let lejos = abre([], camina(A, 60, 0));
  lejos = agregaAlRecorrido(lejos, { ...B, precision: 5 }, ultimoT(lejos) + 660, { recienAbierto: false });
  assert.equal(lejos.length, 2, 'un hueco de 11 min a 5 km empieza otro tramo');

  // Trayecto seguido con un punto cada 10 s a 80 m: un solo tramo (no está a más de 200 m).
  const corrido = abre([], Array.from({ length: 12 }, (_, i) => ({ t: i * 10, ...mueve(A, i * 80, 0), vel: 8 })));
  assert.equal(corrido.length, 1, 'puntos cada 10 s a 80 m: un tramo');

  // Un punto con precisión de 80 m, lejos y recién abierto: no abre tramo.
  assert.equal(agregaAlRecorrido(enA, { ...B, precision: 80 }, ultimoT(enA) + 2, { recienAbierto: true }), enA, 'un punto impreciso no abre tramo');

  // 240 m en A y 60 m en B: se guarda la línea de A.
  const enA240 = abre([], camina(A, 240, 0));
  const ambos = abre(enA240, camina(B, 60, ultimoT(enA240) + 2));
  assert.equal(ambos.length, 2);
  const guardada = rutaDelEntreno(tramoPrincipal(ambos));
  assert.ok(guardada && Math.abs(guardada.lat[0] - A.lat) < 1e-4 && Math.abs(guardada.lon[0] - A.lon) < 1e-4, 'se guarda el tramo de A, el más largo');

  // El formato de antes (una lista suelta) se lee como un tramo; lo vacío, como nada.
  assert.deepEqual(leeTramos([{ t: 0, lat: 1, lon: 2 }]), [[{ t: 0, lat: 1, lon: 2 }]]);
  assert.deepEqual(leeTramos([]), []);
  assert.deepEqual(leeTramos({ tramos: [[], [{ t: 0, lat: 1, lon: 2 }]] }), [[{ t: 0, lat: 1, lon: 2 }]]);
  assert.deepEqual(leeTramos(null), []);
  assert.deepEqual(tramoPrincipal([]), []);
}

/* ---------------- EL TIEMPO (16 dic 2026): empieza al entrar al primer paso ---------------- */
{
  const plan = pasosDeLaSesion({ day: 'Lun', cat: 'gym', name: 'S', exercises: [{ name: 'Plancha', sets: '2', reps: '45', unidad: 'seg' }, { name: 'Squat', sets: '2', reps: '8' }] });
  // Abrir y salir sin tocar nada: sin inicio, sin línea y se borra la copia del teléfono, sin aviso.
  const abierto = alEntrarAlPrimerPaso(undefined, 1000, plan);
  assert.equal(abierto.inicio, 1000, 'al entrar al primer paso empieza el tiempo');
  const sale = salidaDelEntreno(abierto, { ruta: { lat: [1], lon: [2] } });
  assert.equal(sale.entreno.inicio, undefined, 'salir sin avance quita el inicio');
  assert.deepEqual([sale.ruta, sale.borraCopia, sale.aviso], [null, true, false], 'sin línea, sin copia y sin aviso');
  // Con un cronómetro de paso corriendo, salir conserva el inicio (y la línea).
  const conCrono = empiezaPaso(plan, abierto, 2000);
  assert.equal(sinAvance(conCrono), false, 'un cronómetro corriendo es avance');
  const sale2 = salidaDelEntreno(conCrono, { ruta: { lat: [1], lon: [2] } });
  assert.deepEqual([sale2.entreno, sale2.borraCopia, sale2.aviso, !!sale2.ruta], [undefined, false, false, true], 'con cronómetro: se queda como está');
  // Con un paso hecho: aviso de que se guardó.
  assert.equal(salidaDelEntreno(marcaListo(plan, abierto, 3000)).aviso, true);
  // Un reloj de bloque a medias también es avance.
  assert.equal(sinAvance(abierto, { relojAMedias: true }), false);
  assert.equal(salidaDelEntreno(abierto, { relojAMedias: true }).borraCopia, false);
  // Reabrir una sesión con un inicio viejo y sin avance (la app se cerró sola): inicio = ahora. Con avance no cambia nada.
  assert.equal(alEntrarAlPrimerPaso({ inicio: 50 }, 9000, plan).inicio, 9000, 'inicio viejo sin avance: empieza ahora');
  const conAvance = marcaListo(plan, { inicio: 50 }, 60);
  assert.equal(alEntrarAlPrimerPaso(conAvance, 9000, plan), conAvance, 'con avance el tiempo sigue desde cuando empezó');
}

console.log('prueba-recorrido: todo bien');
