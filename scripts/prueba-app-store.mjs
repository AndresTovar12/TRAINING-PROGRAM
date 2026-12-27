/* CAMBIOS PARA LA APP STORE (26 dic 2026; `docs/app-store.md`): los textos legales, los tres puntos, la edad y la pantalla antes de Salud. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOCUMENTOS, cuerpoDelDocumento, documentoDeLaLiga, textoParaLasApps } from '../src/lib/documentosLegales.js';

const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`✓ ${nombre}`); };

prueba('los dos documentos se encuentran y traen lo nuevo', () => {
  for (const { archivo } of Object.values(DOCUMENTOS)) {
    const html = lee(`public${archivo}`);
    assert.equal(html.split('<main data-legal>').length, 2, archivo);
    assert.match(html, /26 de diciembre de 2026/);
    assert.doesNotMatch(html, /En corto/);
    // Cada liga de adentro es el otro documento o un correo: nada se sale de la app.
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    for (const [, href] of main.matchAll(/href="([^"]+)"/g)) assert.ok(href.startsWith('mailto:') || documentoDeLaLiga(href), href);
  }
  const p = lee('public/privacidad/index.html');
  for (const t of ['Resumen:', '12 meses', 'Perfiles bloqueados', 'fecha de nacimiento al crear la cuenta', 'Inicio de sesión con Apple']) assert.ok(p.includes(t), t);
});

prueba('en las apps los textos no hablan de pagos y los puntos van seguidos; en la web sí están', () => {
  for (const { archivo } of Object.values(DOCUMENTOS)) {
    const web = lee(`public${archivo}`);
    const app = textoParaLasApps(web);
    assert.match(web, /Stripe/);
    assert.doesNotMatch(app, /stripe|compra|cobr|pago|suscrip|reembols|comisi[oó]n|precio|solo-web/i, archivo);
    const puntos = [...app.matchAll(/<h2>(\d+)\. /g)].map((m) => Number(m[1]));
    assert.deepEqual(puntos, puntos.map((_, i) => i + 1));
    assert.ok(app.includes('<main data-legal>') && app.includes('</html>'));
  }
});

prueba('la lista de datos para Apple va en el iPhone, el reloj y la pantalla bloqueada', () => {
  const lista = (d) => [...lee(`ios/App/${d}/PrivacyInfo.xcprivacy`).matchAll(/<string>NSPrivacyCollectedDataType(?!Purpose)(\w+)</g)].map((m) => m[1]);
  const iphone = lista('App');
  for (const x of ['EmailAddress', 'Name', 'UserID', 'DeviceID', 'Health', 'Fitness', 'PreciseLocation', 'PhotosorVideos', 'AudioData', 'OtherUserContent', 'CrashData', 'OtherDiagnosticData', 'OtherDataTypes']) assert.ok(iphone.includes(x), x);
  assert.deepEqual(lista('TrainingLabWatch'), ['Health', 'Fitness', 'PreciseLocation']);
  assert.deepEqual(lista('EntrenoWidget'), []);
  assert.equal(lee('ios/ci/agrega_extensiones.rb').split("new_file('PrivacyInfo.xcprivacy')").length, 3);
});

prueba('una página que no es un documento no se pinta', () => {
  assert.equal(cuerpoDelDocumento('<div id="root">', () => ({ querySelector: () => null })), null);
  assert.equal(documentoDeLaLiga('/terminos/'), 'terminos');
  assert.equal(documentoDeLaLiga('/privacidad'), 'privacidad');
  for (const x of ['https://otra.com/terminos/', '/mi-perfil', '', null]) assert.equal(documentoDeLaLiga(x), null);
});

prueba('la línea legal está en toda pantalla donde se crea una cuenta', () => {
  for (const f of ['auth/Puerta', 'tienda/EmpezarGratis', 'tienda/CompraLista', 'inicio/Inicio']) assert.ok(lee(`src/features/${f}.jsx`).includes('<LineaLegal'), f);
  // Quien use los botones de Apple o Google para crear una cuenta tiene que llevarla.
  assert.ok(lee('src/features/profile/ProfileScreen.jsx').includes('Política de privacidad'));
});

prueba('los tres puntos: solo dentro de la app, en vez del Reportar del final', () => {
  const coach = lee('src/features/tienda/PaginaDelCoach.jsx'); const plan = lee('src/features/tienda/PaginaDelPlan.jsx');
  assert.match(coach, /\{enLaApp && <MasOpciones /);
  assert.match(plan, /\{enLaApp && !propia && <MasOpciones /);
  for (const t of [coach, plan]) assert.ok(!t.includes('<Reportar '));
  const m = lee('src/features/tienda/MasOpciones.jsx');
  for (const t of ['Más opciones', 'Reportar perfil', 'Bloquear perfil', 'Reportar plan', 'Perfil bloqueado', 'Reporte enviado']) assert.ok(m.includes(t), t);
});

prueba('el bloqueo se filtra en el servidor y nadie puede leer quién bloqueó', () => {
  const sql = lee('docs/sql/2026-12-26-app-store.sql');
  assert.match(sql, /revoke all on public\.perfiles_bloqueados from public, anon, authenticated/);
  assert.match(sql, /'public\.explorar_vitrina\(boolean\)', 'public\.explorar_publico\(\)'/);
});

prueba('la fecha de nacimiento va antes de la cuenta en todos los caminos', () => {
  const i = lee('src/features/inicio/Inicio.jsx');
  for (const [, pasos] of i.matchAll(/return \[([^\]]*'cuenta'[^\]]*'verifica')\]/g)) assert.ok(pasos.includes("'nacimiento'") && pasos.indexOf("'nacimiento'") < pasos.indexOf("'cuenta'"), pasos);
  assert.equal([...i.matchAll(/fechaNacimiento: nac/g)].length, 2); // usuario y contraseña, e invitación
  assert.ok(!/fecha_nacimiento: nac \|\| null/.test(i)); // «Sobre ti» ya no la toca
  const app = lee('src/App.jsx');
  assert.ok(app.indexOf('modo="edad"') > 0 && app.indexOf('modo="edad"') < app.indexOf('<ReclamaInvitacion'), 'antes de quedarse con un coach');
  for (const f of ['signup', 'activar-invitacion', 'compra-lista']) assert.ok(lee(`supabase/functions/${f}/index.ts`).includes('revisaFecha('), f);
});

prueba('antes del permiso de Salud: nada de qué tocar ni «Ahora no»', () => {
  const c = lee('src/features/reloj/ConectaReloj.jsx');
  const cuerpo = c.slice(c.indexOf('export function CuerpoDeConectar'), c.indexOf('const espera ='));
  assert.ok(cuerpo.includes('Datos visibles para tu coach'));
  assert.doesNotMatch(cuerpo, /Activar todas|Permitir/);
  const intro = c.slice(c.indexOf("if (paso === 'intro'"), c.indexOf("} else if (paso === 'buscando' && enInicio)"));
  assert.ok(intro.includes("'Continuar'") && !intro.includes('Ahora no'));
  assert.ok(!lee('src/features/inicio/Inicio.jsx').includes('>Ahora no<'));
});

prueba('la IA del coach: apagada, con el texto aprobado, después del permiso del iPhone y en Mi perfil, y en la política', () => {
  const a = lee('src/features/ia/AccesoIA.jsx');
  assert.ok(a.includes("'Acceso con inteligencia artificial'") && a.includes("'Tu coach podrá consultar tus datos de salud y entrenos con su asistente de IA.'"));
  assert.ok(a.includes('Más información') && a.includes('<DocumentoLegal cual="privacidad" parte="ia-del-coach"') && a.includes('>No permitir<') && a.includes('>Permitir<'));
  const c = lee('src/features/reloj/ConectaReloj.jsx');
  assert.ok(c.includes('<PreguntaAccesoIA alContestar={contesta} />'));
  // En los dos caminos, después de pedir el permiso y de guardar la conexión.
  for (const camino of [c.slice(c.indexOf('async function revisaEnInicio'), c.indexOf('function cayo')), c.slice(c.indexOf('async function revisa({'), c.indexOf('const arrancado'))]) {
    const [pide, conecta, pregunta] = ['await pideSalud()', 'await conectaEnLaCuenta()', 'await preguntaPorLaIA()'].map((t) => camino.indexOf(t));
    assert.ok(pide > 0 && conecta > pide && pregunta > conecta);
  }
  assert.ok(lee('src/features/ia/ConectarIA.jsx').includes('{esAtleta && <AccesoIAEnPerfil />}'));
  assert.ok(lee('public/privacidad/index.html').includes('<li id="ia-del-coach"><strong>Inteligencia artificial utilizada por tu coach:'));
  assert.ok(lee('public/privacidad/index.html').includes('estos asistentes para leer y responder los mensajes'));
  const sql = lee('docs/sql/2026-12-27-acceso-ia.sql');
  assert.match(sql, /activo boolean not null default false/);
  assert.match(sql, /revoke all on public\.accesos_ia from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.con_acceso_ia\(uuid\[\]\) to service_role;/);
});

console.log(`\n${n} pruebas de la App Store: bien`);
