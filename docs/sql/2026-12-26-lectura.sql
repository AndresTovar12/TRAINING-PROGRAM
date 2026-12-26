-- QUE NADIE LEA POR DETRÁS LO QUE NO VE EN LA APP (26 dic 2026). La regla está en CLAUDE.md y en docs/seguridad.md.
-- Se aplica por pasos, en este orden. Para deshacer un paso: docs/sql/2026-12-26-lectura-regresar.sql.
-- No quita tablas, columnas ni funciones: solo cambia quién lee.

-- ═════ PASO 1 · lo sencillo: cosas que solo mira el dueño (o los profesionales) ═════
alter policy calendario_ver on public.apple_calendario using ((select public.is_master()));
alter policy paquetes_ver on public.paquetes_de_lugares using ((activo and (select public.is_admin())) or (select public.is_master()));
-- El dueño lo sigue leyendo por `ajustes_publicos_dueno`.
alter policy ajustes_publicos_ver on public.ajustes_publicos using (clave <> 'envios_spei');
alter policy "diagnosticos_salud: el dueño y su coach los leen" on public.diagnosticos_salud using ((select public.is_master()));
alter policy historial_del_marcador_ver on public.historial_del_marcador using ((select public.is_master()));
-- El depósito viejo de videos (3 archivos que nada usa; los de hoy viven en Cloudflare R2).
drop policy if exists exercise_media_admin_insert on storage.objects;
drop policy if exists exercise_media_admin_read on storage.objects;
drop policy if exists exercise_media_admin_update on storage.objects;
drop policy if exists exercise_media_admin_delete on storage.objects;

-- ═════ PASO 2 · compras: solo las columnas que las apps piden ═════
-- Fuera: correo de quien compró, números de Stripe y Apple, respuestas y la llave del correo. Las pantallas que muestran algo de eso lo piden a una función.
revoke select on public.compras from anon, authenticated;
grant select (id, vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, canal, inicio, creada_en, periodo_hasta, gracia_hasta, cancelada_en,
  entrega_limite, entrada_elegida_en, guardada_en) on public.compras to authenticated;

-- ═════ PASO 3 · la página pública vieja ya no entrega planes con precio que la de ahora esconde ═════
do $$
declare d text;
begin
  d := pg_get_functiondef('public.perfil_publico(text)'::regprocedure);
  execute replace(d, 'FUNCTION public.perfil_publico(', 'FUNCTION public.perfil_publico_base(');
  d := pg_get_functiondef('public.plan_publico(text,text)'::regprocedure);
  execute replace(d, 'FUNCTION public.plan_publico(', 'FUNCTION public.plan_publico_base(');
  d := pg_get_functiondef('public.perfil_vitrina(text,boolean)'::regprocedure);
  if d !~ 'public\.perfil_publico\(' then raise exception 'perfil_vitrina cambió'; end if;
  execute replace(d, 'public.perfil_publico(', 'public.perfil_publico_base(');
  d := pg_get_functiondef('public.plan_vitrina(text,text,boolean)'::regprocedure);
  if d !~ 'public\.plan_publico\(' then raise exception 'plan_vitrina cambió'; end if;
  execute replace(d, 'public.plan_publico(', 'public.plan_publico_base(');
end $$;
revoke all on function public.perfil_publico_base(text), public.plan_publico_base(text, text) from public, anon, authenticated;
create or replace function public.perfil_publico(p_usuario text) returns jsonb language sql stable security definer set search_path = 'public' as $$
  select public.perfil_vitrina(p_usuario, true);
$$;
create or replace function public.plan_publico(p_usuario text, p_slug text) returns jsonb language sql stable security definer set search_path = 'public' as $$
  select case when j ? 'con_precio' then null else j end from (select public.plan_vitrina(p_usuario, p_slug, true) as j) x;
$$;

-- ═════ PASO 4 · límite de atletas, comisión y vitrina suspendida: fuera del perfil, que lo leen sus atletas ═════
create table if not exists public.poderes_del_profesional (
  profesional_id uuid primary key references public.profiles(id) on delete cascade,
  limite_atletas integer,
  comision_especial numeric,
  vitrina_suspendida boolean not null default false,
  actualizado_en timestamptz not null default now(),
  constraint poderes_limite check (limite_atletas is null or limite_atletas >= -1),
  constraint poderes_comision check (comision_especial is null or (comision_especial >= 0 and comision_especial <= 1))
);
alter table public.poderes_del_profesional enable row level security;
revoke all on public.poderes_del_profesional from anon, authenticated;
grant select on public.poderes_del_profesional to authenticated;
drop policy if exists poderes_ver on public.poderes_del_profesional;
create policy poderes_ver on public.poderes_del_profesional for select to authenticated
  using (profesional_id = (select auth.uid()) or (select public.is_master()));

