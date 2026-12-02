// La tarjeta en vivo del entreno (1 dic 2026): las 14 situaciones del dibujo de referencia, la cola de la parte nativa y los avisos de 3 segundos.
// Corre: node scripts/prueba-tarjeta-en-vivo.mjs
import assert from 'node:assert/strict';
import { leeAvance, pasosDeLaSesion, vistaDelEntreno } from '../src/lib/entreno.js';
import { ponFormato } from '../src/lib/formatos.js';
import {
  ESTADOS, aplicaAcciones, avisoDelDescanso, avisoDelPasoPorTiempo, chipsDe, colaDeLaTarjeta, enCorto, lineaDelPaso, queHacerDe, tarjetaDeDescanso, tarjetaDeSerie, tarjetaDeTerminado, textoDePiezas,
} from '../src/lib/tarjetaEnVivo.js';

let n = 0;
const ok = (t) => { n += 1; console.log(`OK  ${t}`); };
const ex = (name, o = {}) => ({ name, ...o });
const kg = (valor, aprox = false) => ({ valor, unidad: 'kg', aprox });
const paso = (plan, clave) => plan.pasos.find((p) => p.clave === clave);

const dia = {
  day: 'Lun', name: 'Fuerza · tren inferior', cat: 'gym',
  exercises: [
    ex('Sentadilla', { sets: '4', reps: '8', intensity: '80 kg', descanso: '90 seg', descansoSet: '2 min' }),
    ex('Dominadas', { sets: '3' }),
    ex('Press de banca', { sets: '4', reps: '8-10', intensity: 'RPE 8', descanso: '90 seg', notes: 'Baja la barra al pecho en 3 segundos y sube explosivo sin rebotar' }),
    ex('Press inclinado con mancuernas a 30°', { sets: '3', reps: '12', intensity: '22.5 kg', descanso: '60 seg' }),
    ex('Peso muerto', { sets: '5', reps: '5', intensity: '75%', descanso: '2 min' }),
    ex('Fondos en paralelas', { sets: '3', reps: '12', carga: 'no', descanso: '60 seg' }),
    ex('Plancha', { sets: '3', reps: '45', unidad: 'seg', descanso: '45 seg' }),
    ex('Remo en máquina', { sets: '4', reps: '500', unidad: 'm', intensity: '1:55', descanso: '60 seg' }),
    ex('Sentadilla goblet', { sets: '4', reps: '8', intensity: '24 kg', set: 9 }),
    ex('Dominadas supinas', { sets: '4', reps: '8', set: 9, descanso: '90 seg' }),
    ex('Abdominales', { reps: '20', carga: 'no' }),
  ],
};
const plan = pasosDeLaSesion(dia);

/* 1 · Lo normal */
{
  const t = tarjetaDeSerie(plan, paso(plan, '0.2.0'), { kilos: kg(80) });
  assert.equal(t.estado, ESTADOS.serie);
  assert.equal(t.ejercicio, 'Sentadilla');
  assert.equal(textoDePiezas(t.queHacer), '8 reps · 80 kg');
  assert.deepEqual(t.queHacer.filter((p) => p.u).map((p) => p.t.trim()), ['reps', 'kg'], 'las unidades van chicas');
  assert.equal(t.pie, 'Serie 2 de 4');
  assert.deepEqual(t.barritas, { total: 4, hechas: 2, llena: false });
  assert.equal(t.etiqueta, null);
  assert.deepEqual(t.chips, []);
  ok('1 · lo normal: «Sentadilla», «8 reps · 80 kg», «Serie 2 de 4»');
}

/* 2 · Poca información */
{
  const t = tarjetaDeSerie(plan, paso(plan, '1.2.0'), { conPeso: true });
  assert.deepEqual(t.queHacer, [], 'sin reps ni peso no hay línea de qué hacer (el nombre crece en el dibujo)');
  assert.deepEqual(t.chips, []);
  assert.equal(t.pie, 'Serie 2 de 3');
  ok('2 · poca información: sin línea 2, sin chips');
}

/* 3 · Mucha información */
{
  const t = tarjetaDeSerie(plan, paso(plan, '2.1.0'), { kilos: kg(70) });
  assert.equal(textoDePiezas(t.queHacer), '8–10 reps · 70 kg');
  assert.deepEqual(t.chips, ['RPE 8']);
  assert.match(t.nota, /^Baja la barra/);
  ok('3 · mucha información: rango, kilos, chip RPE y la nota (el dibujo la cambia por «📝 Nota» si no cabe)');
}

