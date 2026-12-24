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

/* ---- Ajustes del 22 dic 2026 ---- */
// Un link con `?empezar=1` no da de alta: solo si en este navegador se tocó «Empezar gratis» de ESE plan.
{
  const guardado = new Map();
  globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) };
  const fuente = lee('src/lib/tiendaApi.js');
  const desde = fuente.indexOf("const LLAVE_PENDIENTE");
  const trozo = fuente.slice(desde, fuente.indexOf('\n}\n', fuente.indexOf('export function olvidaPlanPorEmpezar')) + 3);
  const carga = () => import(`data:text/javascript,${encodeURIComponent(`${trozo}\n// ${Math.random()}`)}`); // otra carga = la página recargada
  const a = await carga();
  assert.equal(a.tocoEmpezar('laura', 'fuerza'), false, 'nadie lo ha tocado');
  a.guardaPlanPorEmpezar('laura', 'fuerza');
  assert.equal(a.tocoEmpezar('Laura', 'fuerza'), true);
  assert.equal(a.tocoEmpezar('laura', 'otro'), false, 'solo ese plan');
  const b = await carga();
  assert.equal(b.tocoEmpezar('laura', 'fuerza'), true, 'volvió de Apple o Google: continúa');
  b.yaEmpezo();
  assert.equal(b.tocoEmpezar('laura', 'fuerza'), true, 'sigue «¿Cuándo empiezas?» en la misma página');
  assert.equal((await carga()).tocoEmpezar('laura', 'fuerza'), false, 'después, el link ya no vale');
  b.guardaPlanPorEmpezar('laura', 'fuerza');
  b.olvidaPlanPorEmpezar();
  assert.equal(b.tocoEmpezar('laura', 'fuerza'), false, '«Volver» lo olvida');
}
// «¿Cuándo empiezas?» siempre se puede cerrar y reintentar.
const cuando = lee('src/features/tienda/CuandoEmpiezas.jsx');
for (const t of ['No se pudo cargar tu plan', 'Revisa tu conexión a internet e inténtalo de nuevo.', 'Reintentar']) assert.ok(cuando.includes(t), t);
for (const f of ['src/features/explorar/Explorar.jsx', 'src/features/tienda/EmpezarGratis.jsx', 'src/features/tienda/CompraLista.jsx']) assert.match(lee(f), /<CuandoEmpiezas .*alCerrar=/, `${f}: con salida`);
// La base: el atleta quitado, los usuarios «zz_» y lo que solo ve el dueño.
const ajustes = lee('docs/sql/2026-12-22-ajustes-version-1.sql');
assert.match(ajustes, /Este plan no está disponible para tu cuenta\./);
assert.match(ajustes, /Solo el administrador puede ver esto/);
assert.match(ajustes, /profiles_usuario_de_prueba before insert or update on public\.profiles/);
assert.doesNotMatch(ajustes, /^\s*drop /mi, 'en la base solo se agrega');

/* ---- Eliminar y recuperar atletas (24 dic 2026) ---- */
{
  const panel = lee('src/features/admin/AthletesPanel.jsx');
  for (const t of ['Eliminar de mis atletas', 'Perderá el acceso a tus planes y dejará de aparecer en tu lista. Su cuenta y su historial se conservan.', 'titulo="Eliminados"', "texto: 'Deshacer'", 'fue eliminado de ', 'volvió a ']) assert.ok(panel.includes(t), t);
  assert.doesNotMatch(panel, /Quitar de mi lista|Sí, quitarlo/);
  const eliminar = lee('docs/sql/2026-12-24-eliminar-y-recuperar-atletas.sql');
  assert.equal(eliminar.match(/No puedes unirte con este código\. Solicita una invitación a tu entrenador\./g).length >= 2, true, 'el código, en la app y en la cuenta nueva');
  assert.doesNotMatch(eliminar, /^\s*(drop (table|function|column)|delete from (auth|public\.(profiles|plans|compras)))/mi, 'en la base solo se agrega y no se borra a nadie');
  // Los nombres que usan las apps ya instaladas y el conector no cambian.
  assert.match(lee('supabase/functions/mcp/coach.ts'), /'quitar_atleta_de_mi_lista'/);
  // Ajustes: el puesto, el aviso al atleta (no en un «Deshacer») y «Deshacer» contra la lista de la que salió.
  const ajustes = lee('docs/sql/2026-12-24-ajustes-eliminar-y-recuperar.sql');
  assert.match(ajustes, /add column if not exists puesto text/);
  assert.match(ajustes, /te agregó de nuevo a sus atletas\./);
  assert.match(ajustes, /now\(\) - q\.quitado_en > interval '1 minute'/);
  assert.doesNotMatch(ajustes, /^\s*(drop |delete from (auth|public\.(profiles|plans|compras)))/mi, 'solo agrega');
  assert.match(panel, /onQuitado\?\.\(athlete, fila\?\.quitado_de\)/);
  assert.match(panel, /\}, \[eliminadosDe, recarga\]\);/, '«Eliminados» se vuelve a pedir al entrar o salir de ver a un coach');
  const invita = lee('supabase/functions/activar-invitacion/index.ts');
  assert.ok(invita.indexOf("status: 'archived'") > 0 && invita.indexOf("status: 'archived'") < invita.indexOf("['plans', 'user_id']"), 'la invitación archiva el plan de antes ANTES de pasar el nuevo');
  // El aviso pasajero se pone arriba de la barra de abajo, no encima.
  assert.match(lee('src/components/AvisoPasajero.jsx'), /altoDeLaBarraALaVista/);
}

console.log('Versión 1: bien');