create or replace function public.copia_poderes_del_perfil() returns void language sql security definer set search_path = 'public' as $$
  insert into public.poderes_del_profesional (profesional_id, limite_atletas, comision_especial, vitrina_suspendida)
  select id, limite_atletas, comision_especial, coalesce(vitrina_suspendida, false) from public.profiles
   where limite_atletas is not null or comision_especial is not null or vitrina_suspendida
  on conflict (profesional_id) do update set limite_atletas = excluded.limite_atletas, comision_especial = excluded.comision_especial,
    vitrina_suspendida = excluded.vitrina_suspendida, actualizado_en = now();
$$;
revoke all on function public.copia_poderes_del_perfil() from public, anon, authenticated;
select public.copia_poderes_del_perfil();

create or replace function public.vitrina_suspendida_de(p uuid) returns boolean language sql stable security definer set search_path = 'public' as $$
  select coalesce((select vitrina_suspendida from public.poderes_del_profesional where profesional_id = p), false);
$$;
revoke all on function public.vitrina_suspendida_de(uuid) from public, anon, authenticated;

do $$
declare c record; d text; n text;
begin
  for c in select * from (values
    ('cobros_posibles', 'not exists (select 1 from public.profiles where id = p_coach and vitrina_suspendida)', 'not public.vitrina_suspendida_de(p_coach)'),
    ('ventas_posibles', 'not exists (select 1 from public.profiles where id = p_coach and vitrina_suspendida)', 'not public.vitrina_suspendida_de(p_coach)'),
    ('publicar_plan', 'exists (select 1 from public.profiles where id = auth.uid() and vitrina_suspendida)', 'public.vitrina_suspendida_de(auth.uid())'),
    ('empezar_gratis', 'and not vitrina_suspendida', 'and not public.vitrina_suspendida_de(profiles.id)'),
    ('perfil_publico_base', 'not p.vitrina_suspendida', 'not public.vitrina_suspendida_de(p.id)'),
    ('plan_publico_base', 'not p.vitrina_suspendida', 'not public.vitrina_suspendida_de(p.id)'),
    ('explorar_vitrina', 'not p.vitrina_suspendida', 'not public.vitrina_suspendida_de(p.id)'),
    ('atletas_del_coach', 'not p.vitrina_suspendida', 'not public.vitrina_suspendida_de(p.id)'),
    ('limite_de_atletas', 'select limite_atletas from public.profiles where id = p)', 'select limite_atletas from public.poderes_del_profesional where profesional_id = p)'),
    ('mis_cobros_resumen', 'select comision_especial from public.profiles where id = yo)', 'select comision_especial from public.poderes_del_profesional where profesional_id = yo)')
  ) as x(f, viejo, nuevo) loop
    select pg_get_functiondef(oid) into strict d from pg_proc where pronamespace = 'public'::regnamespace and proname = c.f;
    n := replace(d, c.viejo, c.nuevo);
    if n = d and position(c.nuevo in d) = 0 then raise exception 'No encontré qué cambiar en %', c.f; end if;
    execute n;
  end loop;
end $$;

-- Lo que usa la app nueva: el dueño cambia uno o varios poderes.
create or replace function public.guarda_poderes(p_profesional uuid, p_parche jsonb) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare r public.poderes_del_profesional%rowtype;
begin
  if not public.is_master() then raise exception 'Solo el administrador puede cambiar los límites, la comisión y la vitrina de una cuenta'; end if;
  if not exists (select 1 from public.profiles where id = p_profesional and role = 'admin') then raise exception 'Esa cuenta no es de un profesional'; end if;
  insert into public.poderes_del_profesional (profesional_id) values (p_profesional) on conflict do nothing;
  update public.poderes_del_profesional set
    limite_atletas = case when p_parche ? 'limite_atletas' then (p_parche ->> 'limite_atletas')::integer else limite_atletas end,
    comision_especial = case when p_parche ? 'comision_especial' then (p_parche ->> 'comision_especial')::numeric else comision_especial end,
    vitrina_suspendida = case when p_parche ? 'vitrina_suspendida' then coalesce((p_parche ->> 'vitrina_suspendida')::boolean, false) else vitrina_suspendida end,
    actualizado_en = now()
  where profesional_id = p_profesional returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.guarda_poderes(uuid, jsonb) from public, anon;
