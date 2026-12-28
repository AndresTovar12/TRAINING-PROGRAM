/* LOS RECORRIDOS, DE PUNTA A PUNTA (27 dic 2026, docs/recorridos.md): la app de verdad en WebKit con un Supabase en memoria. Los textos, a quién le salen y las cuentas de la
   tarjeta se prueban sin navegador en `prueba-recorridos.mjs`.

   coach    una coach nueva: Inicio, Tu cuenta, Ficha, Entrenos y métricas, Ejercicios, Mis planes, los editores y Vitrina. Cada uno sale una vez y no se repite en otro aparato.
   atleta   un atleta nuevo con plan: Inicio, Tu cuenta, Tu primer plan (a la siguiente vez), Tu primer entreno (el tiempo espera), Tu primera carrera, 1RM y sus métricas.
   antes    cuentas de antes: ninguno solo, salvo «Tu cuenta» al coach y el Inicio del atleta al entrar a modo atleta. Con el interruptor apagado, ninguno. Desde la lista, sí.
   editores los cinco de los editores, pedidos desde Mi perfil → Recorridos.
   chico, grande, compu, letra   los tamaños: iPhone chico y grande, computadora y letra grande.

   En CADA paso se revisa que la tarjeta quepa entera, no tape el botón y diga lo del registro.
   Uso: node scripts/prueba-recorridos-en-pantalla.mjs [coach|editores|atleta|antes|chico|grande|compu|letra]   (CAPTURAS=/ruta, PUERTO=5198) */
import assert from 'node:assert/strict';
import { appEnWebkit, boton, direccionDeSupabase, espera, texto } from './falsos/app-en-webkit.mjs';
import { baseEnMemoria } from './falsos/base-en-memoria.mjs';
import { pasosDe } from '../src/lib/recorridos.js';

const PUERTO = Number(process.env.PUERTO || 5198);
const CAPTURAS = process.env.CAPTURAS || '/tmp/prueba-recorridos';
const CUAL = process.argv[2] ?? null;
const SUPABASE = direccionDeSupabase();
const DUENO = '00000000-0000-4000-8000-0000000000d0';
const NUEVA = '00000000-0000-4000-8000-0000000000c1'; // coach creada con esta versión
const VIEJO = '00000000-0000-4000-8000-0000000000c2'; // coach de antes
const ANA = '00000000-0000-4000-8000-0000000000a1'; // atleta nueva, con plan
const BETO = '00000000-0000-4000-8000-0000000000a2'; // atleta de antes, sin plan
const LUZ = '00000000-0000-4000-8000-0000000000a3'; // atleta nueva, sin plan ni coach
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const ej = (name, sets, reps) => ({ name, sets, reps });
const dias = (nombre) => DIAS.map((day) => ({ day, name: nombre, cat: 'gym', exercises: [ej('Sentadilla', '3', '5'), ej('Remo', '2', '8')] }));
const perfil = (id, full_name, mas = {}) => ({
  id, username: full_name.toLowerCase(), full_name, role: 'user', coach_id: null, is_active: true, perfil_completo: true, inicio_paso: null, unidad_peso: 'kg', genero: null, is_owner: false,
  avatar_url: null, created_at: '2026-12-30T00:00:00Z', profesion: null, disciplinas: [], repertorio_base: true, ...mas,
});
const programa = (nombre) => ({ kind: 'periodized', estructura: 'semanas', phases: [{ id: 'g1', name: 'Base', weekData: [{ num: 1, days: dias(nombre) }, { num: 2, days: dias(nombre) }] }] });
const HOY = new Date().toISOString();
const MANANA = '2027-01-02T12:00:00Z';
function nueva() {
  const base = baseEnMemoria({
    url: SUPABASE, origen: `http://localhost:${PUERTO}`,
    cuentas: { [NUEVA]: { nombre: 'carla', creada: MANANA }, [VIEJO]: 'diego', [ANA]: { nombre: 'ana', creada: MANANA }, [BETO]: 'beto', [LUZ]: { nombre: 'luz', creada: MANANA } },
    tablas: {
      profiles: [
        perfil(DUENO, 'Training', { role: 'admin', is_owner: true }),
        perfil(NUEVA, 'Carla', { role: 'admin', profesion: 'coach', codigo_coach: 'carla' }),
        perfil(VIEJO, 'Diego', { role: 'admin', profesion: 'coach', codigo_coach: 'diego' }),
        perfil(ANA, 'Ana', { coach_id: NUEVA }), perfil(BETO, 'Beto', { coach_id: VIEJO }), perfil(LUZ, 'Luz'),
      ],
      plans: [{ id: 'plan-ana', user_id: ANA, profesional_id: null, status: 'active', title: 'Plan de Ana', created_at: HOY, updated_at: HOY, created_by: NUEVA, data: programa('Día de Ana') }],
      programas_guardados: [NUEVA, VIEJO].map((c, i) => ({ id: `prog-${i}`, name: 'Fuerza base', created_by: c, descripcion: null, origen: null, carpeta_id: null, resumen: { fases: 1, semanas: 2, dias: 7 }, data: programa('Fuerza'), created_at: HOY, updated_at: HOY })),
      routine_templates: [NUEVA, VIEJO].map((c, i) => ({ id: `work-${i}`, kind: 'day', name: 'Pierna rápida', created_by: c, descripcion: null, origen: null, carpeta_id: null, demo: false, resumen: { sesiones: 1, ejercicios: 2 }, data: dias('Pierna rápida')[0], created_at: HOY, updated_at: HOY })),
    },
    ve: { profiles: (f, uid) => f.id === uid || f.coach_id === uid || f.is_owner || f.id === base.tablas.profiles.find((x) => x.id === uid)?.coach_id },
    funciones: {
      master_id: () => DUENO,
      lugares_de: () => ({ usados: 1, limite: 5, libres: 4, ilimitado: false }),
      estado_resumido: ({ p_atletas }) => p_atletas.map((id) => ({ user_id: id, puntero: base.estados[id]?.['wr:cursor'] ?? null, hechas: [], dolor: {} })),
    },
  });
  return base;
}

