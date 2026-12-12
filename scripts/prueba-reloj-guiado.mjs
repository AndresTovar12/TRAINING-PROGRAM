/* EL RELOJ SIGUE AUNQUE LA PÁGINA DUERMA (8 dic 2026, `src/lib/relojGuiado.js`): `node scripts/prueba-reloj-guiado.mjs`.
   El caso urgente: en «Teléfono y reloj», un descanso que vence con la página detenida (iPhone bloqueado). El reloj ya tiene lo que sigue (`colaDelReloj`) y
   avanza solo; al despertar, la página queda en el MISMO paso que el reloj, con las horas reales, sin doble «Listo» y sin saltarse nada. */
import assert from 'node:assert/strict';
import { leeAvance, marcaListo, pasosDeLaSesion, vistaDelEntreno } from '../src/lib/entreno.js';
import { alcanzaLoQueVencio, aplicaLoDelReloj, colaDelReloj, descansoAlReloj, listoEnElReloj, pasaSoloPorTiempo, ultimaMarcada } from '../src/lib/relojGuiado.js';

const ex = (name, o = {}) => ({ name, ...o });
const dia = {
  day: 'Lun', name: 'Fuerza', cat: 'gym',
  exercises: [
    ex('Sentadilla', { sets: '3', reps: '8', intensity: '80 kg', descanso: '90 seg' }),
    ex('Plancha', { sets: '2', reps: '45', unidad: 'seg', descanso: '30 seg' }),
    ex('Abdominales', { reps: '20', carga: 'no' }),
  ],
};
const plan = pasosDeLaSesion(dia);
const trabajo = plan.pasos.filter((p) => p.tipo === 'ejercicio');
const [s1, s2, s3] = trabajo.filter((p) => p.nombre === 'Sentadilla');
const actual = (r, t) => vistaDelEntreno(plan, r.entreno, t);
const T0 = Date.parse('2026-12-08T18:00:00Z');
const s = (seg) => T0 + seg * 1000;

// Empieza y hace la serie 1 a los 0 s con la página despierta: descanso de 90 s (vence a los 90 s).
const tras1 = { entreno: marcaListo(plan, null, s(0)) };
assert.equal(actual(tras1, s(10)).descanso?.fin, s(90), 'el descanso vence a los 90 s');

// 1. LO QUE RECIBE EL RELOJ con el descanso: lo que sigue, con su clave. El descanso pasa solo; la serie 2 se cierra con «Listo» en el reloj.
{
  const iDescanso = actual(tras1, s(10)).descanso.paso.i;
  const cola = colaDelReloj(plan, iDescanso, { kilosDe: (p) => (p.nombre === 'Sentadilla' ? { valor: 80, unidad: 'kg', aprox: false } : null) });
  assert.equal(cola[0].clave, s2.clave, 'lo primero que sigue al descanso es la serie 2');
  assert.equal(cola[0].tipo, 'trabajo');
  assert.equal(cola[0].titulo, 'Sentadilla');
  assert.match(cola[0].detalle, /8 reps · 80 kg/);
  assert.equal(cola[0].local, true, 'la serie 2 se puede cerrar desde el reloj');
  assert.deepEqual([cola[1].tipo, cola[1].seg, cola[1].auto], ['descanso', 90, true], 'y luego otro descanso de 90 s que pasa solo');
  console.log(`  cola del reloj tras el descanso: ${cola.slice(0, 4).map((c) => `${c.tipo === 'descanso' ? `Descanso ${c.seg ?? '—'} s` : c.titulo}`).join(' → ')} …`);
}

// 2. EL CASO URGENTE: el descanso vence a los 90 s con la página DETENIDA. La página despierta a los 120 s.
{
  // Sin tocar nada en el reloj: queda en la serie 2 (igual que el reloj), y el descanso se cerró a los 90 s, no a los 120.
  const r = alcanzaLoQueVencio(plan, tras1, s(120));
  const v = actual(r, s(120));
  assert.equal(v.actual.clave, s2.clave, 'al despertar está en la serie 2, como el reloj');
  const marca = Object.values(leeAvance(r.entreno).hechos).find((h) => h && h.t === s(90));
  assert.ok(marca, 'el descanso quedó cerrado a la hora en que venció (90 s), no al despertar');
  // Repetirlo no cambia nada.
  assert.deepEqual(alcanzaLoQueVencio(plan, r, s(125)), r);
  console.log('  descanso vencido con la página detenida: al despertar va en la serie 2, con el descanso cerrado a los 90 s');
}

