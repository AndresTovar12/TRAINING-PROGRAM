/* VERSIÓN 1, CON TODO GRATIS (21 dic 2026). Solo agrega: las funciones que usan las apps ya instaladas conservan su nombre, lo que reciben y la forma de lo que contestan.

   LA ETAPA (`ajustes_publicos.etapa`): 'gratis' (nadie paga) · 'probar' (solo las cuentas zz_, y solo entre ellas) · 'abierto' (todos). La cambia el dueño en Monetización.
   `ventas_abiertas` y `compra_apple` se quedan por las apps viejas, pero ya no se tocan a mano: el primero sigue a la etapa y el segundo está siempre apagado (disparador).

   UN PLAN GRATIS es una fila de `vitrina_planes` con `gratis = true` y precio 0. Un plan que ya tenía precio no cambia: conserva su precio y solo se ve donde se puede cobrar.
   Las apps llaman a las funciones nuevas SIN `p_con_precio`: contestan lo mismo en las tres posiciones del interruptor. */

-- 1. La etapa ---------------------------------------------------------------------------------------------------------------------------------
create or replace function public.etapa_de_cobros() returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select valor #>> '{}' from public.ajustes_publicos where clave = 'etapa'), 'gratis');
$$;

create or replace function public.cuida_etapa() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.clave = 'etapa' and coalesce(new.valor #>> '{}', '') not in ('gratis', 'probar', 'abierto') then raise exception 'Esa etapa no existe.'; end if;
  if new.clave = 'compra_apple' then new.valor := 'false'::jsonb; end if;
  if new.clave = 'ventas_abiertas' then new.valor := to_jsonb(public.etapa_de_cobros() = 'abierto'); end if;
  return new;
end $$;
drop trigger if exists ajustes_cuida_etapa on public.ajustes_publicos;
create trigger ajustes_cuida_etapa before insert or update on public.ajustes_publicos for each row execute function public.cuida_etapa();

create or replace function public.etapa_mueve_ventas() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  update public.ajustes_publicos set valor = 'false'::jsonb, actualizado_en = now() where clave in ('ventas_abiertas', 'compra_apple');
  return null;
end $$;
drop trigger if exists ajustes_etapa_mueve_ventas on public.ajustes_publicos;
create trigger ajustes_etapa_mueve_ventas after insert or update on public.ajustes_publicos for each row when (new.clave = 'etapa') execute function public.etapa_mueve_ventas();

insert into public.ajustes_publicos (clave, valor) values ('etapa', '"gratis"'::jsonb) on conflict (clave) do nothing;

-- Las cuentas de prueba son las que empiezan con zz_ (igual que `src/lib/cuentasDePrueba.js`).
create or replace function public.es_de_prueba(p uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select lower(username) like 'zz\_%' from public.profiles where id = p), false);
$$;
/* ¿Quien pregunta ve precios? (solo lo usa la web). */
create or replace function public.cobros_para_mi() returns boolean language sql stable security definer set search_path to 'public' as $$
  select case public.etapa_de_cobros() when 'abierto' then true when 'probar' then public.es_de_prueba(auth.uid()) else false end;
