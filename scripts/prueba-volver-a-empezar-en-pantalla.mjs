/* «VOLVER A EMPEZAR» TOCANDO LA APP (28 dic 2026): la app de verdad (Vite) en WebKit con un Supabase en memoria. Ana terminó un plan; lo vuelve a empezar desde Mis planes y
   su semana sale sin palomitas, con todo lo de antes guardado y en «Tus entrenos». Lo puro está en `prueba-volver-a-empezar.mjs`.
   Uso: node scripts/prueba-volver-a-empezar-en-pantalla.mjs   (CAPTURAS=/ruta, PUERTO=5198) */
import assert from 'node:assert/strict';
import { appEnWebkit, boton, direccionDeSupabase, espera, texto } from './falsos/app-en-webkit.mjs';
import { baseEnMemoria } from './falsos/base-en-memoria.mjs';

const PUERTO = Number(process.env.PUERTO || 5198);
const SUPABASE = direccionDeSupabase();
const ANA = '00000000-0000-4000-8000-0000000000a1';
const CARLA = '00000000-0000-4000-8000-0000000000c1';
const COMPRA = '00000000-0000-4000-8000-0000000000f1';
const ALMACEN = `wr:sessions@compra:${COMPRA}`;
const DIA = 86400000;
const enISO = (ms) => new Date(ms).toISOString();
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const semana = (num) => ({ num, days: DIAS.map((day) => ({ day, name: 'Fuerza', cat: 'gym', exercises: [{ name: 'Sentadilla', sets: '3', reps: '5', carga: true }] })) });
const programa = { kind: 'periodized', estructura: 'semanas', phases: [{ id: 'g1', name: 'Base', weekData: [semana(1), semana(2)] }] };
const perfil = (id, full_name, mas = {}) => ({
  id, username: full_name.toLowerCase(), full_name, role: 'user', coach_id: null, is_active: true, perfil_completo: true, inicio_paso: null, unidad_peso: 'kg', genero: null, is_owner: false,
  avatar_url: null, created_at: '2026-10-01T00:00:00Z', profesion: null, disciplinas: [], repertorio_base: true, ...mas,
});

// Lo empezó hace 60 días y anotó las 14 sesiones, un día tras otro.
const T0 = Date.now() - 60 * DIA;
const compra = { id: COMPRA, atleta_id: ANA, coach_id: CARLA, estado: 'activa', guardada_en: null, cancelada_en: null, canal: 'gratis', precio_mxn: 0, entrada_elegida_en: '2026-10-01T00:00:00Z' };
let inicio = enISO(T0).slice(0, 10);
const viejas = {};
[1, 2].forEach((w) => DIAS.forEach((_, d) => {
  const t = T0 + ((w - 1) * 7 + d) * DIA;
  viejas[`g1-w${w}-d${d}`] = {
    completed: true, completedAt: enISO(t), exercises: { 0: { weight: String(50 + w * 10 + d), repsHechas: '5' } },
    entreno: { v: 1, nombre: 'Fuerza', inicio: t - 3000000, fin: t, hechos: { '0.1.0': { n: 'Sentadilla', t: t - 1000000 } }, saltados: {}, empezados: {} },
  };
}));