// 3. Mientras la página dormía, en el reloj tocó «Listo» a la serie 2 (a los 150 s): el reloj ya va en el descanso 2 (vence a los 240 s).
{
  const toque = { accion: 'listo', clave: s2.clave, t: s(150) };
  const { registro: r, aplicadas } = aplicaLoDelReloj(plan, tras1, [toque], s(200));
  assert.equal(aplicadas, 1);
  const v = actual(r, s(200));
  assert.equal(v.descanso?.paso.tipo, 'descanso', 'la página va en el descanso 2, como el reloj');
  assert.equal(v.descanso.fin, s(240), 'que vence a los 240 s: 150 + 90 (la hora del toque, no la de despertar)');
  assert.equal(leeAvance(r.entreno).hechos[s2.clave]?.t, s(150), 'la serie 2 quedó hecha a la hora en que se tocó');
  // SIN DOBLE «LISTO»: el mismo toque otra vez (llega repetido, o la página lo vuelve a leer) no hace nada.
  const otraVez = aplicaLoDelReloj(plan, r, [toque], s(205));
  assert.equal(otraVez.aplicadas, 0, 'un «Listo» repetido no hace nada');
  assert.equal(actual(otraVez.registro, s(205)).descanso?.fin, s(240));
  // NADA SE SALTA: un «Listo» de la serie 3 que todavía no toca (va el descanso 2) se ignora.
  const adelantado = aplicaLoDelReloj(plan, r, [{ accion: 'listo', clave: s3.clave, t: s(210) }], s(212));
  assert.equal(adelantado.aplicadas, 0, 'un «Listo» de un paso que no toca no salta nada');
  assert.equal(leeAvance(adelantado.registro.entreno).hechos[s3.clave], undefined);
  // Y si despierta hasta los 300 s, ese descanso 2 también venció: va en la serie 3.
  assert.equal(actual(aplicaLoDelReloj(plan, tras1, [toque], s(300)).registro, s(300)).actual.clave, s3.clave);
  console.log('  «Listo» en el reloj con la página dormida: se aplica a su hora (150 s), una sola vez; uno adelantado no salta nada');
}

// 4. LO MISMO CON UN PASO POR TIEMPO QUE PASA SOLO (`vencidoSolo`): la plancha, como si fuera de la lista («Trote 10 min»).
{
  const conSola = { ...plan, pasos: plan.pasos.map((p) => (p.nombre === 'Plancha' && p.tipo === 'ejercicio' ? { ...p, pasaSola: true, termina: { por: 'tiempo', valor: 45, min: 45, max: 45 } } : p)) };
  const planchas = conSola.pasos.filter((p) => p.nombre === 'Plancha' && p.tipo === 'ejercicio');
  assert.ok(planchas.every(pasaSoloPorTiempo) && !listoEnElReloj(planchas[0]));
  // Hizo las dos primeras sentadillas despierto y la tercera la cerró en el reloj a los 0 s. Sigue (sin descanso entre ejercicios en este plan):
  // plancha 45 s → descanso 30 s → plancha 45 s → abdominales (este ya pide «Listo»).
  let r = { entreno: null };
  for (const p of [s1, s2]) r = { entreno: marcaListo(conSola, r.entreno, s(-300), undefined, p.clave) };
  const cola = colaDelReloj(conSola, s3.i);
  assert.deepEqual(cola.slice(0, 4).map((c) => [c.tipo, c.seg ?? null, c.auto, c.local]),
    [['trabajo', 45, true, false], ['descanso', 30, true, true], ['trabajo', 45, true, false], ['trabajo', null, false, true]]);
  // La página duerme desde antes y despierta a los 300 s: el «Listo» de la sentadilla 3 (0 s) y todo lo que pasó solo, cada cosa a su hora
  // (plancha 0-45, descanso 45-75, plancha 75-120).
  const al = aplicaLoDelReloj(conSola, r, [{ accion: 'listo', clave: s3.clave, t: s(0) }], s(300)).registro;
  const v = actual(al, s(300));
  assert.equal(v.actual.nombre, 'Abdominales', 'al despertar va en Abdominales, como el reloj');
  const av = leeAvance(al.entreno);
  assert.deepEqual(planchas.map((p) => av.hechos[p.clave]?.t), [s(45), s(120)], 'cada plancha se cerró al acabar su tiempo (45 s y 120 s)');
  // Despierta a la mitad de la segunda plancha (a los 100 s): va en ella, con su cuenta desde los 75 s (no reinicia al despertar).
  const mitad = aplicaLoDelReloj(conSola, r, [{ accion: 'listo', clave: s3.clave, t: s(0) }], s(100)).registro;
  const vm = actual(mitad, s(100));
  assert.equal(vm.actual.clave, planchas[1].clave);
  assert.equal(vm.cuenta?.fin, s(120), 'su cuenta sigue la del reloj: acaba a los 120 s');
  console.log('  pasos que pasan solos con la página dormida: cada uno a su hora (45 s, 120 s); a la mitad, la cuenta sigue la del reloj');
}