$$;
/* ¿Quien pregunta ve los precios de ESTE coach? En «Probar cobros», solo una zz_ viendo a otra zz_. */
create or replace function public.precios_a_la_vista(p_coach uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select case public.etapa_de_cobros() when 'abierto' then true when 'probar' then public.es_de_prueba(auth.uid()) and public.es_de_prueba(p_coach) else false end;
$$;
create or replace function public.cobros_posibles(p_coach uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.precios_a_la_vista(p_coach)
     and not exists (select 1 from public.profiles where id = p_coach and vitrina_suspendida)
     and (exists (select 1 from public.profiles where id = p_coach and is_owner)
       or exists (select 1 from public.cuentas_stripe where coach_id = p_coach and cobros_ok and depositos_ok));
$$;

-- 2. Planes gratis ----------------------------------------------------------------------------------------------------------------------------
alter table public.vitrina_planes add column if not exists gratis boolean not null default false;
alter table public.vitrina_planes drop constraint if exists vitrina_precio_minimo;
alter table public.vitrina_planes add constraint vitrina_precio_minimo check (
  case when gratis then precio_mxn = 0 else precio_mxn >= case when contenido in ('workout', 'clase', 'biblioteca') then 100 else 500 end end);

/* Un plan gratis se queda gratis: la app vieja, que manda un precio al guardar, no lo convierte en uno de paga ni truena. */
create or replace function public.vitrina_gratis_se_queda() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if old.gratis then new.gratis := true; new.precio_mxn := 0; end if;
  return new;
end $$;
drop trigger if exists vitrina_gratis_se_queda on public.vitrina_planes;
create trigger vitrina_gratis_se_queda before update on public.vitrina_planes for each row execute function public.vitrina_gratis_se_queda();

/* `publicar_plan`: publicar gratis no pide cuenta de cobro. Lo demás queda igual. */
do $$
declare d text := pg_get_functiondef('public.publicar_plan(uuid)'::regprocedure); n text;
begin
  n := replace(d, 'if public.ventas_abiertas() and not public.ventas_posibles(auth.uid()) then', 'if not v.gratis and public.ventas_abiertas() and not public.ventas_posibles(auth.uid()) then');
  n := replace(n, 'agrégale ejercicios o un video antes de venderlo.', 'agrégale ejercicios o un video antes de publicarlo.');
  if n not like '%not v.gratis and%' then raise exception 'publicar_plan cambió: revisa a mano'; end if;
  execute n;
end $$;

-- 3. Lo que se ve en público ------------------------------------------------------------------------------------------------------------------
/* La página del coach: lo de `perfil_publico`, solo con los planes que tocan. Sin ninguno, null (como quien no publica nada). */
create or replace function public.perfil_vitrina(p_usuario text, p_con_precio boolean default false) returns jsonb language sql stable security definer set search_path to 'public' as $$
  with c as (select id from public.profiles where username = lower(btrim(p_usuario)) and role = 'admin'),
  b as (select public.perfil_publico(p_usuario) as j, (p_con_precio and public.precios_a_la_vista((select id from c))) as cobra),
  pl as (
    select jsonb_agg(x.e || jsonb_build_object('gratis', v.gratis) order by x.o) as planes
      from b, jsonb_array_elements(b.j -> 'planes') with ordinality x(e, o)
      join public.vitrina_planes v on v.coach_id = (select id from c) and v.slug = x.e ->> 'slug'
     where v.gratis or b.cobra)
  select case when pl.planes is null then null else b.j || jsonb_build_object('planes', pl.planes, 'ventas', p_con_precio and public.cobros_posibles((select id from c))) end from b, pl;
$$;
/* La página de un plan. Con precio y sin poder cobrarse aquí, solo `{ con_precio: true }`: la app dice «Actualiza la app» y no viaja ningún precio. */
create or replace function public.plan_vitrina(p_usuario text, p_slug text, p_con_precio boolean default false) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case
    when b.j is null then null
    when v.gratis then b.j || jsonb_build_object('gratis', true, 'ventas', false)
    when p_con_precio and public.precios_a_la_vista(v.coach_id) then b.j || jsonb_build_object('gratis', false, 'ventas', public.cobros_posibles(v.coach_id))
    else jsonb_build_object('con_precio', true) end
  from (select public.plan_publico(p_usuario, p_slug) as j) b
  left join public.profiles p on p.username = lower(btrim(p_usuario)) and p.role = 'admin'
  left join public.vitrina_planes v on v.coach_id = p.id and v.slug = lower(btrim(p_slug));
$$;
/* Explorar con planes gratis. `explorar_publico` se queda como está para las apps viejas. Los coaches de prueba (zz_) solo los ven las cuentas de prueba y el dueño. */
create or replace function public.explorar_vitrina(p_con_precio boolean default false) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(c.fila order by c.fila ->> 'nombre'), '[]'::jsonb)
    from (
      select jsonb_build_object(
        'usuario', p.username, 'nombre', p.full_name, 'foto', p.avatar_url, 'profesion', p.profesion, 'disciplinas', to_jsonb(p.disciplinas),
        'n_planes', count(*), 'desde', min(v.precio_mxn),
        'deportes', (select coalesce(jsonb_agg(distinct d), '[]'::jsonb) from public.vitrina_planes v2, unnest(v2.deportes) d
                      where v2.coach_id = p.id and v2.estado = 'publicado' and (v2.gratis or (p_con_precio and public.cobros_posibles(p.id)))),
        'planes', jsonb_agg(jsonb_build_object(
          'slug', v.slug, 'titulo', v.titulo, 'foto', v.foto_url, 'tipo', v.tipo, 'precio', v.precio_mxn, 'gratis', v.gratis, 'contenido', v.contenido,
          'deportes', to_jsonb(v.deportes), 'nivel', v.nivel, 'objetivo', v.objetivo, 'recomendado', v.recomendado,
          'duracion_clase', nullif(ver.data #>> '{phases,0,weekData,0,days,0,clase,duracion}', '')::int,
          'n_clases', case when v.contenido = 'biblioteca' then (select count(*) from public.routine_templates t where t.created_by = v.coach_id and t.kind = 'day' and (t.resumen ->> 'clase') = 'true') else null end,
          'dias', (select count(distinct d ->> 'day') from jsonb_array_elements(coalesce(ver.data #> '{phases,0,weekData,0,days}', '[]'::jsonb)) d where d ->> 'cat' is distinct from 'off'),
          'semanas', coalesce((select sum(jsonb_array_length(coalesce(f -> 'weekData', '[]'::jsonb))) from jsonb_array_elements(ver.data -> 'phases') f), 0)
        ) order by v.publicada_en desc)
      ) as fila
        from public.profiles p
        join public.vitrina_planes v on v.coach_id = p.id and v.estado = 'publicado' and (v.gratis or (p_con_precio and public.cobros_posibles(p.id)))
        join public.vitrina_versiones ver on ver.vitrina_plan_id = v.id and ver.n = v.version_n
       where p.role = 'admin' and coalesce(p.is_active, true) and not p.vitrina_suspendida
         and (not public.es_de_prueba(p.id) or public.es_de_prueba(auth.uid()) or public.is_master())
       group by p.id
    ) c;
$$;

-- 4. «Empezar gratis» -------------------------------------------------------------------------------------------------------------------------
/* La única puerta para entrar sin pagar. Solo planes `gratis`; quien ya lo tiene recibe el que ya tiene. Es una compra de $0 que no vence sola. */
create or replace function public.empezar_gratis(p_usuario text, p_slug text) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare yo public.profiles%rowtype; c public.profiles%rowtype; v public.vitrina_planes%rowtype; id_ uuid;
begin
  select * into yo from public.profiles where id = auth.uid();
  if not found then raise exception 'Entra a tu cuenta para empezar este plan.'; end if;
  if yo.is_active is false then raise exception 'Tu cuenta está desactivada.'; end if;
  if yo.role <> 'user' then raise exception 'Para empezar un plan necesitas una cuenta de atleta.'; end if;
  select * into c from public.profiles where username = lower(btrim(p_usuario)) and role = 'admin' and coalesce(is_active, true) and not vitrina_suspendida;
  if not found then raise exception 'Este plan ya no está disponible.'; end if;
  select * into v from public.vitrina_planes where coach_id = c.id and slug = lower(btrim(p_slug)) and estado = 'publicado';
  if not found then raise exception 'Este plan ya no está disponible.'; end if;
  if not v.gratis then raise exception 'Este plan no es gratis.'; end if;
  -- Dos toques seguidos no hacen dos: se forman uno tras otro.
  perform pg_advisory_xact_lock(hashtextextended(yo.id::text || v.id::text, 0));
  select id into id_ from public.compras where atleta_id = yo.id and vitrina_plan_id = v.id and estado in ('activa', 'gracia', 'por_armar') order by creada_en desc limit 1;
  if found then return id_; end if;
  insert into public.compras (vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, version_n, canal, inicio, acceso_listo_en)
  values (v.id, yo.id, c.id, 'pago_unico', 'activa', 0, v.version_n, 'web', (now() at time zone 'America/Mexico_City')::date, now())
  returning id into id_;
  return id_;
end $$;

-- 5. Sin tope de atletas mientras no se cobra -------------------------------------------------------------------------------------------------
create or replace function public.limite_de_atletas(p uuid) returns integer language sql stable security definer set search_path to 'public' as $$
  select case
    when coalesce((select is_owner from public.profiles where id = p), false) then -1
    when public.etapa_de_cobros() = 'gratis' or (public.etapa_de_cobros() = 'probar' and not public.es_de_prueba(p)) then -1
    else coalesce(
      (select limite_atletas from public.profiles where id = p),
      (select (valor #>> '{}')::int from public.ajustes_publicos where clave = 'atletas_gratis'),
      5)
  end;
$$;

-- 6. Quitar a un atleta también le cierra el plan gratis de ese coach -------------------------------------------------------------------------
/* Un plan gratis no vence solo. Uno pagado NO se cierra aquí: se le seguiría cobrando sin dárselo. */
create or replace function public.quitar_atleta_de_mi_lista(atleta uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare fila jsonb; su_coach uuid; de_la_vitrina boolean;
begin
  select coach_id into su_coach from public.profiles where id = atleta;
  de_la_vitrina := exists (select 1 from public.compras c where c.atleta_id = atleta and c.coach_id = auth.uid() and c.precio_mxn = 0 and c.estado in ('activa', 'gracia', 'por_armar'));
  if not (public.is_master() or coalesce(su_coach = auth.uid(), false) or de_la_vitrina) then
    raise exception 'Esta persona no está en tu lista';
  end if;
  update public.compras c set estado = 'cancelada', cancelada_en = now(), actualizada_en = now()
   where c.atleta_id = atleta and c.precio_mxn = 0 and c.estado in ('activa', 'gracia', 'por_armar')
     and (c.coach_id = auth.uid() or (public.is_master() and not de_la_vitrina and c.coach_id = su_coach));
  -- Quien solo llegó por la vitrina puede tener su propio coach: a ese no se le quita.
  if coalesce(su_coach = auth.uid(), false) or (public.is_master() and not de_la_vitrina) then
    update public.profiles set coach_id = null where id = atleta;
  end if;
  select jsonb_build_object('id', id, 'coach_id', coach_id, 'is_active', is_active) into fila from public.profiles where id = atleta;
  return fila;
end $$;

-- 7. Reportar un plan o a un coach (regla 1.2 de Apple) ----------------------------------------------------------------------------------------
create table if not exists public.vitrina_reportes (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid references public.profiles(id) on delete set null,
  vitrina_plan_id uuid references public.vitrina_planes(id) on delete set null,
  reportado_por uuid references public.profiles(id) on delete set null,
  copia jsonb not null, -- lo que se veía al reportar: si el coach lo cambia o lo quita, aquí queda
  creado_en timestamptz not null default now()
);
alter table public.vitrina_reportes enable row level security;
drop policy if exists vitrina_reportes_ver on public.vitrina_reportes;
create policy vitrina_reportes_ver on public.vitrina_reportes for select to authenticated using (public.is_master());
revoke all on public.vitrina_reportes from anon, authenticated;
grant select on public.vitrina_reportes to authenticated;
create index if not exists vitrina_reportes_coach on public.vitrina_reportes (coach_id);
create index if not exists vitrina_reportes_plan on public.vitrina_reportes (vitrina_plan_id);
create index if not exists vitrina_reportes_quien on public.vitrina_reportes (reportado_por, creado_en);

create or replace function public.reportar_vitrina(p_usuario text, p_slug text default null) returns void language plpgsql security definer set search_path to 'public' as $$
declare c public.profiles%rowtype; v public.vitrina_planes%rowtype;
begin
  if auth.uid() is null then raise exception 'Entra a tu cuenta para reportar.'; end if;
  select * into c from public.profiles where username = lower(btrim(p_usuario)) and role = 'admin';
  if not found then raise exception 'Esa página ya no existe.'; end if;
  if nullif(btrim(coalesce(p_slug, '')), '') is not null then
    select * into v from public.vitrina_planes where coach_id = c.id and slug = lower(btrim(p_slug));
    if not found then raise exception 'Ese plan ya no existe.'; end if;
  end if;
  -- El mismo reporte dos veces en un día cuenta una; y nadie manda más de 20 al día.
  if exists (select 1 from public.vitrina_reportes r where r.reportado_por = auth.uid() and r.coach_id = c.id and r.vitrina_plan_id is not distinct from v.id and r.creado_en > now() - interval '1 day') then return; end if;
  if (select count(*) from public.vitrina_reportes r where r.reportado_por = auth.uid() and r.creado_en > now() - interval '1 day') >= 20 then raise exception 'Ya mandaste muchos reportes hoy.'; end if;
  insert into public.vitrina_reportes (coach_id, vitrina_plan_id, reportado_por, copia)
  values (c.id, v.id, auth.uid(), jsonb_strip_nulls(jsonb_build_object('usuario', c.username, 'nombre', c.full_name, 'bio', left(c.bio, 600), 'slug', v.slug, 'titulo', v.titulo, 'descripcion', left(v.descripcion, 600))));
end $$;

-- 8. Permisos ---------------------------------------------------------------------------------------------------------------------------------
revoke execute on function public.etapa_de_cobros(), public.cuida_etapa(), public.etapa_mueve_ventas(), public.vitrina_gratis_se_queda(), public.es_de_prueba(uuid), public.cobros_para_mi(),
  public.precios_a_la_vista(uuid), public.cobros_posibles(uuid), public.perfil_vitrina(text, boolean), public.plan_vitrina(text, text, boolean), public.explorar_vitrina(boolean),
  public.empezar_gratis(text, text), public.reportar_vitrina(text, text) from public, anon, authenticated;
grant execute on function public.cobros_para_mi(), public.perfil_vitrina(text, boolean), public.plan_vitrina(text, text, boolean) to anon, authenticated;
grant execute on function public.explorar_vitrina(boolean), public.empezar_gratis(text, text), public.reportar_vitrina(text, text) to authenticated;
