-- AJUSTES A LA VERSIÓN 1 (22 dic 2026). Ver docs/version-1-todo-gratis.md y docs/espacio-de-videos.md.
-- Solo agrega: ninguna función cambia de nombre ni de campos, así las apps ya instaladas siguen igual.
--   1. Videos sin límite total (`espacio_del_coach`).
--   2. «Almacenamiento»: quién pasa de 10 GB, solo para el dueño, con una notificación por coach.
--   3. Un atleta que su coach quitó no empieza otra vez sus planes gratis; con una invitación personal nueva, sí.
--   4. Nadie se pone un usuario «zz_»: esas cuentas solo las crea el dueño.

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 1. VIDEOS SIN LÍMITE TOTAL. Se quita la regla de 10 GB + 7 GB por cliente. Las apps instaladas leen `mi_espacio()`: mismos campos, sin límite.
create or replace function public.espacio_del_coach(p_coach uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'usado', (select coalesce(sum(mp.bytes), 0) from public.medios_peso mp where mp.coach_id = p_coach),
    'limite', null,
    'clientes', (select count(distinct c.atleta_id) from public.compras c where c.coach_id = p_coach and c.estado in ('activa', 'gracia')),
    'ilimitado', true,
    'base', 0,
    'por_cliente', 0
  );
$$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 2. ALMACENAMIENTO. Cuenta los videos que siguen en uso (un ejercicio, un video extra, una clase, un plan) o subidos hace menos de un día.
--    Las rutas en uso se sacan de una pasada; solo se mira a quien ya pasa de 10 GB contando todo. El dueño no sale en su propia lista.
create or replace function public.coaches_con_muchos_videos(p_coach uuid default null)
returns table (coach_id uuid, videos bigint, bytes bigint) language sql stable security definer set search_path to 'public' as $$
  with posibles as (
    select mp.coach_id from public.medios_peso mp join public.profiles p on p.id = mp.coach_id
     where mp.tipo like 'video/%' and not coalesce(p.is_owner, false) and (p_coach is null or mp.coach_id = p_coach)
     group by mp.coach_id having sum(mp.bytes) > 10000000000
  ), textos as (
    select e.created_by as de, concat_ws(' ', e.video_url, e.cover_image_url) as t from public.exercises e where e.created_by in (select x.coach_id from posibles x)
    union all select m.created_by, m.url from public.exercise_media m where m.created_by in (select x.coach_id from posibles x)
    union all select r.created_by, r.data::text from public.routine_templates r where r.created_by in (select x.coach_id from posibles x)
    union all select g.created_by, g.data::text from public.programas_guardados g where g.created_by in (select x.coach_id from posibles x)
    union all select pl.created_by, pl.data::text from public.plans pl where pl.created_by in (select x.coach_id from posibles x)
    union all select pl.profesional_id, pl.data::text from public.plans pl where pl.profesional_id in (select x.coach_id from posibles x)
  ), en_uso as (
    select distinct textos.de, m[1] as ruta from textos, regexp_matches(textos.t, '((?:videos|covers|media)/[A-Za-z0-9._-]+)', 'g') m
  )
  select mp.coach_id, count(*), sum(mp.bytes)::bigint
    from public.medios_peso mp
   where mp.coach_id in (select x.coach_id from posibles x) and mp.tipo like 'video/%'
     and (mp.creado_en > now() - interval '1 day' or exists (select 1 from en_uso u where u.de = mp.coach_id and u.ruta = mp.ruta))
   group by mp.coach_id having sum(mp.bytes) > 10000000000;
$$;
revoke all on function public.coaches_con_muchos_videos(uuid) from public, anon, authenticated;

-- La lista de la sección, de mayor a menor. Solo contesta al dueño.
create or replace function public.almacenamiento_de_coaches()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_master() then raise exception 'Solo el administrador puede ver esto'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'nombre', coalesce(nullif(btrim(p.full_name), ''), p.username), 'foto', p.avatar_url, 'videos', x.videos, 'bytes', x.bytes
    ) order by x.bytes desc), '[]'::jsonb)
    from public.coaches_con_muchos_videos() x join public.profiles p on p.id = x.coach_id
  );
end $$;
revoke all on function public.almacenamiento_de_coaches() from public, anon;
grant execute on function public.almacenamiento_de_coaches() to authenticated;

-- A quién ya se le avisó al dueño: una sola vez por coach. Nadie la lee ni la escribe desde la app.
create table if not exists public.almacenamiento_avisado (
  coach_id uuid primary key references public.profiles(id) on delete cascade,
  avisado_en timestamptz not null default now()
);
alter table public.almacenamiento_avisado enable row level security;
revoke all on public.almacenamiento_avisado from public, anon, authenticated;