grant execute on function public.guarda_poderes(uuid, jsonb) to authenticated;

-- ═════ PASO 4b · DESPUÉS de desplegar comprar, apple y stripe-webhook: vaciar las columnas del perfil ═════
-- El panel de una app ya instalada todavía escribe en el perfil: lo que ponga se guarda en la tabla nueva y el perfil se queda vacío.
create or replace function public.poderes_fuera_del_perfil() returns trigger language plpgsql security definer set search_path = 'public' as $$
begin
  if new.limite_atletas is not null or new.comision_especial is not null or coalesce(new.vitrina_suspendida, false) then
    insert into public.poderes_del_profesional as t (profesional_id, limite_atletas, comision_especial, vitrina_suspendida)
    values (new.id, new.limite_atletas, new.comision_especial, coalesce(new.vitrina_suspendida, false))
    on conflict (profesional_id) do update set limite_atletas = coalesce(excluded.limite_atletas, t.limite_atletas),
      comision_especial = coalesce(excluded.comision_especial, t.comision_especial), vitrina_suspendida = excluded.vitrina_suspendida or t.vitrina_suspendida, actualizado_en = now();
    new.limite_atletas := null; new.comision_especial := null; new.vitrina_suspendida := false;
  end if;
  return new;
end $$;
revoke all on function public.poderes_fuera_del_perfil() from public, anon, authenticated;
select public.copia_poderes_del_perfil();
drop trigger if exists profiles_zz_poderes on public.profiles;
create trigger profiles_zz_poderes before update of limite_atletas, comision_especial, vitrina_suspendida on public.profiles
  for each row execute function public.poderes_fuera_del_perfil();
update public.profiles set limite_atletas = limite_atletas where limite_atletas is not null or comision_especial is not null or vitrina_suspendida;

-- ═════ PASO 5 · qué ejercicios y videos usa cada plan (para saberlo sin abrir los planes en cada consulta) ═════
-- `de` + `id`: 'persona' (todo lo que ha estado en los planes de esa persona, también los de antes), 'autor' (lo que un profesional guardó en «Mis planes»),
-- 'plantilla' (una de «Mis planes»: demos y clases de biblioteca), 'version' (un plan publicado: plan:número) y 'congelada' (biblioteca de un coach que se fue).
create table if not exists public.claves_de_planes (
  de text not null, id text not null, clave text not null,
  persona uuid references public.profiles(id) on delete cascade,
  primary key (de, id, clave)
);
create index if not exists claves_de_planes_persona_idx on public.claves_de_planes (persona);
alter table public.claves_de_planes enable row level security;
revoke all on public.claves_de_planes from anon, authenticated;

-- Los ids de ejercicio y las direcciones de video de un plan. Un renglón sin id se busca por su nombre, como la app, pero solo entre lo de sus autores.
create or replace function public.claves_de(p_data jsonb, p_autores uuid[] default '{}') returns table (clave text) language sql stable security definer set search_path = 'public' as $$
  with o as materialized (select x from jsonb_path_query(p_data, 'strict $.** ? (@.type() == "object")') x)
  select x ->> 'exercise_id' from o where x ->> 'exercise_id' is not null
  union select x #>> '{clase,url}' from o where x #>> '{clase,url}' is not null
  union select x ->> 'video_url' from o where x ->> 'video_url' is not null
  union select e.id::text from o, jsonb_array_elements(case when jsonb_typeof(x -> 'exercises') = 'array' then x -> 'exercises' else '[]'::jsonb end) l
    join public.exercises e on lower(btrim(e.name)) = lower(btrim(l ->> 'name')) and e.created_by = any (p_autores)
   where jsonb_typeof(l) = 'object' and l ->> 'exercise_id' is null;
