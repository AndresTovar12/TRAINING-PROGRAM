/* El reloj sigue solo sin el iPhone (12 dic 2026): `node scripts/prueba-reloj-sigue-solo.mjs`.
   Compila con Swift el código de verdad del reloj que no necesita watchOS (`EntrenoDelReloj.swift` y `PlanDelReloj.swift`, sin sus colores) y corre
   `scripts/reloj-sigue-solo.swift`: los 15 s DESPIERTO antes de seguir solo, y cómo avanza con lo que se marca en el iPhone cuando vuelve.
   Las pantallas y Salud solo se prueban en un reloj real. */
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
const lee = (n) => readFileSync(path.join(raiz, 'ios/App/TrainingLabWatch', n), 'utf8');
const plan = lee('PlanDelReloj.swift');
const corte = plan.indexOf('extension Color {');
if (corte < 0) { console.error('✗ PlanDelReloj.swift cambió: no se encontró «extension Color»'); process.exit(1); }
// El modelo no se puede compilar aquí: al menos, que use estas dos piezas.
const modelo = lee('ModeloDelEntreno.swift');
for (const [que, re] of [['los 15 s (CuentaSinIphone)', /sinIphone\.revisa\(sinIphone: activo && entreno == nil && !telefonoCerca/], ['las reps y los kilos en cada toque', /mandaToque\(toqueDeLaMarca\(marca,/], ['lo que marca el iPhone', /avanceConElIphone\(e, sesion: datos\["sesion"\] as\? String/]]) {
  if (!re.test(modelo)) { console.error(`✗ ModeloDelEntreno.swift ya no usa ${que}`); process.exit(1); }
}

const dir = mkdtempSync(path.join(tmpdir(), 'reloj-solo-'));
const archivos = {
  'EntrenoDelReloj.swift': lee('EntrenoDelReloj.swift'),
  'PlanDelReloj.swift': plan.slice(0, corte).replace('import SwiftUI\n', ''),
  'main.swift': readFileSync(path.join(import.meta.dirname, 'reloj-sigue-solo.swift'), 'utf8'),
};
Object.entries(archivos).forEach(([n, texto]) => writeFileSync(path.join(dir, n), texto));
execFileSync('swiftc', ['-o', path.join(dir, 'prueba'), ...Object.keys(archivos).map((n) => path.join(dir, n))], { stdio: 'inherit' });
execFileSync(path.join(dir, 'prueba'), { stdio: 'inherit' });
console.log('\nprueba-reloj-sigue-solo: todo bien.');
