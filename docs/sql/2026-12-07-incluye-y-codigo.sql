-- LO QUE INCLUYE CADA ATLETA Y EL CÓDIGO = USUARIO (7 dic 2026).
--
-- Antes: quien entraba por invitación o con el código del coach SIEMPRE tenía chat y revisión de técnica (vinculo_escribible /
-- vinculo_tecnica: el coach principal y el equipo con origen 'equipo' siempre pasaban). Ahora el coach decide, como en la vitrina:
--   · al invitar a una persona (invitar-atleta guarda la fila con origen 'invitacion');
--   · para quien se una con su código (dos ajustes en su perfil; cada unión guarda la fila con origen 'codigo');
--   · después, desde el perfil del atleta (cambia_lo_que_incluye).
-- Sin fila, todo sigue activo: los atletas que ya existen no cambian. La técnica necesita el chat (check en la tabla y en el perfil).
--
-- Y el código de TODOS los coaches pasa a ser su usuario (se puede editar con cambia_mi_codigo). Un código no puede ser igual al usuario
-- ni al código de otra persona, y un usuario no puede ser igual al código de otra (sin distinguir mayúsculas). Los links y QR con el
-- código viejo de 6 letras dejan de servir: aceptado.
-- Pruebas: scripts/prueba-incluye-y-codigo.sql (se corre dentro de una transacción que se deshace).

-- ── 1 · Lo que incluye cada vínculo atleta-profesional ───────────────────────────────────────────────────────────────────────────
create table if not exists public.vinculo_incluye (
  atleta_id uuid not null references public.profiles(id) on delete cascade,
  profesional_id uuid not null references public.profiles(id) on delete cascade,
  chat boolean not null default true,
  tecnica boolean not null default true,
  -- 'invitacion' | 'codigo'; null = se cambió desde el perfil de un atleta que ya existía (sin dato de cómo llegó).
  origen text check (origen is null or origen in ('invitacion', 'codigo')),
  creado_en timestamptz not null default now(),
  primary key (atleta_id, profesional_id),
  constraint vinculo_incluye_tecnica_con_chat check (not tecnica or chat)
);
create index if not exists vinculo_incluye_profesional_idx on public.vinculo_incluye (profesional_id);

alter table public.vinculo_incluye enable row level security;
-- Solo se lee (el atleta, el profesional de la fila, su coach principal y el master). Nadie escribe desde la app: solo las funciones de abajo
-- (security definer) y el servidor con la llave de servicio.
drop policy if exists vinculo_incluye_leer on public.vinculo_incluye;
create policy vinculo_incluye_leer on public.vinculo_incluye for select to authenticated using (
  atleta_id = (select auth.uid()) or profesional_id = (select auth.uid()) or public.is_master()
  or exists (select 1 from public.profiles pr where pr.id = atleta_id and pr.coach_id = (select auth.uid()))
);
revoke insert, update, delete, truncate on public.vinculo_incluye from anon, authenticated;
revoke all on public.vinculo_incluye from anon;
grant select on public.vinculo_incluye to authenticated;

-- Lo que incluye el código de cada coach (por defecto todo: así no cambia nada para quien entra hoy).
alter table public.profiles add column if not exists codigo_chat boolean not null default true;
alter table public.profiles add column if not exists codigo_tecnica boolean not null default true;
alter table public.profiles drop constraint if exists profiles_codigo_tecnica_con_chat;
alter table public.profiles add constraint profiles_codigo_tecnica_con_chat check (not codigo_tecnica or codigo_chat);