/* 4 · Nombre largo */
{
  const t = tarjetaDeSerie(plan, paso(plan, '3.3.0'), { kilos: kg(22.5) });
  assert.equal(t.ejercicio, 'Press inclinado con mancuernas a 30°');
  assert.equal(textoDePiezas(t.queHacer), '12 reps · 22.5 kg');
  assert.equal(t.pie, 'Serie 3 de 3');
  ok('4 · nombre largo: va completo (el dibujo baja a 24 pt y corta a 2 renglones)');
}

/* 5 · Por porcentaje */
{
  const t = tarjetaDeSerie(plan, paso(plan, '4.2.0'), { kilos: kg(105, true) });
  assert.equal(textoDePiezas(t.queHacer), '5 reps · ≈105 kg', 'lo grande son los kilos calculados');
  assert.deepEqual(t.chips, ['75 % de tu máximo'], 'el % va en un chip');
  const sinMaximo = tarjetaDeSerie(plan, paso(plan, '4.2.0'), { kilos: null, conPeso: true });
  assert.equal(textoDePiezas(sinMaximo.queHacer), '5 reps');
  assert.deepEqual(sinMaximo.chips, ['75 % de tu máximo'], 'sin máximo anotado no dice «Peso corporal»');
  ok('5 · por porcentaje: kilos grandes, % en chip');
}

/* 6 · Peso corporal */
{
  const t = tarjetaDeSerie(plan, paso(plan, '5.1.0'), { conPeso: false });
  assert.equal(textoDePiezas(t.queHacer), '12 reps');
  assert.deepEqual(t.chips, ['Peso corporal']);
  ok('6 · peso corporal: «12 reps» + chip');
}

/* 7 · Por tiempo */
{
  const p = paso(plan, '6.2.0');
  const quieto = tarjetaDeSerie(plan, p);
  assert.equal(quieto.porTiempo, true);
  assert.equal(textoDePiezas(quieto.queHacer), '45 seg', 'antes de correr dice cuánto');
  assert.equal(quieto.finMs, undefined);
  const corre = tarjetaDeSerie(plan, p, { cuenta: { desde: 1000, fin: 46000 } });
  assert.deepEqual(corre.queHacer, [], 'corriendo, lo grande es la cuenta');
  assert.equal(corre.finMs, 46000);
  assert.equal(corre.desdeMs, 1000);
  assert.deepEqual(corre.barritas, { total: 3, hechas: 1, llena: true }, 'la rayita de la serie se llena con el tiempo');
  assert.equal(corre.vencido, 'Plancha · serie 2 de 3 · 45 seg');
  ok('7 · por tiempo: cuenta grande, la rayita se llena');
}

/* 8 · Por distancia */
{
  const t = tarjetaDeSerie(plan, paso(plan, '7.1.0'));
  assert.equal(textoDePiezas(t.queHacer), '500 m');
  assert.deepEqual(t.chips, ['Ritmo 1:55 /500 m']);
  ok('8 · por distancia: «500 m» + chip de ritmo');
}

/* 9 · Superserie */
{
  const t = tarjetaDeSerie(plan, paso(plan, '8.2.0'), { kilos: kg(24) });
  assert.equal(t.superserie, true);
  assert.equal(t.siguiente, 'Luego: Dominadas supinas · 8 reps');
  assert.equal(t.pie, 'Superserie · vuelta 2 de 4');
  const segundo = tarjetaDeSerie(plan, paso(plan, '9.2.0'));
  assert.equal(segundo.superserie, false, 'el último del grupo ya no dice «Luego»');
  assert.equal(segundo.siguiente, null);
  // ✓ en el primero pasa directo al segundo, sin descanso: en la cola no hay descanso entre ellos.
  const i = paso(plan, '8.2.0').i;
  const cola = colaDeLaTarjeta(plan, i, { kilosDe: () => null });
  assert.equal(cola[0].clave, '9.2.0');
  assert.equal(cola[0].estado, ESTADOS.serie);
  ok('9 · superserie: «Luego: …», «Superserie · vuelta 2 de 4», ✓ va directo al siguiente');
}

/* 10 · Descanso entre series */
{
  const d = paso(plan, 'd.0.2.0');
  const t = tarjetaDeDescanso(plan, d, { anterior: paso(plan, '0.2.0'), siguiente: paso(plan, '0.3.0'), kilosSiguiente: kg(80), descanso: { desde: 0, fin: 90000 } });
  assert.equal(t.estado, ESTADOS.descanso);
  assert.equal(t.etiqueta, 'Descanso');
  assert.equal(t.siguiente, 'Sigue: Sentadilla · 8 × 80 kg');
  assert.equal(t.pie, 'Serie 3 de 4');
  assert.deepEqual(t.barritas, { total: 4, hechas: 2, llena: true });
  assert.equal(t.finMs, 90000);
  ok('10 · descanso entre series: «Sigue: Sentadilla · 8 × 80 kg», la rayita 3 se llena');
}