$$;
create or replace function public.anota_claves(p_de text, p_id text, p_persona uuid, p_data jsonb, p_autores uuid[], p_exacto boolean default false) returns void
language plpgsql security definer set search_path = 'public' as $$
begin
  if p_id is null then return; end if;
  if p_exacto then delete from public.claves_de_planes where de = p_de and id = p_id; end if;
  if p_data is null then return; end if;
  insert into public.claves_de_planes (de, id, clave, persona) select p_de, p_id, c.clave, p_persona from public.claves_de(p_data, p_autores) c on conflict do nothing;
end $$;
revoke all on function public.claves_de(jsonb, uuid[]), public.anota_claves(text, text, uuid, jsonb, uuid[], boolean) from public, anon, authenticated;

create or replace function public.anota_claves_del_plan() returns trigger language plpgsql security definer set search_path = 'public' as $$
declare j jsonb; a uuid;
begin
  begin
    if tg_op = 'DELETE' then
      if tg_table_name = 'routine_templates' then delete from public.claves_de_planes where de = 'plantilla' and id = old.id::text;
      elsif tg_table_name = 'vitrina_versiones' then delete from public.claves_de_planes where de = 'version' and id = old.vitrina_plan_id || ':' || old.n;
      elsif tg_table_name = 'vitrina_planes' then delete from public.claves_de_planes where de = 'congelada' and id = old.id::text; end if;
      return null;
    end if;
    j := to_jsonb(new);
    case tg_table_name
      when 'plans' then
        select coach_id into a from public.profiles where id = new.user_id;
        perform public.anota_claves('persona', new.user_id::text, new.user_id, new.data, array_remove(array[(j ->> 'created_by')::uuid, (j ->> 'profesional_id')::uuid, a], null));
      when 'user_routines' then
        perform public.anota_claves('persona', new.user_id::text, new.user_id, j -> 'routine_data', array_remove(array[(j ->> 'assigned_by')::uuid], null));
      when 'programas_guardados' then
        perform public.anota_claves('autor', new.created_by::text, new.created_by, new.data, array_remove(array[new.created_by], null));
      when 'routine_templates' then
        perform public.anota_claves('autor', new.created_by::text, new.created_by, new.data, array_remove(array[new.created_by], null));
        perform public.anota_claves('plantilla', new.id::text, null, new.data, array_remove(array[new.created_by], null), true);
      when 'vitrina_versiones' then
        select coach_id into a from public.vitrina_planes where id = new.vitrina_plan_id;
        perform public.anota_claves('version', new.vitrina_plan_id || ':' || new.n, null, new.data, array_remove(array[a], null), true);
      when 'vitrina_planes' then
        perform public.anota_claves('congelada', new.id::text, null, j -> 'biblioteca_congelada', '{}', true);
    end case;
  exception when others then
    raise warning 'claves_de_planes: % (%)', sqlerrm, tg_table_name; -- nunca estorba al guardar un plan
  end;
  return null;
end $$;
revoke all on function public.anota_claves_del_plan() from public, anon, authenticated;

create or replace trigger zz_anota_claves after insert or update of data, user_id on public.plans for each row execute function public.anota_claves_del_plan();
create or replace trigger zz_anota_claves after insert or update of routine_data, user_id on public.user_routines for each row execute function public.anota_claves_del_plan();
create or replace trigger zz_anota_claves after insert or update of data on public.programas_guardados for each row execute function public.anota_claves_del_plan();
create or replace trigger zz_anota_claves after insert or delete or update of data on public.routine_templates for each row execute function public.anota_claves_del_plan();
create or replace trigger zz_anota_claves after insert or delete or update of data on public.vitrina_versiones for each row execute function public.anota_claves_del_plan();
create or replace trigger zz_anota_claves after insert or delete or update of biblioteca_congelada on public.vitrina_planes for each row execute function public.anota_claves_del_plan();