-- ── 2 · Chat y técnica: si hay fila, manda; si no, true. La rama de compras no cambia ───────────────────────────────────────────
create or replace function public.vinculo_escribible(a uuid, p uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select public.hay_vinculo(a, p) and (
       ((exists (select 1 from public.profiles where id = a and coach_id = p)
         or exists (select 1 from public.equipo where atleta_id = a and profesional_id = p and estado = 'activo' and origen = 'equipo'))
        and coalesce((select i.chat from public.vinculo_incluye i where i.atleta_id = a and i.profesional_id = p), true))
    or exists (select 1 from public.compras c join public.vitrina_planes v on v.id = c.vitrina_plan_id
                where c.atleta_id = a and c.coach_id = p and c.estado in ('activa', 'gracia') and v.chat)
  );
$function$;

create or replace function public.vinculo_tecnica(a uuid, p uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select public.hay_vinculo(a, p) and (
       ((exists (select 1 from public.profiles where id = a and coach_id = p)
         or exists (select 1 from public.equipo where atleta_id = a and profesional_id = p and estado = 'activo' and origen = 'equipo'))
        and coalesce((select i.tecnica from public.vinculo_incluye i where i.atleta_id = a and i.profesional_id = p), true))
    or exists (select 1 from public.compras c join public.vitrina_planes v on v.id = c.vitrina_plan_id
                where c.atleta_id = a and c.coach_id = p and c.estado in ('activa', 'gracia') and v.tecnica)
  );
$function$;

-- ── 3 · Unirse con el código: guarda lo que incluye el código del coach EN ESE MOMENTO ──────────────────────────────────────────
create or replace function public.anota_union_por_codigo(p_atleta uuid, p_profesional uuid)
 returns void language sql security definer set search_path to 'public'
as $function$
  insert into public.vinculo_incluye (atleta_id, profesional_id, chat, tecnica, origen)
  select p_atleta, p.id, p.codigo_chat, p.codigo_tecnica and p.codigo_chat, 'codigo'
    from public.profiles p where p.id = p_profesional
  on conflict (atleta_id, profesional_id) do update
    set chat = excluded.chat, tecnica = excluded.tecnica, origen = 'codigo', creado_en = now();
$function$;
revoke all on function public.anota_union_por_codigo(uuid, uuid) from public, anon, authenticated;
grant execute on function public.anota_union_por_codigo(uuid, uuid) to service_role;

-- El coach principal cambia lo que incluye ESE atleta (perfil del atleta). Técnica necesita chat.
create or replace function public.cambia_lo_que_incluye(p_atleta uuid, p_chat boolean, p_tecnica boolean)
 returns public.vinculo_incluye language plpgsql security definer set search_path to 'public'
as $function$
declare yo uuid := auth.uid(); chat boolean := coalesce(p_chat, true) or coalesce(p_tecnica, false); tec boolean; fila public.vinculo_incluye;
begin
  if yo is null or not public.cuenta_activa() then raise exception 'Necesitas entrar a tu cuenta'; end if;
  if not exists (select 1 from public.profiles where id = p_atleta and coach_id = yo) then
    raise exception 'Solo el coach principal de esta persona puede cambiar lo que incluye';
  end if;
  tec := coalesce(p_tecnica, false) and chat;
  insert into public.vinculo_incluye (atleta_id, profesional_id, chat, tecnica, origen)
  values (p_atleta, yo, chat, tec, null)
  on conflict (atleta_id, profesional_id) do update set chat = excluded.chat, tecnica = excluded.tecnica
  returning * into fila;
  return fila;
end $function$;
revoke all on function public.cambia_lo_que_incluye(uuid, boolean, boolean) from public, anon;
grant execute on function public.cambia_lo_que_incluye(uuid, boolean, boolean) to authenticated;

-- ── 4 · El código es el usuario ─────────────────────────────────────────────────────────────────────────────────────────────────
-- ¿Este nombre de usuario está libre? Ni el usuario ni el código de otra persona (sin distinguir mayúsculas).
create or replace function public.nombre_libre(p_usuario text, p_excepto uuid default null)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select not exists (
    select 1 from public.profiles
     where id is distinct from coalesce(p_excepto, auth.uid())
       and (lower(username) = lower(btrim(coalesce(p_usuario, ''))) or lower(codigo_coach) = lower(btrim(coalesce(p_usuario, '')))));
$function$;
revoke all on function public.nombre_libre(text, uuid) from public, anon;
grant execute on function public.nombre_libre(text, uuid) to authenticated, service_role;

-- ¿Este código sirve para mí? Formato y que no sea el usuario ni el código de otra persona.
create or replace function public.codigo_libre(p_codigo text)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select btrim(coalesce(p_codigo, '')) ~ '^[A-Za-z0-9_.]{3,30}$' and public.nombre_libre(p_codigo, auth.uid());
$function$;
revoke all on function public.codigo_libre(text) from public, anon;
grant execute on function public.codigo_libre(text) to authenticated;

-- Cambiar el propio código (la hoja «Editar» de «Tu código»). Desde la app no se puede cambiar directo (proteger_columnas_de_perfil).
create or replace function public.cambia_mi_codigo(p_codigo text)
 returns text language plpgsql security definer set search_path to 'public'
as $function$
declare yo uuid := auth.uid(); nuevo text := btrim(coalesce(p_codigo, ''));
begin
  if yo is null or not public.cuenta_activa() then raise exception 'Necesitas entrar a tu cuenta'; end if;
  if not exists (select 1 from public.profiles where id = yo and role = 'admin') then raise exception 'Solo un coach tiene código'; end if;
  if nuevo !~ '^[A-Za-z0-9_.]{3,30}$' then raise exception 'El código debe tener 3-30 caracteres: letras, números, _ o .'; end if;
  if not public.nombre_libre(nuevo, yo) then raise exception 'Ese código ya está en uso'; end if;
  update public.profiles set codigo_coach = nuevo where id = yo;
  return nuevo;
end $function$;
revoke all on function public.cambia_mi_codigo(text) from public, anon;
grant execute on function public.cambia_mi_codigo(text) to authenticated;

-- Un coach nuevo empieza con su usuario como código.
create or replace function public.pon_codigo_coach()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if new.role = 'admin' and new.codigo_coach is null then
    new.codigo_coach := new.username;
  end if;
  return new;
end;
$function$;

-- El código y el usuario se cuidan juntos (corre DESPUÉS de proteger_columnas_de_perfil: los disparadores van en orden alfabético).
--   · Si cambia el usuario y el código era igual al usuario anterior, el código cambia con él.
--   · El código: 3-30 caracteres (letras, números, _ y punto) y distinto del usuario y del código de otra persona.
--   · El usuario: distinto del código de otra persona.
create or replace function public.cuida_codigo_y_usuario()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if tg_op = 'UPDATE' and new.username is distinct from old.username
     and old.codigo_coach is not null and lower(old.codigo_coach) = lower(old.username)
     and new.codigo_coach is not distinct from old.codigo_coach then
    new.codigo_coach := new.username;
  end if;
  if new.username is not null and (tg_op = 'INSERT' or new.username is distinct from old.username)
     and exists (select 1 from public.profiles where id <> new.id and lower(codigo_coach) = lower(new.username)) then
    raise exception 'Ese nombre de usuario ya está en uso';
  end if;
  if new.codigo_coach is not null and (tg_op = 'INSERT' or new.codigo_coach is distinct from old.codigo_coach) then
    if new.codigo_coach !~ '^[A-Za-z0-9_.]{3,30}$' then
      raise exception 'El código debe tener 3-30 caracteres: letras, números, _ o .';
    end if;
    if exists (select 1 from public.profiles where id <> new.id
                and (lower(username) = lower(new.codigo_coach) or lower(codigo_coach) = lower(new.codigo_coach))) then
      raise exception 'Ese código ya está en uso';
    end if;
  end if;
  return new;
end $function$;
drop trigger if exists profiles_r_codigo_y_usuario on public.profiles;
create trigger profiles_r_codigo_y_usuario before insert or update on public.profiles
  for each row execute function public.cuida_codigo_y_usuario();

-- El código no se cambia directo desde la app: solo con cambia_mi_codigo (o siguiendo al usuario, más abajo en la cadena de disparadores).
create or replace function public.proteger_columnas_de_perfil()
 returns trigger language plpgsql set search_path to 'public'
as $function$
declare
  quien uuid := auth.uid();
  libres text[] := array['full_name', 'alta_en', 'updated_at'];
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.email is distinct from old.email then
    raise exception 'El correo de la cuenta solo se cambia con el código que te llega al correo';
  end if;

  if public.is_master() then
    return new;
  end if;

  if new.coach_id is distinct from old.coach_id then
    raise exception 'Solo el administrador puede cambiar a quién atiende o entrena una cuenta';
  end if;

  if new.codigo_coach is distinct from old.codigo_coach then
    raise exception 'El código se cambia desde «Tu código»';
  end if;

  if quien is distinct from old.id
     and (to_jsonb(new) - libres) is distinct from (to_jsonb(old) - libres) then
    raise exception 'Solo puedes cambiar el nombre y el alta de tus atletas';
  end if;

  return new;
end;
$function$;

-- Buscar por referencia: el código o el usuario, sin distinguir mayúsculas.
create or replace function public.coach_por_referencia(p_ref text)
 returns uuid language sql stable security definer set search_path to 'public'
as $function$
  select id
    from public.profiles
   where role = 'admin'
     and length(btrim(coalesce(p_ref, ''))) > 0
     and (lower(codigo_coach) = lower(btrim(p_ref)) or lower(username) = lower(btrim(p_ref)))
   order by (lower(codigo_coach) = lower(btrim(p_ref))) desc
   limit 1;
$function$;

-- Unirse con el código (atleta con cuenta): ahora guarda lo que incluye el código del coach.
create or replace function public.agregar_a_mi_equipo(p_ref text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare yo uuid := auth.uid(); mi public.profiles; pro uuid;
begin
  if yo is null or not public.cuenta_activa() then raise exception 'Necesitas entrar a tu cuenta'; end if;
  select * into mi from public.profiles where id = yo;
  if mi.role = 'admin' then raise exception 'Este código es para atletas: tú ya eres profesional'; end if;
  pro := public.coach_por_referencia(p_ref);
  if pro is null then raise exception 'No encontramos a nadie con ese código o usuario'; end if;
  if pro = mi.coach_id then raise exception 'Esa persona ya es tu coach'; end if;
  if mi.coach_id is null then
    update public.profiles set coach_id = pro where id = yo;
    perform public.anota_union_por_codigo(yo, pro);
    return jsonb_build_object('tipo', 'principal', 'profesional_id', pro);
  end if;
  insert into public.equipo (atleta_id, profesional_id, estado, invitado_por, aceptado_en)
  values (yo, pro, 'activo', yo, now())
  on conflict (atleta_id, profesional_id) do update
    set estado = 'activo', aceptado_en = now(), quitado_en = null, alta_en = null,
        invitado_por = excluded.invitado_por, aviso_coach_visto_en = null;
  perform public.anota_union_por_codigo(yo, pro);
  return jsonb_build_object('tipo', 'equipo', 'profesional_id', pro);
end $function$;

-- La bienvenida de quien entra con Google: el usuario no puede ser el código de otra persona, y unirse con código guarda lo que incluye.
create or replace function public.completar_mi_perfil(p_usuario text, p_tipo text, p_nombre text default null::text, p_profesion text default null::text, p_coach_usuario text default null::text, p_genero text default null::text)
 returns public.profiles language plpgsql security definer set search_path to 'public'
as $function$
declare
  yo uuid := auth.uid();
  mio public.profiles;
  v_coach uuid := null;
  usuario text := btrim(coalesce(p_usuario, ''));
  coach_ref text := btrim(coalesce(p_coach_usuario, ''));
  fila public.profiles;
begin
  if yo is null then
    raise exception 'Necesitas una sesión para esto';
  end if;

  select * into mio from public.profiles where id = yo;
  if mio is null then
    raise exception 'No encontramos tu perfil';
  end if;

  -- UNA SOLA VEZ. Si el perfil ya está completo, esta función no es una puerta
  -- de atrás para cambiarse el rol: ahí solo manda el master.
  if mio.perfil_completo then
    raise exception 'Tu cuenta ya está creada';
  end if;

  if usuario !~ '^[a-zA-Z0-9_.]{3,30}$' then
    raise exception 'El usuario debe tener 3-30 caracteres (letras, números, _ o .)';
  end if;

  if not public.nombre_libre(usuario, yo) then
    raise exception 'Ese nombre de usuario ya está en uso';
  end if;

  if p_tipo not in ('athlete', 'coach') then
    raise exception 'Tipo de cuenta no válido';
  end if;

  -- Acepta el código del coach o su usuario, lo que le sea más cómodo.
  if p_tipo = 'athlete' and coach_ref <> '' then
    v_coach := public.coach_por_referencia(coach_ref);
    if v_coach is null then
      raise exception 'No encontramos ningún entrenador con "%"', coach_ref;
    end if;
  end if;

  perform set_config('app.completando_perfil', 'on', true);

  update public.profiles set
    username = usuario,
    full_name = coalesce(nullif(btrim(coalesce(p_nombre, '')), ''), full_name),
    role = case when p_tipo = 'coach' then 'admin' else 'user' end,
    profesion = case when p_tipo = 'coach' then nullif(btrim(coalesce(p_profesion, '')), '') else null end,
    coach_id = v_coach,
    genero = case when p_genero in ('h', 'm') then p_genero else null end,
    perfil_completo = true,
    updated_at = now()
  where id = yo
  returning * into fila;

  perform set_config('app.completando_perfil', 'off', true);

  if v_coach is not null then
    perform public.anota_union_por_codigo(yo, v_coach);
  end if;

  return fila;
end;
$function$;

-- El usuario provisional (invitar-atleta, Google) tampoco puede ser el código de otra persona.
create or replace function public.handle_new_user()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  base text;
  intento text;
  n int := 1;
begin
  base := coalesce(nullif(new.raw_user_meta_data->>'username', ''), split_part(new.email, '@', 1));
  base := lower(regexp_replace(base, '[^a-zA-Z0-9_.]', '_', 'g'));
  base := left(nullif(base, ''), 24);
  if base is null then base := 'usuario'; end if;

  intento := base;
  while exists (select 1 from public.profiles where lower(username) = intento or lower(codigo_coach) = intento) loop
    n := n + 1;
    intento := left(base, 20) || n::text;
  end loop;

  insert into public.profiles (id, username, email, full_name, role)
  values (
    new.id,
    intento,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    'user'
  );
  return new;
end;
$function$;

-- Migración: el código de todos los coaches es su usuario. Único sin distinguir mayúsculas.
drop index if exists public.profiles_codigo_coach_unico;
update public.profiles set codigo_coach = username where role = 'admin' and username is not null;
create unique index profiles_codigo_coach_unico on public.profiles (lower(codigo_coach)) where codigo_coach is not null;

-- El generador de códigos de 6 letras ya no se usa.
drop function if exists public.codigo_coach_libre();