/* 11 · Descanso con cambio de ejercicio */
{
  const d = plan.pasos.find((p) => p.tipo === 'descanso' && p.i > paso(plan, '3.3.0').i);
  const t = tarjetaDeDescanso(plan, d, { anterior: paso(plan, '3.3.0'), siguiente: paso(plan, '4.1.0'), kilosSiguiente: kg(105, true), descanso: { desde: 0, fin: 120000 } });
  assert.equal(t.etiqueta, 'Descanso · otro ejercicio');
  assert.equal(t.siguiente, 'Prepara: Peso muerto · 5 × ≈105 kg');
  assert.equal(t.pie, 'Ejercicio 5 de 11');
  assert.deepEqual(t.barritas, { total: 11, hechas: 4, llena: true });
  ok('11 · cambio de ejercicio: «Prepara: …», las rayitas cuentan ejercicios');
}

/* 12 · Descanso vencido: el iPhone lo pinta solo (staleDate = finMs); aquí va lo que dice */
{
  const d = paso(plan, 'd.0.2.0');
  const t = tarjetaDeDescanso(plan, d, { anterior: paso(plan, '0.2.0'), siguiente: paso(plan, '0.3.0'), kilosSiguiente: kg(80), descanso: { desde: 0, fin: 90000 } });
  assert.equal(t.vencido, 'Sentadilla · serie 3 de 4 · 8 × 80 kg');
  ok('12 · vencido: «Sentadilla · serie 3 de 4 · 8 × 80 kg» (el «¡Vamos!» y el «+0:24 de más» los dibuja el iPhone)');
}

/* 13 · Última serie del día */
{
  const p = paso(plan, '10.1.0');
  const t = tarjetaDeSerie(plan, p, { conPeso: false, ultimo: true });
  assert.equal(t.etiqueta, 'Última serie del entreno');
  assert.equal(t.pie, 'Ejercicio 11 de 11', 'una sola serie: cuenta ejercicios');
  assert.deepEqual(t.barritas, { total: 11, hechas: 11, llena: false });
  ok('13 · última serie: etiqueta «Última serie del entreno»');
}

/* 14 · Entreno terminado */
{
  const t = tarjetaDeTerminado('Fuerza · tren inferior', { minutos: 52, series: 18 });
  assert.equal(t.estado, ESTADOS.terminado);
  assert.equal(textoDePiezas(t.queHacer), '52 min · 18 series');
  assert.equal(t.siguiente, 'Toca para ver tu resumen');
  assert.equal(t.etiqueta, 'Entreno terminado');
  ok('14 · terminado: «Fuerza · tren inferior», «52 min · 18 series»');
}

/* La cola: de una serie a su descanso, al que sigue… y al final */
{
  const i = paso(plan, '0.1.0').i;
  const cola = colaDeLaTarjeta(plan, i, { kilosDe: (p) => (p.nombre === 'Sentadilla' ? kg(80) : null), nombre: dia.name, hechas: 0 });
  assert.equal(cola[0].estado, ESTADOS.descanso);
  assert.equal(cola[0].seg, 90);
  assert.deepEqual(cola[0].aviso, { titulo: 'Descanso: 3 segundos', cuerpo: 'Sigue: Sentadilla · serie 2 de 4 · 8 × 80 kg' });
  assert.equal(cola[1].clave, '0.2.0');
  assert.ok(cola.length <= 25, 'con tope');
  for (const t of cola) assert.ok(typeof t.titulo === 'string' && typeof t.detalle === 'string' && typeof t.tipo === 'string', 'cada tarjeta lleva titulo, detalle y tipo (la parte nativa los pide)');
  assert.ok(JSON.stringify(cola[1]).length < 1500, 'cada tarjeta es chica (la de verdad tiene un tope de 4 KB)');
  // Desde la penúltima: descanso, la última y el terminado con las series que habrá hecho.
  const k = paso(plan, '9.4.0').i;
  const fin = colaDeLaTarjeta(plan, k, { nombre: dia.name, hechas: 40 });
  assert.equal(fin.at(-1).estado, ESTADOS.terminado);
  assert.equal(fin.at(-1).series, 42, '40 hechas + la actual + la última');
  assert.equal(fin.at(-2).etiqueta, 'Última serie del entreno');
  ok('cola: serie → descanso (con su aviso) → serie … → terminado');
}