-- Lo que ya existe.
select count(public.anota_claves('persona', p.user_id::text, p.user_id, p.data, array_remove(array[p.created_by, p.profesional_id, f.coach_id], null))) from public.plans p join public.profiles f on f.id = p.user_id;
select count(public.anota_claves('persona', p.user_id::text, p.user_id, p.data, array_remove(array[p.cambiada_por, p.profesional_id, f.coach_id], null))) from public.plan_versiones p join public.profiles f on f.id = p.user_id;
select count(public.anota_claves('persona', r.user_id::text, r.user_id, r.routine_data, array_remove(array[r.assigned_by], null))) from public.user_routines r;
select count(public.anota_claves('autor', g.created_by::text, g.created_by, g.data, array[g.created_by])) from public.programas_guardados g where g.created_by is not null;
select count(public.anota_claves('autor', g.created_by::text, g.created_by, g.data, array[g.created_by])) from public.routine_templates g where g.created_by is not null;
select count(public.anota_claves('plantilla', g.id::text, null, g.data, array_remove(array[g.created_by], null), true)) from public.routine_templates g;
select count(public.anota_claves('version', v.vitrina_plan_id || ':' || v.n, null, v.data, array_remove(array[p.coach_id], null), true)) from public.vitrina_versiones v join public.vitrina_planes p on p.id = v.vitrina_plan_id;
select count(public.anota_claves('congelada', p.id::text, null, p.biblioteca_congelada, '{}', true)) from public.vitrina_planes p where p.biblioteca_congelada is not null;

-- ───── quién soy y a quién atiendo ─────
-- Autores cuyo repertorio completo me toca: yo, Training Lab, mi coach y mi equipo.
create or replace function public.autores_a_la_vista() returns setof uuid language sql stable security definer set search_path = 'public' as $$
  with yo as (select id, coach_id from public.profiles where id = auth.uid() and coalesce(is_active, true))
  select id from yo
  union select p.id from public.profiles p, yo where p.is_owner
  union select coach_id from yo where coach_id is not null
  union select e.profesional_id from public.equipo e, yo where e.atleta_id = yo.id and e.estado = 'activo';
$$;
create or replace function public.gente_a_la_vista() returns setof uuid language sql stable security definer set search_path = 'public' as $$
  with yo as (select id, role from public.profiles where id = auth.uid() and coalesce(is_active, true))
  select id from yo
  union select p.id from public.profiles p, yo where yo.role = 'admin' and p.coach_id = yo.id
  union select e.atleta_id from public.equipo e, yo where yo.role = 'admin' and e.profesional_id = yo.id and e.estado = 'activo';
$$;
-- Los planes que esas personas empezaron o compraron (no cuenta un pago que nunca se hizo ni uno devuelto).
create or replace function public.compras_de_mi_gente() returns table (plan uuid, version integer, version_previa integer, coach uuid, viva boolean) language sql stable security definer set search_path = 'public' as $$
  select c.vitrina_plan_id, c.version_n, c.version_previa_n, c.coach_id, c.estado in ('activa', 'gracia') from public.compras c
   where c.atleta_id in (select public.gente_a_la_vista())
     and (c.estado in ('activa', 'gracia', 'vencida', 'por_armar') or (c.estado = 'cancelada' and c.acceso_listo_en is not null));
$$;
-- Ejercicios y videos que salen en los planes que me tocan, los haya hecho quien los haya hecho.
create or replace function public.claves_a_la_vista() returns setof text language sql stable security definer set search_path = 'public' as $$
  with yo as (select id, role from public.profiles where id = auth.uid() and coalesce(is_active, true)),
  co as materialized (select * from public.compras_de_mi_gente())
  select k.clave from public.claves_de_planes k where k.de = 'persona' and k.id in (select g::text from public.gente_a_la_vista() g)
  union select k.clave from public.claves_de_planes k, yo where yo.role = 'admin' and k.de = 'autor' and k.id = yo.id::text
  union select k.clave from public.claves_de_planes k join co on k.id in (co.plan || ':' || co.version, co.plan || ':' || co.version_previa) where k.de = 'version'
  union select k.clave from public.claves_de_planes k join public.vitrina_versiones v on k.id = v.vitrina_plan_id || ':' || v.n
          join public.vitrina_planes p on p.id = v.vitrina_plan_id join yo on p.coach_id = yo.id where k.de = 'version'
  union select k.clave from public.claves_de_planes k join co on co.viva and k.id = co.plan::text where k.de = 'congelada'
  union select k.clave from public.claves_de_planes k join public.routine_templates t on k.id = t.id::text, yo where k.de = 'plantilla' and t.demo
  union select k.clave from public.claves_de_planes k join public.routine_templates t on k.id = t.id::text
          join co on co.viva and co.coach = t.created_by join public.vitrina_planes p on p.id = co.plan and p.contenido = 'biblioteca'
         where k.de = 'plantilla' and t.kind = 'day' and (t.resumen ->> 'clase') = 'true';