const app = await appEnWebkit({ puerto: PUERTO, capturas: CAPTURAS, base: nueva });
const { abre, sale, foto, errores } = app;
let pasos = 0;
const paso = (t) => { pasos += 1; console.log(`  ✓ ${t}`); };

/** Lo que se ve del recorrido: el título, el texto, la tarjeta y el foco. `null` si no hay. */
const mira = (p) => p.evaluate(() => {
  const raiz = document.querySelector('[data-recorrido-guiado]');
  const foco = raiz?.querySelector('[data-toca-la-pieza]');
  if (!raiz || !foco || raiz.hasAttribute('data-oculto')) return null;
  const caja = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, d: r.right, b: r.bottom }; };
  const cuerpo = raiz.querySelector('.rg-cuerpo');
  return {
    titulo: raiz.querySelector('h2').textContent, texto: raiz.querySelector('#recorrido-texto').textContent, boton: raiz.querySelector('.rg-sigue').textContent,
    tarjeta: caja(cuerpo), foco: caja(foco), dibujo: !!raiz.querySelector('.rg-dibujo'), w: innerWidth, h: innerHeight,
  };
});
const quieto = async (p, distinto = null) => {
  let antes = '';
  for (let i = 0; i < 60; i += 1) {
    const v = await mira(p);
    const firma = JSON.stringify(v);
    if (v && v.titulo !== distinto && firma === antes) return v;
    antes = firma;
    await espera(120);
  }
  return null;
};
const esperaRecorrido = async (p, ms = 14000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { if (await mira(p)) return true; await espera(150); }
  return false;
};
const noSale = async (p, que, ms = 3500) => {
  if (await esperaRecorrido(p, ms)) { const v = await mira(p); await foto(p, 'SOBRA'); throw new Error(`${que}: no debía salir ninguno y salió «${v?.titulo}»`); }
};
/** Recorre uno hasta el final y revisa cada paso. `ctx`: el contexto del registro. `falta`: los títulos que en esta pantalla no aplican. */
async function recorre(p, id, ctx = {}, { falta = [], fotos = false, cierra = false, nombre = id } = {}) {
  if (!(await esperaRecorrido(p))) { await foto(p, `FALTA-${nombre}`); throw new Error(`No salió el recorrido ${id}. Decía: ${(await texto(p)).replace(/\s+/g, ' ').slice(0, 300)}`); }
  const esperados = pasosDe(id, { unidad: 'kg', ...ctx }).filter((x) => !falta.includes(x.titulo));
  let anterior = null;
  for (let i = 0; i < esperados.length; i += 1) {
    const v = await quieto(p, anterior);
    if (!v) { await foto(p, `FALLA-${nombre}`); throw new Error(`${id}: no llegó al paso ${i + 1} (${esperados[i].titulo})`); }
    if (fotos) await foto(p, `${nombre}-${i + 1}`);
    const donde = `${nombre} ${i + 1} ${JSON.stringify(v)}`;
    try {
      assert.equal(v.titulo, esperados[i].titulo, donde);
      assert.equal(v.texto, esperados[i].texto, donde);
      assert.equal(v.boton, i === esperados.length - 1 ? 'Entendido' : 'Siguiente', donde);
      assert.ok(v.tarjeta.x >= 0 && v.tarjeta.y >= 0 && v.tarjeta.d <= v.w && v.tarjeta.b <= v.h, `la tarjeta se sale: ${donde}`);
      const encima = v.tarjeta.x < v.foco.d - 1 && v.tarjeta.d > v.foco.x + 1 && v.tarjeta.y < v.foco.b - 1 && v.tarjeta.b > v.foco.y + 1;
      assert.ok(!encima, `la tarjeta tapa el botón: ${donde}`);
    } catch (e) { await foto(p, `FALLA-${nombre}`); throw e; }
    anterior = v.titulo;
    if (cierra) { await p.getByRole('button', { name: 'Cerrar el recorrido' }).click(); break; }
    await p.locator('.rg-sigue').click();
  }
  await espera(450);
  assert.equal(await mira(p), null, `${id}: se cerró`);
  paso(`${nombre}: ${esperados.length} pasos`);
}
const visto = (base, uid, id) => !!base.estados[uid]?.['ui:avisos-vistos']?.[`recorrido-visto:${id}`];
const abreCuenta = async (p) => { await p.evaluate(() => window.scrollTo(0, 0)); await espera(400); await boton(p, /^Cuenta$/).click(); };
const cierraCuenta = async (p) => { await p.keyboard.press('Escape'); await p.mouse.click(5, 500); await espera(300); };
const aModo = async (p, m) => {
  await p.getByRole('radiogroup', { name: 'Modo de la app' }).or(p.getByLabel('Modo de la app')).first().getByText(m, { exact: true }).click();
  await sale(p, m === 'Atleta' ? /Modo atleta/ : /Modo coach/, 3000);
  await espera(1300);
};
const aRecorridos = async (p) => { await abreCuenta(p); await espera(250); await p.getByText('Mi perfil', { exact: true }).last().click(); await boton(p, 'Recorridos').click(); await sale(p, /Mostrar automáticamente/); };

