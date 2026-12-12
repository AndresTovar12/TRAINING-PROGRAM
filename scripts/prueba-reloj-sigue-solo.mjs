/* El reloj sigue solo tras 15 s DESPIERTO sin el iPhone (12 dic 2026): `node scripts/prueba-reloj-sigue-solo.mjs`.
   Saca `CuentaSinIphone` de `EntrenoDelReloj.swift` tal cual y la compila con Swift (el resto del reloj necesita watchOS y aquí no se puede). */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const hay = (() => { try { execFileSync('swiftc', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
if (!hay) {
  if (process.env.CI) { console.error('✗ reloj sigue solo: no hay Swift en esta máquina (en la nube es obligatorio)'); process.exit(1); }
  console.log('· reloj sigue solo: no hay Swift en esta máquina; se salta (corre en la nube)');
  process.exit(0);
}
const raiz = path.resolve(import.meta.dirname, '..');
const fuente = readFileSync(path.join(raiz, 'ios/App/TrainingLabWatch/EntrenoDelReloj.swift'), 'utf8');
const pedazo = /struct CuentaSinIphone \{[\s\S]*?\n\}\n\/\/ fin de CuentaSinIphone/.exec(fuente)?.[0];
if (!pedazo) { console.error('✗ no se encontró CuentaSinIphone en EntrenoDelReloj.swift'); process.exit(1); }
// El modelo debe usar esta cuenta, y no una hora suelta como antes.
const modelo = readFileSync(path.join(raiz, 'ios/App/TrainingLabWatch/ModeloDelEntreno.swift'), 'utf8');
if (!/sinIphone\.revisa\(sinIphone: activo && entreno == nil && !telefonoCerca/.test(modelo)) { console.error('✗ ModeloDelEntreno.swift no usa CuentaSinIphone'); process.exit(1); }

const dir = mkdtempSync(path.join(tmpdir(), 'reloj-solo-'));
writeFileSync(path.join(dir, 'main.swift'), `import Foundation
${pedazo}

let cero = Date(timeIntervalSince1970: 1_797_000_000)
var fallas = 0
// \`pasos\`: (segundo, ¿sin el iPhone?). Devuelve el segundo en que sigue solo, o nil.
func sigue(_ pasos: [(Double, Bool)]) -> Double? {
    var c = CuentaSinIphone()
    for (s, sin) in pasos where c.revisa(sinIphone: sin, ahora: cero.addingTimeInterval(s)) { return s }
    return nil
}
func cada(_ de: Int, _ a: Int, _ sin: Bool = true) -> [(Double, Bool)] { (de...a).map { (Double($0), sin) } }
func prueba(_ nombre: String, _ es: Double?, _ debe: Double?) {
    if es == debe { print("  ✓ \\(nombre)") } else { fallas += 1; print("  ✗ \\(nombre): \\(String(describing: es)), debía ser \\(String(describing: debe))") }
}
prueba("despierto y sin el iPhone: sigue solo a los 15 s", sigue(cada(0, 30)), 15)
prueba("el iPhone vuelve a los 10 s y se va otra vez: cuenta desde cero", sigue(cada(0, 10) + [(11, false)] + cada(12, 40)), 27)
prueba("dormido 60 s: al despertar no sigue solo; hacen falta 15 s despierto", sigue(cada(0, 5) + cada(65, 90)), 80)
prueba("despierta con el iPhone al lado (tarda 3 s en verse): nunca sigue solo", sigue(cada(0, 5) + cada(65, 68) + cada(69, 120, false)), nil)
prueba("se despierta a ratos, cada 10 s: nunca junta 15 s despierto", sigue(stride(from: 0.0, through: 300, by: 10).map { ($0, true) }), nil)
prueba("revisiones de 2 a 3 s (reloj ocupado): siguen siendo despierto", sigue(stride(from: 0.0, through: 60, by: 3).map { ($0, true) }), 15)
prueba("la hora del reloj cambia hacia atrás: empieza de nuevo", sigue(cada(100, 110) + cada(50, 90)), 65)
exit(fallas == 0 ? 0 : 1)
`);
execFileSync('swiftc', ['-o', path.join(dir, 'prueba'), path.join(dir, 'main.swift')], { stdio: 'inherit' });
execFileSync(path.join(dir, 'prueba'), { stdio: 'inherit' });
console.log('\nprueba-reloj-sigue-solo: todo bien.');
