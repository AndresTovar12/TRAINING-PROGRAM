/* MODO ATLETA DE PUNTA A PUNTA (27 dic 2026, docs/modo-atleta.md): la app de verdad (Vite) en WebKit con un Supabase en memoria (`falsos/base-en-memoria.mjs`). No toca la
   base real ni usa contraseñas. Lo que protege la base (RLS) se prueba aparte, en `prueba-modo-atleta-base.mjs`.

   1. Coach sin atletas: «Coach / Atleta» está desde el primer día; modo atleta sin plan; «Elegir un plan».
   2. Se asigna un programa desde Mis planes («Tú», ya marcado, «Asignarme el plan», «Ir a modo atleta») y su app lo enseña.
   3. Lo empieza a entrenar, cambia de modo a media sesión y no se pierde nada; en su panel sale con «Tú» y no cuenta como atleta.
   4. Su ficha: sin mensaje, equipo ni administrar.
   5. Coach sin plan se asigna un workout: se le arma la rutina.
   6. Un atleta normal no ve el control y su app es la de siempre.
   7. Ajusta su plan desde su ficha sin perder su avance.
   8. Sigue el plan gratis de otro coach: su app lo enseña y ese coach lo ve en su lista.

   Uso: node scripts/prueba-modo-atleta.mjs   (CAPTURAS=/ruta para guardar pantallas; PUERTO=5197 por si está ocupado) */
import assert from 'node:assert/strict';
import { appEnWebkit, boton, direccionDeSupabase, espera, texto } from './falsos/app-en-webkit.mjs';
import { baseEnMemoria } from './falsos/base-en-memoria.mjs';

const PUERTO = Number(process.env.PUERTO || 5197);
const BASE = `http://localhost:${PUERTO}`;
const CAPTURAS = process.env.CAPTURAS || '/tmp/prueba-modo-atleta';
const SUPABASE = direccionDeSupabase();