const PARTES = {
  async coach() {
    const base = nueva();
    const { contexto, p } = await abre(NUEVA, { suya: base });
    await recorre(p, 'inicio-coach', { esCoach: true }, { fotos: true });
    assert.ok(visto(base, NUEVA, 'inicio-coach') || await espera(1500).then(() => visto(base, NUEVA, 'inicio-coach')), 'se guardó en la cuenta');
    await abreCuenta(p);
    await recorre(p, 'cuenta-coach', { esCoach: true }, { fotos: true });
    await cierraCuenta(p);
    await p.getByText('Ana', { exact: true }).first().click();
    await recorre(p, 'ficha', { esCoach: true }, { fotos: true });
    await p.getByText('Entrenos y métricas').first().click();
    await recorre(p, 'metricas-coach', { esCoach: true }, { fotos: true });
    await p.reload();
    await sale(p, /Ana/);
    await boton(p, /^Ejercicios$/).click();
    await recorre(p, 'ejercicios', { esCoach: true }, { fotos: true });
    await boton(p, /^Planes$/).click();
    await recorre(p, 'mis-planes', { esCoach: true }, { fotos: true });
    await boton(p, /^Vitrina$/).click();
    await recorre(p, 'vitrina', { esCoach: true }, { fotos: true });
    await boton(p, /^Planes$/).click();
    await noSale(p, 'Mis planes otra vez');
    await contexto.close();
    const otro = await abre(NUEVA, { suya: base });
    await sale(otro.p, /Ana/);
    await noSale(otro.p, 'en otro aparato');
    paso('en otro aparato no se repite');
    await otro.contexto.close();
  },
  async editores() {
    const base = nueva();
    const { contexto, p } = await abre(VIEJO, { suya: base }); // una cuenta de antes: nada sale solo, cada uno se pide en la lista
    await sale(p, /Beto/);
    for (const [nombre, id] of [['Estructura del plan', 'estructura'], ['Editor del plan', 'editor-plan'], ['Editor de workout', 'editor-workout'], ['Editor de cardio', 'editor-cardio'], ['Sets y ejercicios', 'sets']]) {
      await aRecorridos(p);
      await foto(p, 'lista-coach');
      await boton(p, new RegExp(`^${nombre}`)).click();
      // Un plan guardado y sin cambios tiene «Guardar» apagado: ese paso se salta.
      await recorre(p, id, { esCoach: true, enCatalogo: true }, { fotos: true, falta: id === 'editor-plan' ? ['Guarda y asigna'] : [] });
      await p.reload(); await espera(600);
      await boton(p, /^Atletas$/).click().catch(() => {});
    }
    await contexto.close();
  },
  async atleta() {
    const base = nueva();
    const { contexto, p } = await abre(ANA, { suya: base });
    await recorre(p, 'inicio-atleta', { conPlan: true }, { fotos: true });
    await noSale(p, 'dos en la misma visita');
    await abreCuenta(p);
    await recorre(p, 'cuenta-atleta', {}, { fotos: true });
    await cierraCuenta(p);
    await boton(p, /^Mensajes$/).click(); await espera(500);
    await boton(p, /^Home$/).click();
    await recorre(p, 'primer-plan', { conPlan: true }, { fotos: true });
    // «Registrar», antes de «Iniciar».
    await boton(p, /Registrar una actividad/).click();
    await recorre(p, 'primera-carrera', {}, { fotos: true });
    await boton(p, /^Cerrar$/).click(); await espera(500);
    await boton(p, /^1RM/).click();
    await recorre(p, 'rm', {}, { fotos: true });
    await p.reload(); await sale(p, /Día de Ana/);
    // El entreno: el tiempo espera al recorrido.
    await boton(p, /^Empezar/).click();
    assert.ok(await esperaRecorrido(p), 'sale «Tu primer entreno»');
    await espera(1500);
    const inicio = () => Object.values(base.estados[ANA]?.['wr:sessions'] ?? {}).some((s) => s?.entreno?.inicio);
    assert.equal(inicio(), false, 'con el recorrido abierto el tiempo no corre');
    await recorre(p, 'primer-entreno', {}, { fotos: true, falta: (await p.evaluate(() => !!document.querySelector('[data-recorrido="tecnica"]'))) ? [] : ['Graba tu técnica'] });
    for (let i = 0; i < 20 && !inicio(); i += 1) await espera(300);
    assert.ok(inicio(), 'al cerrarlo empieza el tiempo');
    paso('el cronómetro espera a que se cierre');
    await boton(p, 'Listo').click(); await espera(900);
    await boton(p, 'Ver la lista de tu entreno').click();
    await boton(p, 'Salir de la guía').click(); await espera(800);
    await aRecorridos(p);
    await sale(p, /Termina tu entreno en curso para verlos\./);
    await foto(p, 'lista-con-entreno');
    paso('con un entreno en curso la lista queda apagada');
    await contexto.close();
    // Sus métricas, en otro aparato y sin entreno en curso.
    base.estados[ANA]['wr:sessions'] = {};
    const otro = await abre(ANA, { suya: base });
    await sale(otro.p, /Día de Ana/);
    await noSale(otro.p, 'en otro aparato');
    await aRecorridos(otro.p);
    await foto(otro.p, 'lista-atleta');
    await boton(otro.p, /^Entrenos y métricas/).click();
    await recorre(otro.p, 'metricas-atleta', {}, { fotos: true });
    await otro.contexto.close();
  },
  async antes() {
    const base = nueva();
    let { contexto, p } = await abre(VIEJO, { suya: base });
    await sale(p, /Beto/);
    await noSale(p, 'Inicio de un coach de antes');
    await abreCuenta(p);
    await recorre(p, 'cuenta-coach', { esCoach: true }, { cierra: true, nombre: 'cuenta-coach de una cuenta de antes, cerrado con la X' });
    await espera(300);
    if (!(await texto(p)).includes('Modo de la app') && !(await p.getByLabel('Modo de la app').count())) await abreCuenta(p);
    await aModo(p, 'Atleta');
    await recorre(p, 'inicio-atleta', { esCoach: true, conPlan: false }, { fotos: true, nombre: 'inicio-del-atleta-siendo-coach' });
    await abreCuenta(p);
    await noSale(p, '«Tu cuenta» ya la vio como coach');
    await contexto.close();

    ({ contexto, p } = await abre(BETO, { suya: base }));
    await sale(p, /Diego/);
    await noSale(p, 'un atleta de antes');
    await aRecorridos(p);
    assert.match(await texto(p), /Inicio\s+Sin ver/);
    await boton(p, /^Inicio/).click();
    await recorre(p, 'inicio-atleta', { conPlan: false }, { nombre: 'inicio-atleta pedido desde la lista' });
    await aRecorridos(p);
    assert.match(await texto(p), /Inicio\s+Visto/);
    assert.match(await texto(p), /Tu primer plan\s+Disponible el día que tengas un entreno en tu plan\./);
    await contexto.close();

    // Cuenta nueva con el interruptor apagado.
    base.estados[LUZ] = { 'ui:avisos-vistos': { 'recorridos:apagados': '2026-12-28' } };
    ({ contexto, p } = await abre(LUZ, { suya: base }));
    await sale(p, /Todavía no tienes plan/);
    await noSale(p, 'con el interruptor apagado');
    await aRecorridos(p);
    assert.equal(await p.getByRole('switch', { name: 'Mostrar automáticamente' }).getAttribute('aria-checked'), 'false');
    await boton(p, /^1RM/).click();
    await recorre(p, 'rm', {}, { nombre: '1RM con el interruptor apagado' });
    await contexto.close();
    paso('con el interruptor apagado no sale ninguno solo, y desde la lista sí');
  },
  ...Object.fromEntries(Object.entries({
    chico: { equipo: 'iPhone SE' }, grande: { equipo: 'iPhone 14 Pro Max' }, compu: { compu: true },
    letra: { equipo: 'iPhone SE', css: '.rg-texto h2{font-size:28px!important}.rg-texto p{font-size:23px!important}.rg-boton{font-size:22px!important}' },
  }).map(([nombre, { css, ...o }]) => [nombre, async () => {
    const base = nueva();
    let { contexto, p } = await abre(ANA, { suya: base, ...o });
    if (css) await p.addStyleTag({ content: css });
    await recorre(p, 'inicio-atleta', { conPlan: true }, { fotos: true, nombre: `${nombre}-inicio-atleta` });
    await contexto.close();
    ({ contexto, p } = await abre(NUEVA, { suya: base, ...o }));
    if (css) await p.addStyleTag({ content: css });
    await recorre(p, 'inicio-coach', { esCoach: true }, { fotos: true, nombre: `${nombre}-inicio-coach` });
    await p.getByText('Ana', { exact: true }).first().click();
    await recorre(p, 'ficha', { esCoach: true }, { fotos: true, nombre: `${nombre}-ficha` });
    await contexto.close();
  }])),
};

try {
  for (const [nombre, corre] of Object.entries(PARTES)) {
    if (CUAL && CUAL !== nombre) continue;
    console.log(nombre);
    await corre();
  }
  assert.deepEqual(errores, [], `errores de la página:\n${errores.join('\n')}`);
  console.log(`\n✓ ${pasos} pasos de los recorridos. Capturas en ${CAPTURAS}`);
} finally {
  if (errores.length) console.log('Errores de la página:\n', [...new Set(errores)].join('\n---\n'));
  await app.cierra();
}
