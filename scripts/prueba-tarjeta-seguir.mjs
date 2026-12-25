/* LOS BOTONES DE LA TARJETA con el teléfono bloqueado: ▶ en pausa (24 dic 2026) y el camino completo, los dobles toques y lo que se le avisa al reloj (25 dic 2026): `node scripts/prueba-tarjeta-seguir.mjs`.
   Con el teléfono bloqueado la página duerme: la deja armada `EntrenoDelDia` y la atiende `TarjetaNativa`. Aquí se arma con el código de la página, se toca ▶ en el Swift de
   verdad (con una pantalla bloqueada de mentira) y se revisa que la página, al despertar, quede igual. El botón dibujado solo se ve en un iPhone real. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cuentaDe, empiezaPaso, leeAvance, marcaListo, pasosDeLaSesion, pausaDescanso, pausaEntreno, pausaPaso, vistaDelEntreno } from '../src/lib/entreno.js';
import { aplicaAcciones, colaDeLaTarjeta, tarjetaDeDescanso, tarjetaDeSerie, tarjetaEnPausa, tiemposAlPausar } from '../src/lib/tarjetaEnVivo.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const t0 = Date.now() - 20 * 60_000;
const s = (x) => t0 + x * 1000;
const plan = pasosDeLaSesion({ day: 'Lun', name: 'Fuerza', cat: 'gym', exercises: [
  { name: 'Sentadilla', sets: '2', reps: '8', intensity: '60 kg', descanso: '90 seg', descansoSet: '2 min' },
  { name: 'Plancha', sets: '2', reps: '60 seg', descanso: '30 seg' },
] });
const paso = (clave) => plan.pasos.find((p) => p.clave === clave);
const enSerie = { v: 1, inicio: s(0) };
const enDescanso = marcaListo(plan, enSerie, s(60));
const plancha = plan.pasos.find((p) => p.nombre === 'Plancha');
let enPlancha = enSerie;
for (const p of plan.pasos) { if (p.i >= plancha.i) break; enPlancha = marcaListo(plan, enPlancha, s(60 + p.i * 10), undefined, p.clave); }
enPlancha = empiezaPaso(plan, enPlancha, s(200), plancha.clave);

const sigue = (entreno, clave, t) => aplicaAcciones(plan, { entreno }, [{ accion: 'seguir', clave, t }]).entreno;
console.log('1. La página, al despertar');
prueba('el entreno en pausa sigue a la hora del toque: la pausa no cuenta', () => {
  const e = sigue(pausaEntreno(plan, enSerie, s(30)), '0.1.0', s(330));
  assert.equal(leeAvance(e).enPausaDesde, null);
  assert.equal(e.msEnPausa, 300_000);
});
prueba('un descanso en pausa sigue con lo que le faltaba (pausado solo, o con el entreno entero)', () => {
  for (const pausa of [pausaDescanso, pausaEntreno]) {
    const d = vistaDelEntreno(plan, sigue(pausa(plan, enDescanso, s(80)), 'd.0.1.0', s(380)), s(380)).descanso;
    assert.equal(d.pausado, false);
    assert.equal(d.restan, 70);
  }
});
prueba('un paso por tiempo en pausa sigue con lo que le faltaba', () => {
  const e = sigue(pausaPaso(plan, enPlancha, s(220), plancha.clave), plancha.clave, s(400));
  assert.equal(cuentaDe(plancha, e, s(400)).restan, 40);
});
prueba('sin pausa, repetido, o de una pausa anterior: no cambia nada', () => {
  assert.deepEqual(sigue(enSerie, '0.1.0', s(40)), enSerie);
  const pausado = pausaEntreno(plan, enSerie, s(500));
  assert.deepEqual(sigue(pausado, '0.1.0', s(330)), pausado);
});
prueba('luego de ▶, un «✓» de la tarjeta queda a su hora', () => {
  const r = aplicaAcciones(plan, { entreno: pausaEntreno(plan, enSerie, s(30)) }, [{ accion: 'seguir', clave: '0.1.0', t: s(330) }, { accion: 'serieHecha', clave: '0.1.0', t: s(350) }]);
  assert.equal(leeAvance(r.entreno).hechos['0.1.0'].t, s(350));
  assert.equal(leeAvance(r.entreno).enPausaDesde, null);
});

/* Lo mismo que manda `EntrenoDelDia`: la tarjeta con las horas de cuando se pausó. */
const con = (x) => (x.estado === 'serie' && !x.finMs ? { ...x, inicioMs: s(0) } : x);
const manda = (entreno, p) => {
  const t = tiemposAlPausar(plan, entreno, p);
  const alSeguir = p.tipo === 'descanso'
    ? tarjetaDeDescanso(plan, p, { siguiente: plan.pasos[p.i + 1], descanso: t.descanso })
    : tarjetaDeSerie(plan, p, { cuenta: t.cuenta });
  const fin = t.descanso?.fin ?? t.cuenta?.fin;
  return { clave: p.clave, enGris: tarjetaEnPausa(alSeguir, { titulo: alSeguir.titulo, detalle: `En pausa · ${alSeguir.detalle}` }, t), titulo: p.nombre ?? 'Descanso', pausadaEnMs: t.pausadaEn, inicioEntrenoMs: s(0), ...(fin ? { restaS: (fin - t.pausadaEn) / 1000 } : null), alSeguir: con(alSeguir), cola: colaDeLaTarjeta(plan, p.i, { nombre: 'Fuerza' }).map(con) };
};
const casos = {
  serie: manda(pausaEntreno(plan, enSerie, s(30)), paso('0.1.0')),
  descanso: manda(pausaDescanso(plan, enDescanso, s(80)), paso('d.0.1.0')),
  porTiempo: manda(pausaPaso(plan, enPlancha, s(220), plancha.clave), plancha),
};
// El camino completo: cada tarjeta que la página pondría, para compararla con la que pone el botón.
const todas = plan.pasos.map((p) => con(p.tipo === 'descanso' ? tarjetaDeDescanso(plan, p, { anterior: plan.pasos[p.i - 1], siguiente: plan.pasos[p.i + 1] }) : tarjetaDeSerie(plan, p, { ultimo: p.i === plan.pasos.length - 1 })));
casos.camino = { clave: '0.1.0', titulo: 'Sentadilla', pausadaEnMs: 0, inicioEntrenoMs: s(0), alSeguir: todas[0], enGris: todas[0], tarjetas: todas, cola: colaDeLaTarjeta(plan, 0, { nombre: 'Fuerza' }).map(con) };
prueba('lo que se manda lleva lo que faltaba al pausar', () => {
  assert.equal(casos.serie.restaS, undefined);
  assert.equal(casos.descanso.restaS, 70);
  assert.equal(casos.porTiempo.restaS, 40);
  assert.equal(tiemposAlPausar(plan, enSerie, paso('0.1.0')), null);
});
const raiz = path.resolve(import.meta.dirname, '..');
const lee = (x) => readFileSync(path.join(raiz, x), 'utf8');
prueba('▶ sale solo en pausa y con la clave; entrenando no hay botón de pausa', () => {
  const widget = lee('ios/App/EntrenoWidget/EntrenoWidget.swift');
  const tarjeta = widget.slice(widget.indexOf('private struct Momento'), widget.indexOf('// MARK: - La isla'));
  assert.match(tarjeta, /accion = enPausa \? "seguir" : "empezarYa"/);
  assert.match(tarjeta, /enPausa \? "seguir" : "serieHecha"/);
  assert.doesNotMatch(tarjeta, /accion: "pausa"|accion = "pausa"/);
  // En pausa, la isla sigue como siempre.
  assert.match(widget, /let deEntreno = e\.estado != nil && e\.estado != "pausa"/);
});

