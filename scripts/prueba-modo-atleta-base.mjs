/* EL MODO ATLETA EN LA BASE (27 dic 2026): `node scripts/prueba-modo-atleta-base.mjs`. Un Postgres de bolsillo (PGlite) con las reglas de hoy de `plans` y la migración de
   verdad (`docs/sql/2026-12-27-modo-atleta.sql`). Un coach solo gana acceso a SU plan y a SU avance: ni a lo de otro coach ni a algo más de sus atletas. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const sql = readFileSync(path.resolve(import.meta.dirname, '../docs/sql/2026-12-27-modo-atleta.sql'), 'utf8');
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const COACH = id(1); const OTRO = id(2); const APAGADO = id(3); const ATLETA = id(11); const AJENO = id(12);
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create schema auth; grant usage on schema auth, public to authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('prueba.yo', true), '')::uuid $$;
create table profiles (id uuid primary key, username text, role text default 'user', is_owner boolean default false, coach_id uuid, is_active boolean default true, profesion text);
create table plans (id uuid primary key default gen_random_uuid(), user_id uuid, profesional_id uuid, created_by uuid, title text, status text default 'active', data jsonb default '{}');
create table plan_versiones (id serial, user_id uuid, profesional_id uuid, data jsonb);
create table user_app_state (user_id uuid primary key, data jsonb default '{}', updated_at timestamptz default now());
create table vitrina_planes (id uuid primary key, coach_id uuid, slug text, estado text, gratis boolean, version_n int default 1);
create table atletas_quitados (coach_id uuid, atleta_id uuid);
create table compras (id uuid primary key default gen_random_uuid(), vitrina_plan_id uuid, atleta_id uuid, coach_id uuid, tipo text, estado text, precio_mxn numeric, version_n int, canal text, inicio date, acceso_listo_en timestamptz, creada_en timestamptz default now());
create function vitrina_suspendida_de(p uuid) returns boolean language sql as $$ select false $$;
create function is_admin() returns boolean language sql stable security definer as $$ select exists (select 1 from profiles where id = auth.uid() and role = 'admin') $$;
create function is_master() returns boolean language sql stable security definer as $$ select exists (select 1 from profiles where id = auth.uid() and is_owner) $$;
create function cuenta_activa() returns boolean language sql stable security definer as $$ select coalesce((select is_active from profiles where id = auth.uid()), true) $$;
create function es_mi_atleta(p uuid) returns boolean language sql stable security definer as $$ select exists (select 1 from profiles where id = p and coach_id = auth.uid()) $$;
create function mezclar_mi_estado(p_usuario uuid, p_cambios jsonb) returns void language plpgsql as $$ begin
  if p_usuario is distinct from auth.uid() then raise exception 'La sesión cambió de cuenta: no se guardó'; end if;
  insert into user_app_state as u (user_id, data) values (auth.uid(), p_cambios) on conflict (user_id) do update set data = u.data || p_cambios; end $$;
alter table plans enable row level security; alter table plan_versiones enable row level security; alter table user_app_state enable row level security;
grant all on plans, plan_versiones, user_app_state to authenticated; grant select on profiles to authenticated;
create policy plans_ver on plans for select using ((user_id = auth.uid() and cuenta_activa()) or is_master() or (is_admin() and cuenta_activa() and es_mi_atleta(user_id)));
create policy plans_escribir on plans for all using (is_master() or (is_admin() and cuenta_activa() and profesional_id is null and es_mi_atleta(user_id))) with check (is_master() or (is_admin() and cuenta_activa() and profesional_id is null and es_mi_atleta(user_id)));
create policy plan_versiones_ver on plan_versiones for select using (is_master() or (is_admin() and cuenta_activa() and profesional_id is null and es_mi_atleta(user_id)));
create policy appstate_rw_own on user_app_state for all to authenticated using (auth.uid() = user_id and cuenta_activa()) with check (auth.uid() = user_id and cuenta_activa());
create policy appstate_ver_coach on user_app_state for select using (is_admin() and cuenta_activa() and es_mi_atleta(user_id));
insert into profiles (id, username, role, coach_id, is_active) values
 ('${COACH}','coach','admin',null,true),('${OTRO}','otro','admin',null,true),('${APAGADO}','apagado','admin',null,false),('${ATLETA}','atleta','user','${COACH}',true),('${AJENO}','ajeno','user','${OTRO}',true);
insert into plans (user_id, title) values ('${OTRO}','plan del otro'),('${AJENO}','plan del ajeno'),('${ATLETA}','plan de mi atleta');
insert into plan_versiones (user_id) values ('${COACH}'),('${OTRO}'),('${AJENO}'),('${ATLETA}');
insert into user_app_state (user_id, data) values ('${OTRO}','{"a":1}'),('${AJENO}','{"a":1}'),('${ATLETA}','{"wr:cursor":{"n":1}}');
insert into vitrina_planes (id, coach_id, slug, estado, gratis) values ('${id(50)}','${OTRO}','gratis','publicado',true),('${id(51)}','${OTRO}','caro','publicado',false),('${id(52)}','${COACH}','mio','publicado',true);
`);
await db.exec(sql);

let fallas = 0;
const dice = (ok, que) => { if (!ok) fallas += 1; console.log(`${ok ? '✓' : '✗'} ${que}`); };
const como = async (yo, q) => { await db.exec(`set role authenticated; set prueba.yo = '${yo}'`); try { return { filas: (await db.query(q)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role'); } };
const cuantas = async (yo, q) => (await como(yo, q)).filas?.length ?? -1;

dice(!(await como(COACH, `insert into plans (user_id, created_by, title) values ('${COACH}','${COACH}','mío')`)).error, 'un coach crea su propio plan');
dice(await cuantas(COACH, `update plans set title = 'mío 2' where user_id = '${COACH}' returning id`) === 1, 'lo cambia');
dice(await cuantas(COACH, `select id from plans where user_id = '${COACH}'`) === 1, 'y lo lee');
dice(!!(await como(COACH, `insert into plans (user_id, profesional_id, title) values ('${COACH}','${COACH}','de equipo')`)).error, 'no se puede hacer un plan «de equipo» de sí mismo');
dice(!!(await como(COACH, `insert into plans (user_id, title) values ('${OTRO}','x')`)).error, 'no crea el plan de otro coach');
dice(await cuantas(COACH, `update plans set title = 'x' where user_id in ('${OTRO}','${AJENO}') returning id`) === 0, 'no cambia el de otro coach ni el de su atleta');
dice(await cuantas(COACH, `select id from plans where user_id in ('${OTRO}','${AJENO}')`) === 0, 'ni los lee');
dice(await cuantas(COACH, `delete from plans where user_id in ('${OTRO}','${AJENO}') returning id`) === 0, 'ni los borra');
dice(await cuantas(COACH, `update plans set user_id = '${OTRO}' where user_id = '${COACH}' returning id`) <= 0, 'no le pasa su plan a otra cuenta');
dice(await cuantas(COACH, `select id from plan_versiones where user_id = '${COACH}'`) === 1, 've las versiones de su plan');
dice(await cuantas(COACH, `select id from plan_versiones where user_id in ('${OTRO}','${AJENO}')`) === 0, 'no las de otros');
dice(!(await como(COACH, `select mezclar_mi_estado('${COACH}', '{"wr:cursor":{"n":7}}')`)).error, 'guarda su avance');
dice(!!(await como(COACH, `select mezclar_mi_estado('${ATLETA}', '{"wr:cursor":{"n":7}}')`)).error, 'no el de su atleta');
dice(await cuantas(COACH, `update user_app_state set data = '{}' where user_id <> '${COACH}' returning user_id`) === 0, 'ni el de nadie más');
dice((await como(COACH, `select puntero from estado_resumido(array['${COACH}'::uuid])`)).filas?.[0]?.puntero?.n === 7, 'su lista sabe en qué va él');
dice((await como(COACH, `select puntero from estado_resumido(array['${ATLETA}'::uuid])`)).filas?.[0]?.puntero?.n === 1, 'y en qué va su atleta, como antes');
dice(await cuantas(COACH, `select * from estado_resumido(array['${OTRO}'::uuid,'${AJENO}'::uuid])`) === 0, 'y nada de los demás');
dice(!!(await como(ATLETA, `insert into plans (user_id, title) values ('${ATLETA}','x')`)).error, 'un atleta sigue sin poder hacerse un plan');
dice(await cuantas(ATLETA, `update plans set title = 'x' returning id`) === 0, 'ni cambiar el suyo');
dice(await cuantas(ATLETA, 'select id from plan_versiones') === 0, 'ni ver versiones');
dice(!!(await como(APAGADO, `insert into plans (user_id, title) values ('${APAGADO}','x')`)).error, 'una cuenta desactivada tampoco');

const empieza = (yo, usuario, slug) => como(yo, `select empezar_gratis('${usuario}','${slug}') as id`);
const uno = await empieza(COACH, 'otro', 'gratis');
dice(!!uno.filas?.[0]?.id, 'un coach empieza un plan gratis de otro coach');
dice((await empieza(COACH, 'otro', 'gratis')).filas?.[0]?.id === uno.filas?.[0]?.id, 'dos veces es el mismo');
dice(/es tuyo/.test((await empieza(COACH, 'coach', 'mio')).error ?? ''), 'el suyo no: se lo asigna');
dice(/no es gratis/.test((await empieza(COACH, 'otro', 'caro')).error ?? ''), 'uno con precio no');
dice(/desactivada/.test((await empieza(APAGADO, 'otro', 'gratis')).error ?? ''), 'una cuenta desactivada no');
dice(!!(await empieza(ATLETA, 'otro', 'gratis')).filas?.[0]?.id, 'un atleta, igual que siempre');
await db.exec(`insert into atletas_quitados values ('${OTRO}','${AJENO}')`);
dice(/no está disponible para tu cuenta/.test((await empieza(AJENO, 'otro', 'gratis')).error ?? ''), 'y a quien quitaron, sigue sin poder');

console.log(fallas ? `\n${fallas} fallas` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