const CARLA = '00000000-0000-4000-8000-0000000000c1'; // coach nueva
const DIEGO = '00000000-0000-4000-8000-0000000000c2'; // otro coach nuevo
const ANA = '00000000-0000-4000-8000-0000000000a1'; // atleta de Carla
const DUENO = '00000000-0000-4000-8000-0000000000d0';
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const dias = (nombre) => DIAS.map((day) => ({ day, name: nombre, cat: 'gym', exercises: [{ name: 'Sentadilla', sets: '3', reps: '5' }, { name: 'Remo', sets: '2', reps: '8' }] }));
const perfil = (id, full_name, mas = {}) => ({
  id, username: full_name.toLowerCase(), full_name, role: 'user', coach_id: null, is_active: true, perfil_completo: true, inicio_paso: null, unidad_peso: 'kg', genero: null, is_owner: false,
  avatar_url: null, created_at: '2026-10-01T00:00:00Z', profesion: null, disciplinas: [], repertorio_base: true, ...mas,
});
const programa = { kind: 'periodized', estructura: 'semanas', phases: [{ id: 'g1', name: 'Base', weekData: [{ num: 1, days: dias('Fuerza de Carla') }, { num: 2, days: dias('Fuerza de Carla') }] }] };
const nueva = () => baseEnMemoria({
  url: SUPABASE, origen: BASE,
  cuentas: { [CARLA]: 'carla', [DIEGO]: 'diego', [ANA]: 'ana' },
  tablas: {
    profiles: [
      perfil(DUENO, 'Training', { role: 'admin', is_owner: true }),
      perfil(CARLA, 'Carla', { role: 'admin', profesion: 'coach', codigo_coach: 'carla' }),
      perfil(DIEGO, 'Diego', { role: 'admin', profesion: 'coach', codigo_coach: 'diego' }),
      perfil(ANA, 'Ana', { coach_id: CARLA }),
    ],
    compras: [],
    plans: [{ id: 'plan-ana', user_id: ANA, profesional_id: null, status: 'active', title: 'Plan de Ana', created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z', created_by: CARLA, data: { kind: 'weekly', estructura: 'rutina', phases: [{ id: 'f1', name: 'Rutina', weekData: [{ num: 1, days: dias('Día de Ana') }] }] } }],
    programas_guardados: [{ id: 'prog-1', name: 'Fuerza base', created_by: CARLA, descripcion: null, origen: null, carpeta_id: null, resumen: { fases: 1, semanas: 2, dias: 7 }, data: programa, created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z' }],
    routine_templates: [{ id: 'work-1', kind: 'day', name: 'Pierna rápida', created_by: DIEGO, descripcion: null, origen: null, carpeta_id: null, demo: false, resumen: { sesiones: 1, ejercicios: 2 }, data: { name: 'Pierna rápida', cat: 'gym', exercises: [{ name: 'Sentadilla', sets: '3', reps: '5' }] }, created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z' }],
  },
  servidor: {
    'programa-comprado': (_, uid) => ({ compras: base.tablas.compras.filter((c) => c.atleta_id === uid).map((c) => ({
      compra_id: c.id, vitrina_plan_id: 'v1', slug: 'fuerza', estado: c.estado, tipo: 'unico', inicio: new Date().toISOString().slice(0, 10), periodo_hasta: null, gracia_hasta: null, titulo: 'Fuerza', chat: true, tecnica: false,
      vendedor: { id: CARLA, usuario: 'carla', nombre: 'Carla', foto: null, profesion: 'coach' }, biblioteca: null, programa: { title: 'Fuerza', data: programa, cursorInicial: { phaseId: 'g1', weekNum: 1, since: new Date().toISOString() }, resumen: { fases: 1, semanas: 2 } },
    })) }),
  },
  ve: { profiles: (f, uid) => f.visiblePara === uid || f.id === uid || f.coach_id === uid || f.is_owner || f.id === base.tablas.profiles.find((x) => x.id === uid)?.coach_id },
  funciones: {
    master_id: () => DUENO,
    lugares_de: () => ({ usados: 0, limite: 5, libres: 5, ilimitado: false }),
    estado_resumido: ({ p_atletas }) => p_atletas.map((id) => ({ user_id: id, puntero: base.estados[id]?.['wr:cursor'] ?? null, hechas: Object.keys(base.estados[id]?.['wr:sessions'] ?? {}), dolor: {} })),
  },
});
const sinRecorridos = (b) => { for (const id of [CARLA, DIEGO, ANA]) b.estados[id] = { 'ui:avisos-vistos': { 'recorridos:apagados': '2026-12-01' } }; return b; }; // los recorridos se prueban aparte
let base = sinRecorridos(nueva());

const { abre, sale, foto, errores, cierra } = await appEnWebkit({ puerto: PUERTO, capturas: CAPTURAS, base: () => base });
let pasos = 0;
const paso = (t) => { pasos += 1; console.log(`  ✓ ${t}`); };
const cuenta = async (p) => { await p.evaluate(() => window.scrollTo(0, 0)); await espera(400); await boton(p, /^Cuenta$/).click(); await espera(250); };
const aModo = async (p, m) => {
  await cuenta(p);
  await p.getByRole('radiogroup', { name: 'Modo de la app' }).or(p.getByRole('tablist', { name: 'Modo de la app' })).or(p.getByLabel('Modo de la app')).first().getByText(m, { exact: true }).click();
  await sale(p, m === 'Atleta' ? /Modo atleta/ : /Modo coach/, 3000);
  await espera(1300);
};

try {
  console.log('1 · Coach nueva, sin plan');
  base.tablas.plans.length = 0; base.tablas.profiles.find((x) => x.id === ANA).coach_id = null; // Carla todavía no tiene atletas
  let { contexto, p } = await abre(CARLA);
  await sale(p, /Sin atletas/);
  await cuenta(p);
  await foto(p, 'menu-coach');
  assert.match(await texto(p), /Coach\s+Atleta\s+Mi perfil/, 'el control va arriba de «Mi perfil»');
  await p.keyboard.press('Escape'); await p.mouse.click(5, 500); await espera(300);
  await aModo(p, 'Atleta');
  await sale(p, /Todavía no tienes plan/);
  assert.match(await texto(p), /Usa uno tuyo o encuentra uno en Explorar\./);
  assert.doesNotMatch(await texto(p), /Ya tienes coach/);
  await foto(p, 'atleta-sin-plan');
  paso('modo atleta sin plan, con la tarjeta del coach y sin «Pon su código»');
  assert.equal(base.tablas.profiles.find((x) => x.id === CARLA).role, 'admin');
  assert.equal(base.tablas.profiles.find((x) => x.id === CARLA).coach_id, null);

  await boton(p, 'Elegir un plan').click();
  await sale(p, /Fuerza base/);
  assert.match(await texto(p), /Explorar planes/);
  await foto(p, 'elegir-un-plan');
  await boton(p, 'Crear un plan').click();
  await sale(p, /Modo coach/, 3000); await espera(1300);
  await sale(p, /Crear/);
  await foto(p, 'crear-desde-atleta');
  paso('«Elegir un plan» trae lo de Mis planes; «Crear un plan» llega a Mis planes con «Crear» abierto');
  await p.keyboard.press('Escape'); await espera(300);
  await p.reload(); await sale(p, /Mis planes|Sin atletas/);

  console.log('2 · Se asigna un programa');
  await boton(p, /^Planes$/).click();
  await sale(p, /Fuerza base/);
  await boton(p, /^Asignar$/).click();
  await sale(p, /Tú/);
  await foto(p, 'asignar-tu');
  await boton(p, 'Asignarme el plan').click();
  await sale(p, /Asignado/);
  await foto(p, 'asignado');
  const suyo = base.tablas.plans.find((x) => x.user_id === CARLA);
  assert.equal(suyo.profesional_id ?? null, null, 'es su plan principal, no uno de equipo');
  assert.equal(suyo.created_by, CARLA);
  await boton(p, 'Ir a modo atleta').click();
  await sale(p, /Modo atleta/, 3000); await espera(1300);
  await sale(p, /Fuerza de Carla/);
  await foto(p, 'home-con-plan');
  paso('se lo asigna y su app lo enseña');

  console.log('3 · Entrena y cambia de modo a la mitad');
  await boton(p, /^Entrenar$/).click();
  await sale(p, /Sentadilla/);
  await foto(p, 'entrenar');
  const inicia = p.getByRole('button', { name: /Iniciar entreno|Empezar entreno|^Iniciar/ }).locator('visible=true').first();
  await inicia.click();
  await espera(2500);
  await foto(p, 'entreno-en-curso');
  const enCurso = () => JSON.stringify(base.estados[CARLA]?.['wr:sessions'] ?? {}).includes('entreno');
  for (let i = 0; i < 20 && !enCurso(); i += 1) await espera(300);
  assert.ok(enCurso(), 'el entreno empezado llegó a la base');
  // Un aviso visto como coach, guardado antes de cambiar.
  base.estados[CARLA]['ui:avisos-vistos'] = { 'app-iphone': '2026-12-01', 'recorridos:apagados': '2026-12-01' };
  await p.mouse.click(195, 612); // el ✓ grande: primera serie hecha
  await espera(1200);
  await foto(p, 'primera-serie');
  await boton(p, 'Ver la lista de tu entreno').click();
  await boton(p, 'Salir de la guía').click(); await espera(800);
  await foto(p, 'minimizado');
  await aModo(p, 'Coach');
  await sale(p, /Mis atletas|Mis planes/);
  await boton(p, /^Atletas$|^Mis atletas$/).click().catch(() => {});
  await sale(p, /Tú/);
  await foto(p, 'panel-con-tu');
  assert.match(await texto(p), /0\s+Atletas/, 'no cuenta en los totales');
  paso('en su panel sale con «Tú» y el total de atletas sigue en 0');
  await aModo(p, 'Atleta');
  await sale(p, /Fuerza de Carla/);
  assert.ok(enCurso(), 'el entreno sigue en curso');
  assert.deepEqual(base.estados[CARLA]['ui:avisos-vistos'], { 'app-iphone': '2026-12-01', 'recorridos:apagados': '2026-12-01' }, 'los avisos vistos del coach siguen ahí');
  await foto(p, 'de-regreso');
  paso('cambiar de modo no pierde el entreno ni los avisos vistos');
  await p.reload();
  await sale(p, /Fuerza de Carla/);
  paso('al volver a abrir, recuerda el modo');

  console.log('4 · Su ficha');
  await aModo(p, 'Coach');
  await p.getByRole('button', { name: /Carla/ }).filter({ hasText: 'Tú' }).first().click();
  await sale(p, /Entrenos y métricas/);
  await espera(800);
  await foto(p, 'su-ficha');
  const ficha = await texto(p);
  assert.match(ficha, /Editar el plan/);
  for (const no of [/Entrar como/, /Administrar cuenta/, /Agregar al equipo/i, /Mensaje\b/, /conecte/i]) assert.doesNotMatch(ficha, no);
  paso('su ficha: editar, asignar, ver y métricas; sin mensaje, equipo, reloj ni administrar');

  console.log('7 · Ajusta su plan desde su ficha');
  const avance = JSON.stringify(base.estados[CARLA]['wr:sessions']);
  await p.getByText('Editar el plan').first().click();
  const titulo = p.getByRole('textbox', { name: /Título del plan/ }).or(p.getByPlaceholder(/Título del plan/)).or(p.locator('input[value="Fuerza base"]')).first();
  await titulo.fill('Mi fuerza');
  await boton(p, /^Guardar$/).click();
  for (let i = 0; i < 30 && base.tablas.plans.find((x) => x.user_id === CARLA).title !== 'Mi fuerza'; i += 1) await espera(200);
  assert.equal(base.tablas.plans.find((x) => x.user_id === CARLA).title, 'Mi fuerza');
  assert.equal(base.tablas.plans.filter((x) => x.user_id === CARLA).length, 1, 'sigue siendo un solo plan');
  assert.equal(JSON.stringify(base.estados[CARLA]['wr:sessions']), avance, 'su avance queda igual');
  await foto(p, 'su-plan-editado');
  paso('cambia su plan desde su ficha y su avance queda igual');
  await contexto.close();

  console.log('5 · Coach sin plan se asigna un workout');
  base = sinRecorridos(nueva());
  ({ contexto, p } = await abre(DIEGO));
  await sale(p, /Sin atletas|Atletas/);
  await boton(p, /^Planes$/).click();
  await sale(p, /Pierna rápida/);
  await boton(p, /^Asignar$/).click();
  await sale(p, /se crea una rutina semanal/);
  await p.getByRole('button', { name: DIAS.map((_, i) => ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][(i + new Date().getDay()) % 7])[0], exact: true }).click();
  await foto(p, 'asignar-workout');
  await boton(p, 'Asignarme el workout').click();
  await sale(p, /Asignado/);
  const rutina = base.tablas.plans.find((x) => x.user_id === DIEGO);
  assert.equal(rutina.data.kind, 'weekly');
  assert.equal(rutina.data.phases[0].weekData[0].days.filter((d) => d.cat !== 'off').length, 1);
  await boton(p, 'Ir a modo atleta').click();
  await sale(p, /Modo atleta/, 3000); await espera(1300);
  await sale(p, /Pierna rápida/);
  await foto(p, 'home-con-rutina');
  paso('se le arma una rutina con ese día y ya la puede entrenar');
  await contexto.close();

  console.log('6 · Un atleta normal, y la compu');
  ({ contexto, p } = await abre(ANA));
  await sale(p, /Día de Ana/);
  await cuenta(p);
  assert.doesNotMatch(await texto(p), /Coach\s+Atleta/, 'un atleta no ve el control');
  await foto(p, 'atleta-normal');
  await contexto.close();
  ({ contexto, p } = await abre(CARLA, { compu: true }));
  await sale(p, /Ana/);
  await p.getByText('Ana', { exact: true }).first().click();
  await sale(p, /Entrenos y métricas/);
  await espera(800);
  await foto(p, 'compu-ficha-de-ana');
  assert.doesNotMatch(await texto(p), /Entrar como/);
  await cuenta(p);
  await foto(p, 'compu-menu');
  paso('un atleta no ve el control; «Entrar como el atleta» ya no está');
  await contexto.close();

  console.log('8 · Sigue el plan gratis de otro coach');
  base = sinRecorridos(nueva());
  base.tablas.compras = [{ id: 'c1', atleta_id: DIEGO, coach_id: CARLA, estado: 'activa', precio_mxn: 0, canal: 'gratis', guardada_en: null, cancelada_en: null }];
  base.tablas.profiles.find((x) => x.id === DIEGO).visiblePara = CARLA; // en la base de verdad lo ve por `profiles_select_scoped`
  ({ contexto, p } = await abre(DIEGO));
  await sale(p, /Sin atletas|Atletas/);
  await aModo(p, 'Atleta');
  await sale(p, /Fuerza de Carla/);
  await foto(p, 'plan-de-otro-coach');
  await contexto.close();
  ({ contexto, p } = await abre(CARLA));
  await sale(p, /Diego/);
  await foto(p, 'coach-ve-al-coach');
  assert.match(await texto(p), /2\s+Atletas/, 'cuenta como cualquiera que empieza ese plan');
  paso('su app lo enseña y el otro coach lo ve en su lista');
  await contexto.close();

  assert.deepEqual(errores, [], `errores de la página:\n${errores.join('\n')}`);
  console.log(`\n✓ ${pasos} pasos del modo atleta. Capturas en ${CAPTURAS}`);
} finally {
  if (errores.length) console.log('Errores de la página:\n', errores.join('\n---\n'));
  await cierra();
}