-- Al anotar un video nuevo (`r2-upload`). Si el dueño aún no tiene un teléfono registrado no se da por avisado: se intenta con el siguiente video.
-- Un fallo aquí nunca detiene una subida.
create or replace function public.avisa_almacenamiento()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_dueno uuid; v_nombre text;
begin
  if coalesce(new.tipo, '') not like 'video/%' then return null; end if;
  if exists (select 1 from public.almacenamiento_avisado a where a.coach_id = new.coach_id) then return null; end if;
  if not exists (select 1 from public.coaches_con_muchos_videos(new.coach_id)) then return null; end if;
  v_dueno := public.master_id();
  if not exists (select 1 from public.dispositivos_push d where d.user_id = v_dueno) then return null; end if;
  insert into public.almacenamiento_avisado (coach_id) values (new.coach_id) on conflict do nothing;
  if not found then return null; end if;
  select coalesce(nullif(btrim(full_name), ''), username) into v_nombre from public.profiles where id = new.coach_id;
  insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos)
  values (v_dueno, 'almacenamiento', 'Almacenamiento', v_nombre || ' superó 10 GB de videos.', jsonb_build_object('tipo', 'almacenamiento'));
  perform net.http_post(
    url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  return null;
exception when others then
  raise warning 'avisa_almacenamiento: %', sqlerrm;
  return null;
end $$;
revoke all on function public.avisa_almacenamiento() from public, anon, authenticated;
create or replace trigger medios_peso_avisa_almacenamiento after insert on public.medios_peso for each row execute function public.avisa_almacenamiento();

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 3. UN ATLETA QUITADO NO VUELVE SOLO.
create table if not exists public.atletas_quitados (
  coach_id uuid not null references public.profiles(id) on delete cascade,
  atleta_id uuid not null references public.profiles(id) on delete cascade,
  quitado_en timestamptz not null default now(),
  primary key (coach_id, atleta_id)
);
create index if not exists atletas_quitados_atleta on public.atletas_quitados (atleta_id);
alter table public.atletas_quitados enable row level security;
revoke all on public.atletas_quitados from public, anon, authenticated;

create or replace function public.quitar_atleta_de_mi_lista(atleta uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare fila jsonb; su_coach uuid; de_la_vitrina boolean; de_quien uuid;
begin
  select coach_id into su_coach from public.profiles where id = atleta;
  de_la_vitrina := exists (select 1 from public.compras c where c.atleta_id = atleta and c.coach_id = auth.uid() and c.precio_mxn = 0 and c.estado in ('activa', 'gracia', 'por_armar'));
  if not (public.is_master() or coalesce(su_coach = auth.uid(), false) or de_la_vitrina) then
    raise exception 'Esta persona no está en tu lista';
  end if;
  update public.compras c set estado = 'cancelada', cancelada_en = now(), actualizada_en = now()
   where c.atleta_id = atleta and c.precio_mxn = 0 and c.estado in ('activa', 'gracia', 'por_armar')
     and (c.coach_id = auth.uid() or (public.is_master() and not de_la_vitrina and c.coach_id = su_coach));
  if coalesce(su_coach = auth.uid(), false) or (public.is_master() and not de_la_vitrina) then
    update public.profiles set coach_id = null where id = atleta;
  end if;
  -- De la lista de quién salió: la mía, o la de su coach cuando lo quita el dueño.
  de_quien := case when de_la_vitrina or su_coach = auth.uid() then auth.uid() else su_coach end;
  if de_quien is not null then
    insert into public.atletas_quitados (coach_id, atleta_id) values (de_quien, atleta)
    on conflict (coach_id, atleta_id) do update set quitado_en = now();
  end if;
  select jsonb_build_object('id', id, 'coach_id', coach_id, 'is_active', is_active) into fila from public.profiles where id = atleta;
  return fila;
end $$;

create or replace function public.empezar_gratis(p_usuario text, p_slug text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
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
  -- Su coach lo quitó: solo vuelve con una invitación personal nueva (`volver_con_invitacion`).
  if exists (select 1 from public.atletas_quitados q where q.coach_id = c.id and q.atleta_id = yo.id) then
    raise exception 'Este plan no está disponible para tu cuenta.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(yo.id::text || v.id::text, 0));
  select id into id_ from public.compras where atleta_id = yo.id and vitrina_plan_id = v.id and estado in ('activa', 'gracia', 'por_armar') order by creada_en desc limit 1;
  if found then return id_; end if;
  insert into public.compras (vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, version_n, canal, inicio, acceso_listo_en)
  values (v.id, yo.id, c.id, 'pago_unico', 'activa', 0, v.version_n, 'web', (now() at time zone 'America/Mexico_City')::date, now())
  returning id into id_;
  return id_;
end $$;

-- ¿Esta invitación es de un coach que había quitado a quien pregunta? `{ coach }` si puede volver con su misma cuenta; si no, null.
create or replace function public.invitacion_para_volver(p_token text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('coach', coalesce(nullif(btrim(c.full_name), ''), c.username))
    from public.invitaciones i
    join public.profiles r on r.id = i.atleta_id and r.coach_id = i.coach_id and coalesce(r.is_active, true) and not coalesce(r.perfil_completo, false)
    join public.profiles c on c.id = i.coach_id
    join public.atletas_quitados q on q.coach_id = i.coach_id and q.atleta_id = auth.uid()
    join public.profiles yo on yo.id = auth.uid() and yo.role = 'user' and coalesce(yo.is_active, true)
   where i.token = btrim(p_token) and i.usada_en is null;
$$;
revoke all on function public.invitacion_para_volver(text) from public, anon;
grant execute on function public.invitacion_para_volver(text) to authenticated;

-- Volver con la misma cuenta. La invitación apunta a una cuenta de relleno, que quizá ya tiene un plan armado: eso pasa a la cuenta de siempre
-- (lo mismo que hace `activar-invitacion` con una cuenta nueva) y la de relleno sale de la lista del coach.
create or replace function public.volver_con_invitacion(p_token text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  yo uuid := auth.uid(); mi public.profiles%rowtype; inv public.invitaciones%rowtype; relleno public.profiles%rowtype;
  principal boolean; su_coach uuid;
begin
  select * into inv from public.invitaciones where token = btrim(p_token) for update;
  if not found or inv.usada_en is not null or public.invitacion_para_volver(p_token) is null then
    raise exception 'Este link ya no sirve. Pídele uno nuevo a tu entrenador.';
  end if;
  select * into mi from public.profiles where id = yo for update;
  select * into relleno from public.profiles where id = inv.atleta_id for update;

  -- La de relleno sale primero: el tope de atletas del coach las contaría a las dos.
  perform set_config('app.completando_perfil', 'on', true);
  update public.profiles set coach_id = null, is_active = false where id = relleno.id;
  -- Si en este tiempo escogió otro coach principal, el que lo invita entra a su equipo.
  principal := mi.coach_id is null
    and not exists (select 1 from public.equipo e where e.atleta_id = yo and e.profesional_id = inv.coach_id and e.estado in ('activo', 'pendiente'));
  if principal then
    update public.profiles set coach_id = inv.coach_id, alta_en = null where id = yo;
  elsif mi.coach_id is distinct from inv.coach_id then
    insert into public.equipo (atleta_id, profesional_id, estado, origen, invitado_por, aceptado_en)
    values (yo, inv.coach_id, 'activo', 'equipo', inv.coach_id, now())
    on conflict (atleta_id, profesional_id) do update
      set estado = 'activo', origen = 'equipo', invitado_por = excluded.invitado_por, aceptado_en = now(), quitado_en = null, alta_en = null, aviso_coach_visto_en = null;
  end if;
  perform set_config('app.completando_perfil', 'off', true);
  select coach_id into su_coach from public.profiles where id = yo;

  -- Lo que el coach ya le preparó. Un plan activo suyo toma el lugar del que tenía de ese mismo coach (ese queda archivado, no se borra).
  update public.plans mio set status = 'archived'
   where mio.user_id = yo and mio.status = 'active'
     and exists (select 1 from public.plans n where n.user_id = relleno.id and n.status = 'active'
                  and mio.profesional_id is not distinct from (case when n.profesional_id is null and su_coach is distinct from inv.coach_id then inv.coach_id else n.profesional_id end));
  update public.plans set user_id = yo, profesional_id = case when profesional_id is null and su_coach is distinct from inv.coach_id then inv.coach_id else profesional_id end
   where user_id = relleno.id;
  update public.plan_versiones set user_id = yo, profesional_id = case when profesional_id is null and su_coach is distinct from inv.coach_id then inv.coach_id else profesional_id end
   where user_id = relleno.id;
  update public.user_routines set user_id = yo where user_id = relleno.id;
  update public.notas_consulta set atleta_id = yo where atleta_id = relleno.id;
  update public.mensajes set atleta_id = yo where atleta_id = relleno.id;
  update public.exercise_media set para_atleta = yo where para_atleta = relleno.id;
  update public.umbrales_atleta u set atleta_id = yo where u.atleta_id = relleno.id and not exists (select 1 from public.umbrales_atleta m where m.atleta_id = yo);
  update public.equipo e set atleta_id = yo
   where e.atleta_id = relleno.id and e.profesional_id <> inv.coach_id and e.profesional_id is distinct from su_coach
     and not exists (select 1 from public.equipo m where m.atleta_id = yo and m.profesional_id = e.profesional_id);
  -- Lo que incluye esta invitación (chat y técnica) manda sobre lo de antes.
  insert into public.vinculo_incluye (atleta_id, profesional_id, chat, tecnica, origen)
  select yo, v.profesional_id, v.chat, v.tecnica, v.origen from public.vinculo_incluye v where v.atleta_id = relleno.id and v.profesional_id = inv.coach_id
  on conflict (atleta_id, profesional_id) do update set chat = excluded.chat, tecnica = excluded.tecnica, origen = excluded.origen, creado_en = now();

  delete from public.atletas_quitados where coach_id = inv.coach_id and atleta_id = yo;
  update public.invitaciones set usada_en = now() where token = inv.token;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.volver_con_invitacion(text) from public, anon;
grant execute on function public.volver_con_invitacion(text) to authenticated;

-- Un plan de la vitrina de su propio coach principal: ya están vinculados y no se agrega al equipo (antes fallaba con «Esa persona ya es el coach principal»).
create or replace function public.compras_sincroniza_vinculo()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.coach_id is null then
    return null; -- el coach borró su cuenta: la compra sigue, pero no hay a quién dar de alta ni de baja
  end if;
  if new.estado in ('activa', 'gracia', 'por_armar') and (tg_op = 'INSERT' or old.estado is distinct from new.estado) then
    if exists (select 1 from public.profiles p where p.id = new.atleta_id and p.coach_id = new.coach_id) then return null; end if;
    insert into public.equipo (atleta_id, profesional_id, estado, origen, aceptado_en)
    values (new.atleta_id, new.coach_id, 'activo', 'compra', now())
    on conflict (atleta_id, profesional_id) do update set estado = 'activo', origen = 'compra', aceptado_en = now(), quitado_en = null
      where public.equipo.estado <> 'activo';
  elsif tg_op = 'UPDATE' and old.estado in ('activa', 'gracia', 'por_armar') and new.estado in ('vencida', 'reembolsada', 'cancelada') then
    if not exists (select 1 from public.compras c where c.atleta_id = new.atleta_id and c.coach_id = new.coach_id and c.id <> new.id and c.estado in ('activa', 'gracia', 'por_armar')) then
      update public.equipo set estado = 'quitado', quitado_en = now()
       where atleta_id = new.atleta_id and profesional_id = new.coach_id and origen = 'compra' and estado = 'activo';
    end if;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 4. «zz_» ES SOLO DEL DUEÑO. Las que ya existen se quedan. La consola de SQL (sin sesión) sí puede.
create or replace function public.cuida_usuario_de_prueba()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.username is null or lower(new.username) not like 'zz\_%' then return new; end if;
  if tg_op = 'UPDATE' and lower(new.username) is not distinct from lower(old.username) then return new; end if;
  if coalesce(current_setting('app.usuario_de_prueba', true), '') = 'on' or public.is_master() then return new; end if;
  if auth.uid() is null and coalesce(auth.role(), '') = '' then return new; end if;
  raise exception 'Ese nombre de usuario no está disponible';
end $$;
revoke all on function public.cuida_usuario_de_prueba() from public, anon, authenticated;
create or replace trigger profiles_usuario_de_prueba before insert or update on public.profiles for each row execute function public.cuida_usuario_de_prueba();

-- La cuenta nace sin el prefijo, venga de donde venga (registro directo, Google o Apple con un correo «zz_…»).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  base text;
  intento text;
  n int := 1;
begin
  base := coalesce(nullif(new.raw_user_meta_data->>'username', ''), split_part(new.email, '@', 1));
  base := lower(regexp_replace(base, '[^a-zA-Z0-9_.]', '_', 'g'));
  base := regexp_replace(base, '^(zz_+)+', '');
  base := left(nullif(base, ''), 24);
  if base is null then base := 'usuario'; end if;
  intento := base;
  while exists (select 1 from public.profiles where lower(username) = intento or lower(codigo_coach) = intento) loop
    n := n + 1;
    intento := left(base, 20) || n::text;
  end loop;
  insert into public.profiles (id, username, email, full_name, role)
  values (new.id, intento, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 'user');
  return new;
end $$;

-- El único camino para ponerlo: `signup`, cuando quien llama es el dueño con su sesión.
create or replace function public.pon_usuario_de_prueba(p_cuenta uuid, p_usuario text, p_dueno uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from public.profiles where id = p_dueno and is_owner and coalesce(is_active, true)) then
    raise exception 'Solo el administrador puede crear cuentas de prueba';
  end if;
  if lower(p_usuario) !~ '^zz_[a-z0-9_.]{1,27}$' then raise exception 'Usuario de prueba no válido'; end if;
  perform set_config('app.usuario_de_prueba', 'on', true);
  update public.profiles set username = lower(p_usuario) where id = p_cuenta;
  perform set_config('app.usuario_de_prueba', 'off', true);
end $$;
revoke all on function public.pon_usuario_de_prueba(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.pon_usuario_de_prueba(uuid, text, uuid) to service_role;