const hay = (() => { try { execFileSync('swiftc', ['--version'], { stdio: 'ignore' }); return process.platform === 'darwin'; } catch { return false; } })();
if (!hay) { console.log('· lo nativo: esta máquina no es una Mac con Swift; se salta'); } else {
  console.log('2. Lo nativo, con el teléfono bloqueado');
  const dir = mkdtempSync(path.join(tmpdir(), 'tarjeta-seguir-'));
  const pon = (nombre, texto) => { writeFileSync(path.join(dir, nombre), texto); return path.join(dir, nombre); };
  const falso = readFileSync(path.join(import.meta.dirname, 'tarjeta-falsa.swift'), 'utf8');
  const archivos = [
    pon('falso.swift', falso),
    pon('EntrenoLiveActivity.swift', lee('ios/App/App/EntrenoLiveActivity.swift').replace('import ActivityKit\n', '').replace('import UserNotifications\n', '').replace('import UIKit\n', '')),
    pon('main.swift', readFileSync(path.join(import.meta.dirname, 'tarjeta-seguir.swift'), 'utf8')),
  ];
  const programa = path.join(dir, 'prueba-tarjeta-seguir');
  execFileSync('swiftc', ['-swift-version', '5', '-suppress-warnings', '-target', `${process.arch === 'arm64' ? 'arm64' : 'x86_64'}-apple-macos14`, '-o', programa, ...archivos], { stdio: 'inherit' });
  execFileSync(programa, [pon('casos.json', JSON.stringify(casos))], { stdio: 'inherit' });
}
console.log(`\nprueba-tarjeta-seguir: ${n} casos de la página, todo bien.`);