// 5. Un descanso en pausa no vence solo, y nada se mueve.
{
  const pausado = { entreno: { ...tras1.entreno } };
  const av = leeAvance(pausado.entreno);
  const iD = actual(tras1, s(10)).descanso.paso;
  pausado.entreno = { ...av, pausas: { ...av.pausas, [iD.clave]: s(30) } };
  assert.equal(actual(alcanzaLoQueVencio(plan, pausado, s(500)), s(500)).descanso?.paso.clave, iD.clave, 'en pausa se queda en el descanso');
}

// LO QUE VA AL RELOJ EN UN DESCANSO (11 dic 2026): el descanso con tiempo lleva su hora de fin aunque ya venció; el que no tiene segundos, no.
{
  const v = actual(tras1, s(10));
  const enCurso = descansoAlReloj(v.descanso, { nombre: 'Pierna', siguiente: 'Sentadilla', inicioEntreno: s(0) });
  assert.equal(enCurso.tipo, 'descanso');
  assert.equal(enCurso.finMs, v.descanso.fin, 'un descanso en curso lleva su hora de fin');
  const vencido = actual(tras1, s(200)).descanso;
  assert.ok(vencido.vencido, 'a los 200 s el descanso ya venció');
  const alVencer = descansoAlReloj(vencido, { nombre: 'Pierna', siguiente: 'Sentadilla', inicioEntreno: s(0) });
  assert.equal(alVencer.finMs, v.descanso.fin, 'descanso con tiempo vencido lleva finMs (el mismo)');
  assert.equal(alVencer.inicioMs, undefined, 'y no la hora de inicio del entreno');
  assert.deepEqual(alVencer, enCurso, 'lo que va al reloj no cambia al vencer: no hace falta reenviarlo');
  const sinSegundos = descansoAlReloj({ ...vencido, seg: null, fin: null, restan: null, vencido: false }, { nombre: 'Pierna', inicioEntreno: s(0) });
  assert.equal(sinSegundos.finMs, undefined, 'descanso sin segundos no lleva finMs');
  assert.equal(sinSegundos.inicioMs, s(0), 'cuenta hacia arriba desde el inicio del entreno');
  const enPausa = descansoAlReloj({ ...vencido, pausado: true, fin: null, restan: 40 }, { nombre: 'Pierna', inicioEntreno: s(0) });
  assert.deepEqual([enPausa.tipo, enPausa.fijoS, enPausa.finMs], ['pausa', 40, undefined], 'en pausa se queda quieto con lo que faltaba');
  console.log('  descanso al reloj: con tiempo lleva su fin aunque venció; sin segundos, no; en pausa, quieto');
}

// LA MISMA SERIE EN LOS DOS, CASI A LA VEZ (12 dic 2026): en el iPhone también queda una sola, la primera.
{
  const enElIphone = aplicaLoDelReloj(plan, tras1, [{ accion: 'listo', clave: s2.clave, t: s(150) }], s(150)).registro;
  const { registro: r, aplicadas } = aplicaLoDelReloj(plan, enElIphone, [{ accion: 'listo', clave: s2.clave, t: s(150.4) }], s(151));
  assert.equal(aplicadas, 0);
  assert.equal(leeAvance(r.entreno).hechos[s2.clave].t, s(150));
  assert.equal(actual(r, s(151)).descanso?.fin, s(240), 'y el descanso que sigue no se cortó');
  console.log('  la misma serie en los dos casi a la vez: queda una sola y el descanso sigue');
}

// LA ÚLTIMA SERIE MARCADA, para que el reloj que seguía solo avance con el iPhone (12 dic 2026).
{
  assert.deepEqual(ultimaMarcada(plan, null), {}, 'sin nada marcado, nada');
  assert.deepEqual(ultimaMarcada(plan, tras1.entreno), { marcada: s1.clave, marcadaMs: s(0) });
  // El descanso venció solo con la página abierta: la última marcada sigue siendo la serie 1 (el reloj no se mueve).
  assert.deepEqual(ultimaMarcada(plan, alcanzaLoQueVencio(plan, tras1, s(120)).entreno), { marcada: s1.clave, marcadaMs: s(0) });
  const dos = aplicaLoDelReloj(plan, tras1, [{ accion: 'listo', clave: s2.clave, t: s(150) }], s(160)).registro;
  assert.deepEqual(ultimaMarcada(plan, dos.entreno), { marcada: s2.clave, marcadaMs: s(150) });
  // Un paso que pasa solo por tiempo tampoco cuenta.
  const lista = { pasos: [{ i: 0, clave: 'a', tipo: 'ejercicio', termina: { por: 'boton' } }, { i: 1, clave: 'b', tipo: 'ejercicio', pasaSola: true, termina: { por: 'tiempo', valor: 600 } }] };
  assert.deepEqual(ultimaMarcada(lista, { v: 1, hechos: { a: { t: 5 }, b: { t: 9 } } }), { marcada: 'a', marcadaMs: 5 });
  console.log('  última serie marcada: sí un «Listo»; no un descanso ni un paso que pasó por tiempo');
}

console.log('prueba-reloj-guiado: todo bien');