/* Un Set con reloj corta la cola: su botón abre la app */
{
  const miembros = ponFormato([ex('Thruster', { reps: '10', set: 2 }), ex('Pull-ups', { reps: '10', set: 2 })], { id: 'amrap', pasos: [{ tipo: 'trabajo', seg: 600 }], vueltas: 1, tope: null, turnan: false, anota: 'rondas' });
  const conReloj = pasosDeLaSesion({ day: 'Mar', name: 'Metcon', cat: 'gym', exercises: [ex('Sentadilla', { sets: '2', reps: '5', descanso: '60 seg' }), ...miembros] });
  assert.ok(conReloj.pasos.some((p) => p.tipo === 'reloj'), 'el Set con formato es un reloj');
  const cola = colaDeLaTarjeta(conReloj, 0, {});
  assert.equal(cola.at(-1).abrir, true);
  assert.equal(cola.at(-1).siguiente, 'Abre la app para empezar');
  assert.ok(!cola.some((t) => t.estado === ESTADOS.terminado), 'no llega al terminado: el reloj se hace en la app');
  ok('un Set con reloj: la cola llega hasta él y su botón abre la app');
}

/* Lo corto y los avisos */
{
  const p = paso(plan, '0.3.0');
  assert.equal(enCorto(p, kg(80)), '8 × 80 kg');
  assert.equal(enCorto(paso(plan, '7.1.0')), '500 m');
  assert.equal(enCorto(paso(plan, '1.1.0')), '');
  assert.equal(lineaDelPaso(p, kg(80)), 'Sentadilla · serie 3 de 4 · 8 × 80 kg');
  assert.deepEqual(avisoDelPasoPorTiempo(paso(plan, '6.2.0')), { titulo: 'Plancha: 3 segundos', cuerpo: 'Serie 2 de 3' });
  assert.deepEqual(avisoDelDescanso(null), { titulo: 'Descanso: 3 segundos', cuerpo: 'Se acaba el descanso.' });
  assert.deepEqual(chipsDe(paso(plan, '1.1.0'), { conPeso: false }), [], 'sin reps no dice «Peso corporal»');
  assert.deepEqual(queHacerDe(null), []);
  ok('lo corto y los avisos de 3 segundos');
}

/* Lo tocado con el teléfono bloqueado, aplicado al volver */
{
  const kilosDe = (p) => (p.nombre === 'Sentadilla' ? { kg: '80' } : null);
  const conPesoDe = (p) => p.nombre !== 'Fondos en paralelas';
  const t0 = 1_800_000_000_000;
  const acciones = [
    { accion: 'serieHecha', clave: '0.1.0', t: t0 },
    { accion: 'mas15', clave: 'd.0.1.0', t: t0 + 20_000 },
    { accion: 'empezarYa', clave: 'd.0.1.0', t: t0 + 60_000 },
    { accion: 'serieHecha', clave: '0.2.0', t: t0 + 120_000 },
  ];
  const r = aplicaAcciones(plan, { entreno: { inicio: t0 - 60_000 } }, acciones, { kilosDe, conPesoDe });
  const av = leeAvance(r.entreno);
  assert.equal(av.hechos['0.1.0'].t, t0, 'la serie quedó hecha a la hora en que se tocó');
  assert.equal(av.hechos['0.2.0'].t, t0 + 120_000);
  assert.ok(av.hechos['d.0.1.0'], 'el descanso que se cortó con «›» quedó hecho');
  assert.equal(av.extra['d.0.1.0'], 15, '«+15» se sumó a ese descanso');
  assert.deepEqual(r.exercises[0].vueltas, { 0: { repsHechas: '8', weight: '80' }, 1: { repsHechas: '8', weight: '80' } }, 'el registro de siempre lleva lo planeado, por vuelta');
  const v = vistaDelEntreno(plan, r.entreno, t0 + 121_000);
  assert.equal(v.actual.clave, 'd.0.2.0', 'va en el descanso que empezó con el último ✓');
  // Repetir no duplica ni mueve nada.
  const otraVez = aplicaAcciones(plan, r, acciones, { kilosDe, conPesoDe });
  assert.deepEqual(otraVez.entreno, r.entreno, 'aplicar dos veces es lo mismo');
  // Un paso que ya no existe se ignora.
  assert.deepEqual(aplicaAcciones(plan, r, [{ accion: 'serieHecha', clave: '99.1.0', t: t0 }]).entreno, r.entreno);
  ok('lo tocado en la pantalla bloqueada se aplica con su hora, una sola vez');
}

console.log(`\nTodo bien: ${n} grupos de la tarjeta en vivo`);
