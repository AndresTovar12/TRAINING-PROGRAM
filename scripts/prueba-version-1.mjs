/* VERSIÓN 1, TODO GRATIS (21 dic 2026): lo que no se puede deshacer sin querer. Las dos apps se arman sin cobros, no leen la «Etapa» y no compilan la compra con Apple.
   Lo que hace la base se prueba con SQL (ver `docs/version-1-todo-gratis.md`); lo armado, con `scripts/revisa-sin-cobros.mjs` en los dos workflows. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

for (const w of ['ios-tl-pruebas', 'ios-testflight']) {
  const y = lee(`.github/workflows/${w}.yml`);
  assert.match(y, /^ {6}VITE_SIN_COBROS: '1'$/m, `${w}: se arma sin cobros`);
  assert.match(y, /npm run build && node scripts\/revisa-sin-cobros\.mjs dist/, `${w}: revisa la página armada`);
  const candado = y.indexOf('Candado - sin cobros');
  assert.ok(candado > 0 && candado < y.indexOf('- name: Subir a TestFlight'), `${w}: el candado va antes de subir`);
}
assert.doesNotMatch(lee('.github/workflows/ci.yml'), /VITE_SIN_COBROS/, 'la web se arma con sus cobros');

// La compra con Apple sigue en el repositorio, pero ni se compila ni se registra.
assert.ok(existsSync(new URL('../ios/App/App/CompraApplePlugin.swift', import.meta.url)));
const sinComentarios = (t, marca) => t.split('\n').filter((l) => !l.trim().startsWith(marca)).join('\n');
assert.doesNotMatch(sinComentarios(lee('ios/ci/agrega_extensiones.rb'), '#'), /CompraApple/);
assert.doesNotMatch(sinComentarios(lee('ios/App/App/MainViewController.swift'), '//'), /CompraApple/);
assert.doesNotMatch(lee('ios/App/App.xcodeproj/project.pbxproj'), /CompraApple|StoreKit/);

// Cada archivo que se queda fuera existe (si alguien lo mueve, la lista ya no lo sacaría).
const lista = lee('vite.config.js').match(/const FUERA_DE_LAS_APPS = \{([\s\S]*?)\n\}/)[1];
const fuera = [...lista.matchAll(/^ {2}'([^']+)':/gm)].map((m) => m[1]);
assert.ok(fuera.length >= 14, 'la lista de lo que se queda fuera');
for (const f of fuera) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `ya no existe ${f}`);
for (const f of ['tienda/Pago', 'tienda/CompraLista', 'profile/MisCobros', 'profile/PagosDelAtleta', 'admin/Monetizacion']) assert.ok(fuera.includes(`src/features/${f}.jsx`), `${f} se queda fuera de las apps`);

// En la app la etapa no se pregunta: ni armada sin cobros ni corriendo dentro del iPhone.
assert.match(lee('src/lib/etapa.js'), /__SIN_COBROS__ \|\| enLaApp\(\)/);

// El servidor: sin la etapa, o en «Todo gratis», no se cobra; en «Probar», entre zz_ y con llaves de prueba.
const comprar = lee('supabase/functions/comprar/index.ts');
assert.match(comprar, /if \(ajuste\?\.valor !== 'abierto' && !probando\) return cerrada\(\)/);
assert.match(comprar, /if \(probando && \(!uid \|\| !dePrueba\(usuario\) \|\| !\/\^\(sk\|rk\)_test_\/\.test\(clave\)\)\) return cerrada\(\)/);
assert.match(comprar, /if \(probando && !dePrueba\(comprador\.username\)\) return cerrada\(\)/);
assert.match(comprar, /if \(plan\.gratis\) return/);

// La tarjetita de la liga (WhatsApp, Instagram) lee lo mismo que la página: sin cobros abiertos no dice precios.
const tarjetita = lee('cloudflare/worker-app.js');
assert.match(tarjetita, /'plan_vitrina' : 'perfil_vitrina'/);
assert.doesNotMatch(tarjetita, /plan_publico|perfil_publico/);

console.log('Versión 1: bien');
