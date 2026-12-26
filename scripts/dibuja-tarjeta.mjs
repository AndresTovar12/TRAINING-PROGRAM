/* CÓMO SE VE LA TARJETA DE LA PANTALLA BLOQUEADA, sin iPhone: `node scripts/dibuja-tarjeta.mjs [carpeta]` (solo en una Mac con Swift).
   Arma cada momento con el código de la página (`lib/tarjetaEnVivo.js`), lo dibuja con el Swift de verdad (EntrenoWidget.swift) y deja un PNG con todos. Avisa si alguno pasa
   de 160 de alto o de 4 KB. No es la pantalla real: no se ve el movimiento, y el anillo que se llena con el tiempo va quieto al 40 %. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { marcaListo, pasosDeLaSesion, pausaDescanso, pausaEntreno, pausaPaso, empiezaPaso } from '../src/lib/entreno.js';
import { colaDeLaTarjeta, tarjetaDeDescanso, tarjetaDeSerie, tarjetaDeTerminado, tarjetaEnPausa, tiemposAlPausar } from '../src/lib/tarjetaEnVivo.js';

const raiz = path.resolve(import.meta.dirname, '..');
const lee = (x) => readFileSync(path.join(raiz, x), 'utf8');
const ahora = Date.now();
const kg = (valor) => ({ valor, unidad: 'kg' });
const ex = (name, o = {}) => ({ name, sets: '3', reps: '5', descanso: '90 seg', ...o });
const planDe = (...exercises) => pasosDeLaSesion({ day: 'Lun', name: 'Fuerza', cat: 'gym', exercises });
const paso = (plan, clave) => plan.pasos.find((p) => p.clave === clave);
const serie = (e, vuelta, o = {}, mas = []) => { const plan = planDe(e, ...mas); return tarjetaDeSerie(plan, paso(plan, `0.${vuelta}.0`), o); };
const descansoDe = (plan, clave, sig, o = {}, resta = 72) => {
  const p = paso(plan, clave);
  return tarjetaDeDescanso(plan, p, { anterior: plan.pasos[p.i - 1], siguiente: paso(plan, sig), kilosSiguiente: kg(20), descanso: { fin: ahora + resta * 1000, desde: ahora - 48000 }, ...o });
};
const bulgara = ex('Bulgarian Squat Jumps', { porLado: true });
const planB = planDe(bulgara, ex('Side Plank', { reps: '45 seg' }));
const inicio = { v: 1, inicio: ahora - 600_000 };
const enDescanso = marcaListo(planB, inicio, ahora - 48_000);
const pausa = (entreno, p, o) => { const t = tiemposAlPausar(planB, entreno, p); return tarjetaEnPausa(o(t), { titulo: 'x', detalle: 'En pausa' }, t); };
const plancha = planB.pasos.find((p) => p.nombre === 'Side Plank');
const superserie = planDe(ex('Goblet Squat', { sets: '4', reps: '12', set: 9 }), ex('Push Ups', { sets: '4', reps: '15', set: 9 }));
const largo = 'Incline Single Arm Dumbbell Bench Press';
const grupo = (...ejercicios) => planDe(...ejercicios.map(([n, reps], i) => ex(n, { reps, set: 5, descanso: i === ejercicios.length - 1 ? '60 seg' : undefined })));
const triserie = grupo(['Back Squat', '8-10'], ['Bulgarian Squat Jumps', '8-10'], ['Bicep Curl', '12']);
const conTiempo = grupo(['Back Squat', '8-10'], ['Side Plank', '45 seg'], ['Bicep Curl', '12']);
const conLargo = grupo(['Back Squat', '8-10'], [largo, '8-10'], ['Bicep Curl', '12'], ['Remo', '12']);

const momentos = [
  ['Una serie', serie(bulgara, 2, { kilos: kg(20) })],
  ['Con RPE y nota', serie({ ...bulgara, intensity: 'RPE 8', notes: 'Baja lento y explota hacia arriba' }, 2, { kilos: kg(20) })],
  ['Por tiempo', serie(ex('Side Plank', { reps: '45 seg' }), 2, { cuenta: { desde: ahora - 13_000, fin: ahora + 32_000 } })],
  ['Superserie', tarjetaDeSerie(superserie, paso(superserie, '0.2.0'), { kilos: kg(24) })],
  ...[['Triserie 1', '0.2.0'], ['Triserie 2', '1.2.0'], ['Triserie 3', '2.2.0'], ['Triserie, último de todos', '2.3.0']].map(([n, c], i) => [n, tarjetaDeSerie(triserie, paso(triserie, c), { ultimo: i === 3 })]),
  ['Triserie, al tocar', tarjetaDeSerie(triserie, paso(triserie, '0.2.0')), false, true],
  ['Triserie, descanso', descansoDe(triserie, 'd.2.1.0', '0.2.0', { kilosSiguiente: null })],
  ['Triserie, por tiempo', tarjetaDeSerie(conTiempo, paso(conTiempo, '1.1.0'), { cuenta: { desde: ahora - 13_000, fin: ahora + 32_000 } })],
  ['Circuito, nombre largo', tarjetaDeSerie(conLargo, paso(conLargo, '1.1.0'))],
  ['Última', serie(ex('Split Muscle Up', { reps: '3' }), 3, { ultimo: true })],
  ['Una sola serie', serie(ex('Broad Jumps', { sets: '1', reps: '10' }), 1, {})],
  ['Descanso', descansoDe(planB, 'd.0.2.0', '0.3.0')],
  ['Se acabó el descanso', descansoDe(planB, 'd.0.2.0', '0.3.0', {}, -24), true],
  ['Entreno terminado', tarjetaDeTerminado('Fuerza', { minutos: 52, series: 18, ejercicios: 9 })],
  ['Nombre muy largo', serie(ex(largo, { sets: '4', reps: '8-10', porLado: true }), 2, { kilos: kg(22.5) })],
  ['Pausa en serie', pausa(pausaEntreno(planB, inicio, ahora - 5000), paso(planB, '0.2.0'), () => tarjetaDeSerie(planB, paso(planB, '0.2.0'), { kilos: kg(20) }))],
  ['Pausa en descanso', pausa(pausaDescanso(planB, enDescanso, ahora - 1000), paso(planB, 'd.0.1.0'), (t) => tarjetaDeDescanso(planB, paso(planB, 'd.0.1.0'), { siguiente: paso(planB, '0.2.0'), descanso: t.descanso }))],
  ['Tiempo terminado', serie(ex('Side Plank', { reps: '45 seg' }), 2, { cuenta: { desde: ahora - 69_000, fin: ahora - 24_000 } }), true],
  ['Descanso, otro ejercicio largo', (() => { const p = planDe(bulgara, ex(largo, { sets: '4' })); return descansoDe(p, p.pasos[paso(p, '0.3.0').i + 1].clave, '1.1.0'); })()],
  ['Largo + RPE + nota', serie(ex(largo, { sets: '4', reps: '8-10', porLado: true, intensity: 'RPE 8', notes: 'Codos cerca del cuerpo' }), 2, { kilos: kg(22.5) })],
  ['Largo + última', serie(ex(largo, { sets: '4', reps: '8-10', porLado: true }), 4, { kilos: kg(22.5), ultimo: true })],
  ['Nueve series', serie(ex('Split Muscle Up', { sets: '9' }), 4, {})],
  ['Doce series', serie(ex('Split Muscle Up', { sets: '12' }), 4, {})],
  ['Quince series', serie(ex('Split Muscle Up', { sets: '15' }), 6, {})],
  ['Sin cantidad ni kilos', serie(ex('Movilidad', { reps: '' }), 1, {})],
  ['Varios chips', serie(ex('Press de banca', { intensity: '75%' }), 2, { conPeso: true, kilos: kg(80) })],
  ['Pausa por tiempo', pausa(pausaPaso(planB, empiezaPaso(planB, planB.pasos.slice(0, plancha.i).reduce((e, p) => marcaListo(planB, e, ahora - 300_000 + p.i * 1000, undefined, p.clave), inicio), ahora - 20_000, plancha.clave), ahora - 7000, plancha.clave), plancha, (t) => tarjetaDeSerie(planB, plancha, { cuenta: t.cuenta }))],
  ['Set con reloj', { ...tarjetaDeSerie(planB, paso(planB, '0.1.0')), ejercicio: 'AMRAP', queHacer: [], circulos: { total: 1, ahora: 1, llena: false }, siguiente: 'Abre la app para empezar', abrir: true }],
  ['Al tocar, con descanso', serie(bulgara, 2, { kilos: kg(20) }), false, true],
  ['Al tocar, sin descanso', { ...serie(bulgara, 2, { kilos: kg(20) }), despues: 'serie' }, false, true],
  ['Final de la cola', colaDeLaTarjeta(planB, planB.pasos.length - 1, { hechas: 5 }).at(-1)],
];

const dir = mkdtempSync(path.join(tmpdir(), 'dibuja-tarjeta-'));
const salida = path.resolve(process.argv[2] ?? dir);
mkdirSync(salida, { recursive: true });
const pon = (nombre, texto) => { writeFileSync(path.join(dir, nombre), texto); return path.join(dir, nombre); };
let widget = lee('ios/App/EntrenoWidget/EntrenoWidget.swift');
widget = `import SwiftUI\nimport AppKit\nimport AppIntents\nimport _AppIntents_SwiftUI\nvar tocado = false\n${widget.slice(widget.indexOf('private func color(_ tipo'), widget.indexOf('\nstruct EntrenoLiveActivity: Widget'))}`
  .replaceAll('UIFont', 'NSFont').replace(/min\(UIScreen[^)]*\) - 32/, '361').replace('private struct VistaBloqueada', 'struct VistaBloqueada')
  .replace('Toggle(isOn: false', 'Toggle(isOn: tocado')
  .replace(/ProgressView\(timerInterval: r.*?\.tint\(\.white\)/, 'Circle().inset(by: fila.grueso / 2).trim(from: r.lowerBound < r.upperBound ? 0 : 1, to: 0.4).stroke(.white, lineWidth: fila.grueso).rotationEffect(.degrees(-90))');
const dibujo = `import SwiftUI
import AppKit
struct Caso: Decodable { var titulo: String; var estado: EntrenoAtributos.ContentState; var vieja: Bool; var tocado: Bool }
@MainActor func dibuja() throws {
    let casos = try JSONDecoder().decode([Caso].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
    var fotos: [(String, NSImage)] = []
    for c in casos {
        tocado = c.tocado
        let r = ImageRenderer(content: VistaBloqueada(estado: c.estado, nombre: "Fuerza", vieja: c.vieja).frame(width: 361).clipShape(RoundedRectangle(cornerRadius: 24)))
        r.scale = 2
        guard let i = r.nsImage else { print("SIN DIBUJO \\(c.titulo)"); exit(1) }
        if i.size.height > 160 { print("MUY ALTA \\(c.titulo): \\(i.size.height)"); exit(1) }
        print("\\(Int(i.size.height)) \\(c.titulo)")
        fotos.append((c.titulo, i))
    }
    let hoja = VStack(alignment: .leading, spacing: 16) {
        ForEach(0..<((fotos.count + 2) / 3), id: \\.self) { f in
            HStack(alignment: .top, spacing: 20) { ForEach(Array(fotos[(f * 3)..<min(fotos.count, f * 3 + 3)].enumerated()), id: \\.offset) { _, x in
                VStack(alignment: .leading, spacing: 4) { Text(x.0).font(.system(size: 15, weight: .bold)).foregroundColor(.black); Image(nsImage: x.1) }.frame(width: 361, alignment: .leading)
            } }
        }
    }.padding(20).background(Color(white: 0.92))
    let r = ImageRenderer(content: hoja)
    r.scale = 1.5
    let png = NSBitmapImageRep(data: r.nsImage!.tiffRepresentation!)!.representation(using: .png, properties: [:])!
    try png.write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
}
try await MainActor.run { try dibuja() }
`;
const casos = momentos.map(([titulo, estado, vieja = false, tocado = false]) => ({ titulo, estado, vieja, tocado }));
for (const c of casos) { const n = Buffer.byteLength(JSON.stringify(c.estado)); if (n > 3500) throw new Error(`${c.titulo}: ${n} bytes`); }
const programa = path.join(dir, 'dibuja');
execFileSync('swiftc', ['-swift-version', '5', '-suppress-warnings', '-target', `${process.arch === 'arm64' ? 'arm64' : 'x86_64'}-apple-macos14`, '-o', programa,
  pon('falso.swift', lee('scripts/tarjeta-falsa.swift')), pon('datos.swift', lee('ios/App/App/EntrenoLiveActivity.swift').replace(/import (ActivityKit|UserNotifications)\n/g, '')), pon('widget.swift', widget), pon('main.swift', dibujo)], { stdio: 'inherit' });
execFileSync(programa, [pon('casos.json', JSON.stringify(casos)), path.join(salida, 'tarjetas.png')], { stdio: 'inherit' });
console.log(path.join(salida, 'tarjetas.png'));