$$;
-- De quién son los videos propios que salen en esos planes.
create or replace function public.autores_de_mis_planes() returns setof uuid language sql stable security definer set search_path = 'public' as $$
  select public.autores_a_la_vista()
  union select a from public.plans p, unnest(array[p.created_by, p.profesional_id]) a where a is not null and p.user_id in (select public.gente_a_la_vista())
  union select coach from public.compras_de_mi_gente() where coach is not null
  union select p.coach_id from public.profiles p where p.coach_id is not null and p.id in (select public.gente_a_la_vista())
  union select e.profesional_id from public.equipo e where e.estado = 'activo' and e.atleta_id in (select public.gente_a_la_vista());
$$;
-- Los videos de presentación de los planes publicados.
create or replace function public.videos_de_vitrina() returns setof text language sql stable security definer set search_path = 'public' as $$
  select video_url from public.vitrina_planes where video_url is not null and (estado = 'publicado' or coach_id = auth.uid());
$$;
revoke all on function public.gente_a_la_vista(), public.compras_de_mi_gente() from public, anon, authenticated;
revoke all on function public.autores_a_la_vista(), public.claves_a_la_vista(), public.autores_de_mis_planes(), public.videos_de_vitrina() from public, anon;
grant execute on function public.autores_a_la_vista(), public.claves_a_la_vista(), public.autores_de_mis_planes(), public.videos_de_vitrina() to authenticated;

-- ═════ PASO 6 · portadas y videos de los ejercicios ═════
alter policy exercise_media_select on public.exercise_media using (
  created_by = (select auth.uid())
  or (select public.is_master())
  or ((para_atleta is null or para_atleta = (select auth.uid()) or ((select public.is_admin()) and public.atiendo_a(para_atleta)))
      and (created_by in (select public.autores_a_la_vista())
        or (exercise_id::text in (select public.claves_a_la_vista()) and (created_by is null or created_by in (select public.autores_de_mis_planes())))))
);
alter policy video_posters_select on public.video_posters using (
  created_by = (select auth.uid())
  or (select public.is_master())
  or video_url in (select e.video_url from public.exercises e where e.video_url is not null)
  or video_url in (select e.video_link from public.exercises e where e.video_link is not null)
  or video_url in (select m.url from public.exercise_media m)
  or video_url in (select o.data ->> 'video_url' from public.exercise_overrides o where o.data ->> 'video_url' is not null)
  or video_url in (select public.claves_a_la_vista())
  or video_url in (select public.videos_de_vitrina())
);

-- ═════ PASO 7 · los ejercicios (el último) ═════
alter policy exercises_select_all_auth on public.exercises using (
  created_by = (select auth.uid())
  or (select public.is_master())
  or created_by in (select public.autores_a_la_vista())
  or id::text in (select public.claves_a_la_vista())
);

-- ═════ PASO 8 · el vigilante: qué tablas quedaron abiertas a cualquiera ═════
-- Lo usa scripts/prueba-tablas-abiertas.mjs. Abierta = sin candado por filas, con una regla de lectura que no pregunta quién eres, o una vista que se salta los candados.
create or replace function public.tablas_abiertas(p_permitidas text[] default '{}') returns text[] language sql stable security definer set search_path = 'public' as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}') from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f') and c.relname <> all (p_permitidas)
     and (has_any_column_privilege('anon', c.oid, 'select') or has_any_column_privilege('authenticated', c.oid, 'select'))
     and case when c.relkind in ('r', 'p') then
           not c.relrowsecurity or exists (
             select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'PERMISSIVE' and p.cmd in ('SELECT', 'ALL')
                and p.roles && array['public', 'anon', 'authenticated']::name[]
                and coalesce(p.qual, 'true') !~ '(auth\.(uid|jwt)|is_master|is_admin|my_coach_id|atiendo_a|es_mi_atleta|en_mi_equipo|me_atiende|_a_la_vista)')
         else not coalesce(c.reloptions @> array['security_invoker=true'] or c.reloptions @> array['security_invoker=on'], false) end;
$$;
revoke all on function public.tablas_abiertas(text[]) from public;
grant execute on function public.tablas_abiertas(text[]) to anon, authenticated;
