/* QUIÉN PUEDE LEER QUÉ EN LA BASE (26 dic 2026): `node scripts/prueba-lectura-base.mjs`. Un Postgres de bolsillo (PGlite) con la migración de verdad
   (`docs/sql/2026-12-26-lectura.sql`, pasos 1, 2, 5, 6 y 7) y un caso de cada tipo: lo que cada cuenta debe ver y lo que no.
   La regla: una cuenta solo lee lo que puede ver en las pantallas de la app; y nadie ve un plan con ejercicios vacíos. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const sql = readFileSync(path.resolve(import.meta.dirname, '../docs/sql/2026-12-26-lectura.sql'), 'utf8');
const pasos = Object.fromEntries(sql.split(/^-- ═════ PASO /m).slice(1).map((t) => [t.split(' ')[0], `-- ${t}`]));
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DUENO = id(1); const COACH = id(2); const OTRO = id(3); const FISIO = id(4); const EXCOACH = id(5);
const ATLETA = id(11); const SUELTO = id(12); const COMPRO = id(13); const FUE = id(14); const CANCELO = id(15); const APAGADO = id(16);
const E = { base: id(101), coach: id(102), otro: id(103), otroVendido: id(104), fisio: id(105), fisioEnPlan: id(106), ex: id(107), exEnPlan: id(108), otroClase: id(109), porNombre: id(110), vacio: id(111) };

const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage; grant usage on schema auth, public to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('prueba.yo', true), '')::uuid $$;
create table storage.objects (id int);
create table profiles (id uuid primary key, username text, role text not null default 'user', is_owner boolean default false, coach_id uuid, is_active boolean default true);
create table equipo (atleta_id uuid, profesional_id uuid, estado text);
create table exercises (id uuid primary key, name text, created_by uuid, video_url text, video_link text);
create table exercise_media (id serial primary key, exercise_id uuid references exercises(id), url text, para_atleta uuid, created_by uuid);
create table exercise_overrides (coach_id uuid, exercise_id uuid, data jsonb);
create table video_posters (video_url text primary key, created_by uuid);
create table plans (id uuid primary key default gen_random_uuid(), user_id uuid, created_by uuid, profesional_id uuid, data jsonb);
create table plan_versiones (id uuid primary key default gen_random_uuid(), user_id uuid, cambiada_por uuid, profesional_id uuid, data jsonb);
create table user_routines (id uuid primary key default gen_random_uuid(), user_id uuid, assigned_by uuid, routine_data jsonb);
create table programas_guardados (id uuid primary key default gen_random_uuid(), created_by uuid, data jsonb);
create table routine_templates (id uuid primary key default gen_random_uuid(), created_by uuid, kind text, data jsonb, resumen jsonb, demo boolean default false);
create table vitrina_planes (id uuid primary key, coach_id uuid, contenido text, estado text, video_url text, biblioteca_congelada jsonb);
create table vitrina_versiones (vitrina_plan_id uuid, n integer, data jsonb, primary key (vitrina_plan_id, n));
create table compras (id uuid primary key default gen_random_uuid(), vitrina_plan_id uuid, atleta_id uuid, coach_id uuid, tipo text, estado text, precio_mxn int, canal text, inicio date, creada_en timestamptz,
  periodo_hasta timestamptz, gracia_hasta timestamptz, cancelada_en timestamptz, entrega_limite timestamptz, entrada_elegida_en timestamptz, guardada_en timestamptz, version_n int, version_previa_n int,
  acceso_listo_en timestamptz, correo_comprador text, stripe_customer_id text);
create table apple_calendario (pago_estimado date); create table paquetes_de_lugares (activo boolean); create table ajustes_publicos (clave text, valor jsonb);
create table diagnosticos_salud (usuario_id uuid); create table historial_del_marcador (user_id uuid);
create function is_master() returns boolean language sql stable security definer set search_path='public' as $$ select exists (select 1 from profiles where id = auth.uid() and is_owner) $$;
create function is_admin() returns boolean language sql stable security definer set search_path='public' as $$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;
create function my_coach_id() returns uuid language sql stable security definer set search_path='public' as $$ select coach_id from profiles where id = auth.uid() $$;
create function atiendo_a(a uuid) returns boolean language sql stable security definer set search_path='public' as $$
  select exists (select 1 from profiles where id = a and coach_id = auth.uid()) or exists (select 1 from equipo where atleta_id = a and profesional_id = auth.uid() and estado = 'activo') $$;
do $$ declare t text; begin foreach t in array array['exercises','exercise_media','exercise_overrides','video_posters','compras','apple_calendario','paquetes_de_lugares','ajustes_publicos','diagnosticos_salud','historial_del_marcador'] loop
  execute format('alter table %I enable row level security', t); execute format('grant select, insert, update on %I to anon, authenticated', t); end loop; end $$;
grant usage on all sequences in schema public to authenticated;
create policy exercises_select_all_auth on exercises for select to authenticated using (true);
create policy exercises_insert_admin on exercises for insert to authenticated with check (is_admin() and created_by = auth.uid());
create policy exercise_media_select on exercise_media for select to authenticated using (true);
create policy video_posters_select on video_posters for select to authenticated using (true);
create policy video_posters_insert on video_posters for insert to authenticated with check (is_admin() and created_by = auth.uid());
create policy video_posters_update on video_posters for update to authenticated using (is_admin()) with check (is_admin() and created_by = auth.uid());
create policy overrides_select on exercise_overrides for select using (coach_id = auth.uid() or coach_id = my_coach_id() or is_master());
create policy compras_ver on compras for select to authenticated using (atleta_id = auth.uid() or coach_id = auth.uid() or is_master());
create policy calendario_ver on apple_calendario for select to authenticated using (true);
create policy paquetes_ver on paquetes_de_lugares for select to authenticated using (activo or is_master());
create policy ajustes_publicos_ver on ajustes_publicos for select to anon, authenticated using (true);
create policy ajustes_publicos_dueno on ajustes_publicos for all to authenticated using (is_master());
create policy "diagnosticos_salud: el dueño y su coach los leen" on diagnosticos_salud for select to authenticated using (true);
create policy historial_del_marcador_ver on historial_del_marcador for select using (true);

insert into profiles (id, username, role, is_owner, coach_id, is_active) values ('${DUENO}','dueno','admin',true,null,true), ('${COACH}','coach','admin',false,null,true), ('${OTRO}','otro','admin',false,null,true),
  ('${FISIO}','fisio','admin',false,null,true), ('${EXCOACH}','ex','admin',false,null,true), ('${ATLETA}','atleta','user',false,'${COACH}',true), ('${SUELTO}','suelto','user',false,null,true),
  ('${COMPRO}','compro','user',false,null,true), ('${FUE}','fue','user',false,null,true), ('${CANCELO}','cancelo','user',false,null,true), ('${APAGADO}','apagado','user',false,'${COACH}',false);
insert into equipo values ('${ATLETA}','${FISIO}','activo'), ('${SUELTO}','${OTRO}','quitado');
insert into exercises (id, name, created_by, video_url) values
  ('${E.base}','Sentadilla','${DUENO}','v-base'), ('${E.coach}','Del coach','${COACH}','v-coach'), ('${E.otro}','Secreto','${OTRO}','v-otro'), ('${E.otroVendido}','Vendido','${OTRO}','v-vendido'),
  ('${E.fisio}','Del fisio','${FISIO}','v-fisio'), ('${E.fisioEnPlan}','Del fisio en el plan','${FISIO}','v-fisio-plan'), ('${E.ex}','Del ex','${EXCOACH}','v-ex'), ('${E.exEnPlan}','Del ex en el plan','${EXCOACH}','v-ex-plan'),
  ('${E.otroClase}','En una clase','${OTRO}','v-en-clase'), ('${E.porNombre}','Solo Nombre','${EXCOACH}','v-nombre'), ('${E.vacio}','De una cuenta borrada',null,'v-huerfano');
insert into exercise_media (exercise_id, url, para_atleta, created_by) values ('${E.base}','m-base',null,'${DUENO}'), ('${E.base}','m-base-del-coach',null,'${COACH}'), ('${E.base}','m-base-de-otro',null,'${OTRO}'),
  ('${E.base}','m-para-atleta','${ATLETA}','${COACH}'), ('${E.base}','m-para-apagado','${APAGADO}','${COACH}'), ('${E.otroVendido}','m-vendido',null,'${OTRO}'), ('${E.fisioEnPlan}','m-fisio',null,'${FISIO}');
insert into video_posters select video_url, created_by from exercises union all select url, created_by from exercise_media union all values ('clase-vendida','${OTRO}'::uuid), ('clase-privada','${OTRO}'::uuid), ('presentacion','${OTRO}'::uuid), ('suelto-de-otro','${OTRO}'::uuid);
insert into vitrina_planes values ('${id(201)}','${OTRO}','programa','publicado','presentacion',null), ('${id(202)}','${OTRO}','biblioteca','publicado',null,null);
insert into compras (vitrina_plan_id, atleta_id, coach_id, estado, version_n, acceso_listo_en, correo_comprador) values ('${id(201)}','${COMPRO}','${OTRO}','vencida',1,now(),'x@prueba.test'), ('${id(201)}','${CANCELO}','${OTRO}','cancelada',1,null,null), ('${id(202)}','${COMPRO}','${OTRO}','activa',1,now(),null);
insert into apple_calendario values (now()); insert into paquetes_de_lugares values (true), (false); insert into ajustes_publicos values ('etapa','"gratis"'), ('envios_spei','false');
insert into diagnosticos_salud values ('${ATLETA}'); insert into historial_del_marcador values ('${ATLETA}');
`);
const plan = (...ej) => JSON.stringify({ phases: [{ weekData: [{ days: [{ exercises: ej.map((x) => (x.length === 36 ? { name: 'x', exercise_id: x } : { name: x })) }] }] }] });
await db.query('insert into plan_versiones (user_id, cambiada_por, data) values ($1, $2, $3)', [FUE, EXCOACH, plan(E.exEnPlan)]); // lo de antes: ya estaba al aplicar la migración
await db.query('insert into plans (user_id, created_by, data) values ($1, $2, $3)', [ATLETA, COACH, plan(E.base, E.coach)]);
for (const p of ['1', '2', '5', '6', '7']) await db.exec(pasos[p]);
// Lo que se guarda después: lo anotan los avisos de cada tabla.
await db.query('insert into plans (user_id, created_by, profesional_id, data) values ($1, $2, $2, $3)', [ATLETA, FISIO, plan(E.fisioEnPlan)]);
await db.query('insert into plans (user_id, created_by, data) values ($1, $2, $3)', [FUE, EXCOACH, plan(E.base, ' solo nombre ')]);
await db.query('insert into vitrina_versiones values ($1, 1, $2)', [id(201), plan(E.otroVendido)]);
await db.query(`insert into routine_templates (created_by, kind, resumen, data) values ($1, 'day', '{"clase":true}', $2), ($1, 'day', '{}', $3)`, [OTRO, JSON.stringify({ clase: { url: 'clase-vendida' }, exercises: [{ exercise_id: E.otroClase }] }), JSON.stringify({ clase: { url: 'clase-privada' } })]);

let mal = 0; let van = 0;
const cierto = (que, ok, dato) => { van++; if (!ok) { mal++; console.error(`✗ ${que}`, dato ?? ''); } };
const como = async (yo, fn, rol = 'authenticated') => { await db.exec(`select set_config('prueba.yo', '${yo ?? ''}', false); set role ${rol}`); try { return await fn(); } finally { await db.exec(`reset role; select set_config('prueba.yo', '', false)`); } };
const lista = async (q) => (await db.query(q)).rows.map((r) => Object.values(r)[0]).sort();
const igual = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const nombreDe = Object.fromEntries(Object.entries(E).map(([k, v]) => [v, k]));
const ve = async (quien, yo, ejercicios, videos, portadas) => {
  const [e, m, p] = await como(yo, async () => [(await lista('select id from exercises')).map((x) => nombreDe[x]), await lista('select url from exercise_media'), await lista('select video_url from video_posters')]);
  cierto(`${quien}: ejercicios`, igual(e, ejercicios), e);
  cierto(`${quien}: videos`, igual(m, videos), m);
  if (portadas) cierto(`${quien}: portadas`, igual(p, portadas), p);
};
await ve('atleta con coach y fisio', ATLETA, ['base', 'coach', 'fisio', 'fisioEnPlan'], ['m-base', 'm-base-del-coach', 'm-para-atleta', 'm-fisio'],
  ['v-base', 'v-coach', 'v-fisio', 'v-fisio-plan', 'm-base', 'm-base-del-coach', 'm-para-atleta', 'm-fisio', 'presentacion']);
await ve('atleta sin nadie', SUELTO, ['base'], ['m-base'], ['v-base', 'm-base', 'presentacion']);
await ve('quien compró un plan (ya vencido) y una biblioteca de clases', COMPRO, ['base', 'otroVendido', 'otroClase'], ['m-base', 'm-vendido'], ['v-base', 'v-vendido', 'v-en-clase', 'm-base', 'm-vendido', 'clase-vendida', 'presentacion']);
await ve('quien no terminó de pagar', CANCELO, ['base'], ['m-base']);
await ve('quien ya no tiene a ese coach (plan, historial y renglón sin id)', FUE, ['base', 'exEnPlan', 'porNombre'], ['m-base']);
await ve('coach (con lo que el fisio le puso a su atleta)', COACH, ['base', 'coach', 'fisioEnPlan'], ['m-base', 'm-base-del-coach', 'm-para-atleta', 'm-para-apagado', 'm-fisio']);
await ve('fisio (con lo que el coach le puso a su paciente)', FISIO, ['base', 'fisio', 'fisioEnPlan', 'coach'], ['m-base', 'm-base-del-coach', 'm-para-atleta', 'm-fisio']);
await ve('otro coach', OTRO, ['base', 'otro', 'otroVendido', 'otroClase'], ['m-base', 'm-base-de-otro', 'm-vendido']);
await ve('dueño', DUENO, Object.keys(E), ['m-base', 'm-base-del-coach', 'm-base-de-otro', 'm-para-atleta', 'm-para-apagado', 'm-vendido', 'm-fisio']);
await ve('cuenta desactivada (la presentación de un plan publicado la ve cualquiera)', APAGADO, [], [], ['presentacion']);
cierto('sin sesión: nada', (await como(null, () => lista('select id from exercises'), 'anon')).length === 0);

// Guardar sigue funcionando, y lo recién guardado regresa.
cierto('un coach crea un ejercicio y lo recibe', (await como(COACH, () => lista(`insert into exercises (id, name, created_by) values ('${id(150)}', 'Nuevo', '${COACH}') returning id`))).length === 1);
cierto('un coach rehace la portada de un video base', (await como(COACH, () => lista(`insert into video_posters values ('v-base', '${COACH}') on conflict (video_url) do update set created_by = excluded.created_by returning video_url`))).length === 1);
// Un plan raro no impide guardar.
cierto('un plan sin forma se guarda', (await lista(`insert into plans (user_id, data) values ('${ATLETA}', '[1, {"exercises": 3}, null]') returning user_id`)).length === 1);

const cuantos = async (yo, t, rol) => (await como(yo, () => lista(`select 1 from ${t}`), rol)).length;
cierto('calendario de Apple: solo el dueño', await cuantos(DUENO, 'apple_calendario') === 1 && await cuantos(COACH, 'apple_calendario') === 0 && await cuantos(ATLETA, 'apple_calendario') === 0);
cierto('paquetes: el dueño todos, el coach los activos, el atleta ninguno', await cuantos(DUENO, 'paquetes_de_lugares') === 2 && await cuantos(COACH, 'paquetes_de_lugares') === 1 && await cuantos(ATLETA, 'paquetes_de_lugares') === 0);
cierto('el ajuste de depósitos solo lo lee el dueño', await cuantos(DUENO, 'ajustes_publicos') === 2 && await cuantos(COACH, 'ajustes_publicos') === 1 && await cuantos(null, 'ajustes_publicos', 'anon') === 1);
cierto('diagnósticos e historial del marcador: solo el dueño', await cuantos(DUENO, 'diagnosticos_salud') === 1 && await cuantos(COACH, 'diagnosticos_salud') === 0 && await cuantos(COACH, 'historial_del_marcador') === 0);
const falla = async (yo, q) => { try { await como(yo, () => db.query(q)); return null; } catch (e) { return e.message; } };
cierto('compras: lo que pide la app', (await falla(OTRO, 'select id, guardada_en, cancelada_en, canal, precio_mxn, vitrina_plan_id, estado, atleta_id, coach_id, entrada_elegida_en from compras')) === null);
for (const c of ['correo_comprador', 'stripe_customer_id', '*']) cierto(`compras: ${c} no se lee`, /permission denied/.test(await falla(OTRO, `select ${c} from compras`)));
cierto('la lista interna no se lee', /permission denied/.test(await falla(COACH, 'select * from claves_de_planes')));

// El vigilante: ve una tabla nueva abierta y no se queja de las cerradas.
await db.exec(pasos['8']);
const abiertas = async () => (await db.query(`select tablas_abiertas('{ajustes_publicos}') t`)).rows[0].t;
await db.exec(`do $$ declare t text; begin for t in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity loop execute format('alter table %I enable row level security', t); end loop; end $$`);
cierto('vigilante: todo cerrado', (await abiertas()).length === 0, await abiertas());
await db.exec('create table nueva_sin_candado (a int); grant select on nueva_sin_candado to authenticated; create table nueva_abierta (a int); alter table nueva_abierta enable row level security; grant select (a) on nueva_abierta to anon; create policy x on nueva_abierta for select using (true); create view nueva_vista as select * from exercises; grant select on nueva_vista to authenticated');
cierto('vigilante: avisa de las tres formas de dejarla abierta', igual(await abiertas(), ['nueva_abierta', 'nueva_sin_candado', 'nueva_vista']), await abiertas());
console.log(mal ? `✗ ${mal} de ${van}` : `✓ ${van} comprobaciones de lectura`);
process.exit(mal ? 1 : 0);