const base = baseEnMemoria({
  url: SUPABASE, origen: `http://localhost:${PUERTO}`, cuentas: { [ANA]: 'ana' },
  tablas: { profiles: [perfil(ANA, 'Ana'), perfil(CARLA, 'Carla', { role: 'admin', profesion: 'coach' })], compras: [compra], plans: [] },
  servidor: {
    'programa-comprado': () => ({ compras: [{
      compra_id: COMPRA, vitrina_plan_id: 'v1', slug: 'fuerza', estado: 'activa', tipo: 'pago_unico', inicio, periodo_hasta: null, gracia_hasta: null, titulo: 'Fuerza', chat: false, tecnica: false,
      vendedor: { id: CARLA, usuario: 'carla', nombre: 'Carla', foto: null, profesion: 'coach' }, biblioteca: null,
      programa: { title: 'Fuerza', data: programa, cursorInicial: { phaseId: 'g1', weekNum: 1, dayIdx: 0 }, resumen: { fases: 1, semanas: 2 } },
    }] }),
    'compra-lista': (cuerpo) => {
      if (cuerpo.datos_entrada) return { titulo: 'Fuerza', coach: { usuario: 'carla', nombre: 'Carla' }, tipo: 'pago_unico', total: 2, con_entrada: false, permitidas: [1], inicio, semana: 1, elegida: true };
      inicio = cuerpo.entrada.inicio;
      return { ok: true };
    },
  },
  funciones: {
    mis_planes_comprados: () => [{ compra_id: COMPRA, titulo: 'Fuerza', estado: 'activa', inicio, total: 2, semana_entrada: 1, tipo: 'pago_unico', kind: 'periodized', foto: '', precio: 0, coach: { nombre: 'Carla' }, guardada_en: null, version_fecha: '2026-10-01T00:00:00Z', entrada_elegida_en: '2026-10-01T00:00:00Z' }],
  },
});
base.estados[ANA] = { 'ui:avisos-vistos': { 'recorridos:apagados': '2026-12-01' }, [ALMACEN]: viejas, [`wr:cursor@compra:${COMPRA}`]: { phaseId: 'g1', weekNum: 2, dayIdx: 0, fijadoEn: '2026-W45', motivo: 'atleta' } };

const { abre, sale, foto, errores, cierra } = await appEnWebkit({ puerto: PUERTO, capturas: process.env.CAPTURAS || '/tmp/prueba-volver-a-empezar', base: () => base });
try {
  const { contexto, p } = await abre(ANA);
  await sale(p, /Fuerza/);
  await espera(4000); // la pantalla azul de arranque se encoge en la tarjeta de hoy
  await foto(p, 'antes');
  await boton(p, /^Cuenta$/).click();
  await espera(400);
  await p.getByText('Mi perfil', { exact: true }).locator('visible=true').last().click();
  await p.getByText('Mis planes', { exact: true }).locator('visible=true').last().click();
  await sale(p, /Terminado el/);
  await foto(p, 'mis-planes');
  await boton(p, /^Volver a empezar$/).click();
  await sale(p, /Lo que hiciste la vez pasada se queda/);
  const hoy = p.getByRole('radio').locator('visible=true').first();
  if (await hoy.count()) await hoy.click();
  await boton(p, /^Empezar /).click();
  const fin = Date.now() + 15000;
  const guardadas = () => base.estados[ANA][ALMACEN];
  while (Date.now() < fin && Object.values(guardadas()).some((r) => r.completed)) await espera(200);
  await foto(p, 'despues-mis-planes');
  assert.equal(Object.keys(guardadas()).length, 14);
  for (const [id, r] of Object.entries(guardadas())) {
    assert.equal(r.completed, false, id);
    assert.equal(r.anteriores.length, 1, id);
    assert.deepEqual(r.anteriores[0], { completedAt: viejas[id].completedAt, entreno: viejas[id].entreno, exercises: viejas[id].exercises }, id);
  }
  assert.equal(base.estados[ANA][`wr:cursor@compra:${COMPRA}`].weekNum, 1);
  console.log('  ✓ la base queda con las 14 sesiones en blanco y lo de antes completo');
  await contexto.close();

  const otra = await abre(ANA); // otro aparato: lo que quedó guardado
  await sale(otra.p, /Fuerza/);
  await espera(4000);
  await foto(otra.p, 'home-despues');
  const enHome = await texto(otra.p);
  assert.doesNotMatch(enHome, /Hecha|Completad|Terminad/i);
  assert.match(enHome, /Iniciar|Empezar|Entrenar/);
  console.log('  ✓ Home ofrece la sesión de hoy, sin nada hecho');
  await otra.contexto.close();
  assert.deepEqual(errores, [], 'ningún error en la página');
  console.log('prueba-volver-a-empezar-en-pantalla: todo bien');
} finally { await cierra(); }
