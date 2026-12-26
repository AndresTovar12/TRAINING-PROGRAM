-- SEGURIDAD (26 dic 2026). SOLO AGREGA: funciones, dos tablas, disparadores y una tarea. Nada existente se quita ni se renombra; las versiones ya instaladas siguen igual.
-- Pruebas: `scripts/prueba-seguridad-base.mjs` (reglas) y `scripts/simultaneo-seguridad.mjs` (50 peticiones a la vez contra un Postgres de verdad, en local).

-- ── 1. CÓDIGOS DE 6 DÍGITOS ─────────────────────────────────────────────────────────────────────────────────────────
-- El intento se gasta ANTES de comparar y en un solo paso: 50 peticiones a la vez → solo 5 reciben la fila. Sin fila = no hay nada que comparar.
create or replace function public.gasta_intento_previo(p_correo text)
returns table (codigo_hash text, intentos integer)
language sql volatile security definer set search_path = '' as $$
  update public.codigos_previos c set intentos = c.intentos + 1
   where c.correo = p_correo and c.intentos < 5 and c.expira_en > clock_timestamp() and c.usado_en is null and c.verificado_en is null
  returning c.codigo_hash, c.intentos;
$$;

create or replace function public.gasta_intento_de_correo(p_cuenta uuid)
returns table (codigo_hash text, intentos integer, correo text)
language sql volatile security definer set search_path = '' as $$
  update public.codigos_de_correo c set intentos = c.intentos + 1
   where c.user_id = p_cuenta and c.intentos < 5 and c.expira_en > clock_timestamp()
  returning c.codigo_hash, c.intentos, c.correo;
$$;

-- ── 2. FRENOS DE USO ────────────────────────────────────────────────────────────────────────────────────────────────
-- Aparta el lugar y cuenta en un solo paso, con un candado por clave. `p_usos`: [{ambito, clave, limite, segundos}]. O caben todos, o no se aparta ninguno.
-- Los candados se piden siempre en el mismo orden: dos peticiones que comparten claves no se traban entre sí.
create or replace function public.aparta_usos(p_usos jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u record; ids bigint[] := '{}'; nuevo bigint; van integer;
begin
  if jsonb_typeof(p_usos) is distinct from 'array' or jsonb_array_length(p_usos) = 0 then raise exception 'Faltan los usos'; end if;
  for u in select distinct x.ambito, x.clave from jsonb_to_recordset(p_usos) as x(ambito text, clave text) order by 1, 2 loop
    perform pg_advisory_xact_lock(hashtextextended(u.ambito || '|' || u.clave, 0));
  end loop;
  for u in select * from jsonb_to_recordset(p_usos) as x(ambito text, clave text, limite integer, segundos integer) loop
    select count(*) into van from public.frenos_de_uso f
     where f.ambito = u.ambito and f.clave = u.clave and f.creado_en > clock_timestamp() - make_interval(secs => u.segundos);
    if van >= u.limite then return jsonb_build_object('ok', false, 'lleno', u.ambito); end if;
  end loop;
  for u in select * from jsonb_to_recordset(p_usos) as x(ambito text, clave text) loop
    insert into public.frenos_de_uso (ambito, clave, creado_en) values (u.ambito, u.clave, clock_timestamp()) returning id into nuevo;
    ids := ids || nuevo;
  end loop;
  return jsonb_build_object('ok', true, 'ids', to_jsonb(ids));
end $$;

-- Libera los lugares apartados (entró bien: ese intento no cuenta).
create or replace function public.suelta_usos(p_ids bigint[])
returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.frenos_de_uso where id = any (p_ids);
$$;

-- ── 4a. CLAVES DE CONFIRMACIÓN DEL CONECTOR ─────────────────────────────────────────────────────────────────────────
-- La primera llamada enseña qué va a pasar y da una clave; la segunda, con esa clave y los MISMOS datos, lo hace. Un solo uso, 10 minutos. Se guardan huellas, no la clave.
create table if not exists public.claves_de_confirmacion (
  clave_hash text primary key,
  cuenta uuid not null references auth.users(id) on delete cascade,
  herramienta text not null,
  datos_hash text not null,
  creada_en timestamptz not null default now(),
  vence_en timestamptz not null default now() + interval '10 minutes',
  usada_en timestamptz
);
create index if not exists claves_de_confirmacion_cuenta on public.claves_de_confirmacion (cuenta);
alter table public.claves_de_confirmacion enable row level security;
revoke all on public.claves_de_confirmacion from public, anon, authenticated;

create or replace function public.usa_clave_de_confirmacion(p_clave_hash text, p_cuenta uuid, p_herramienta text, p_datos_hash text)
returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.claves_de_confirmacion set usada_en = clock_timestamp()
   where clave_hash = p_clave_hash and cuenta = p_cuenta and herramienta = p_herramienta and datos_hash = p_datos_hash
     and usada_en is null and vence_en > clock_timestamp();
  return found;
end $$;

-- ── 5. REGISTRO DE ACTIVIDAD ────────────────────────────────────────────────────────────────────────────────────────
-- Quién, qué, a quién, cuándo y desde dónde. Nunca contraseñas, códigos ni contenido. Los nombres se copian: la cuenta puede dejar de existir.
create table if not exists public.registro_de_actividad (
  id bigint generated always as identity primary key,
  creado_en timestamptz not null default now(),
  quien uuid,
  quien_nombre text,
  accion text not null check (char_length(accion) <= 40),
  a_quien uuid,
  a_quien_nombre text,
  desde text not null default 'servidor' check (desde in ('app', 'web', 'conector', 'servidor')),
  herramienta text check (char_length(herramienta) <= 60),
  resultado text not null default 'bien' check (resultado in ('bien', 'fallo')),
  detalle text check (char_length(detalle) <= 120),
  avisado_en timestamptz
);
create index if not exists registro_de_actividad_creado on public.registro_de_actividad (creado_en desc);
alter table public.registro_de_actividad enable row level security;
revoke all on public.registro_de_actividad from public, anon, authenticated;
grant select on public.registro_de_actividad to authenticated;
create policy "registro_de_actividad: solo el dueño lo lee" on public.registro_de_actividad
  for select to authenticated using ((select public.is_master()));

create or replace function public.nombre_para_registro(p uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select left(coalesce(nullif(btrim(full_name), ''), username), 80) from public.profiles where id = p;
$$;

create or replace function public.anota_actividad(
  p_quien uuid, p_accion text, p_a_quien uuid default null, p_a_quien_nombre text default null, p_desde text default 'servidor',
  p_herramienta text default null, p_resultado text default 'bien', p_detalle text default null, p_quien_nombre text default null)
returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.registro_de_actividad (quien, quien_nombre, accion, a_quien, a_quien_nombre, desde, herramienta, resultado, detalle)
  values (p_quien, coalesce(left(p_quien_nombre, 80), public.nombre_para_registro(p_quien)), p_accion,
          p_a_quien, coalesce(left(p_a_quien_nombre, 80), public.nombre_para_registro(p_a_quien)), p_desde, p_herramienta, p_resultado, left(p_detalle, 120));
$$;

-- Desde dónde llega la petición: el permiso de una IA trae `client_id`; la app del iPhone, su propio origen.
create or replace function public.desde_donde()
returns text
language plpgsql stable set search_path = '' as $$
declare origen text;
begin
  if coalesce(auth.jwt() ->> 'client_id', '') <> '' then return 'conector'; end if;
  origen := nullif(current_setting('request.headers', true), '')::jsonb ->> 'origin';
  return case when origen is null then 'servidor' when origen like 'capacitor://%' then 'app' else 'web' end;
exception when others then return 'servidor';
end $$;

-- Cambiar de coach, activar o desactivar y nombrar coach se anotan AQUÍ, venga el cambio de donde venga. Si anotar falla, el cambio sigue y queda el aviso en los registros del servidor.
create or replace function public.registra_cambios_de_cuenta()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare yo uuid := auth.uid(); de text := public.desde_donde(); mismo boolean;
begin
  mismo := yo is not null and yo = new.id;
  if new.is_active is distinct from old.is_active then
    perform public.anota_actividad(yo, case when coalesce(new.is_active, true) then 'activar_cuenta' else 'desactivar_cuenta' end, new.id, p_desde => de);
  end if;
  -- Quien termina de crear su cuenta escoge su tipo: eso no es un nombramiento. El alta de un coach desde el panel la anota `signup`.
  if new.role is distinct from old.role and yo is not null and coalesce(current_setting('app.completando_perfil', true), '') <> 'on' then
    perform public.anota_actividad(yo, case when new.role = 'admin' then 'hacer_coach' else 'quitar_coach' end, new.id, p_desde => de);
  elsif new.coach_id is distinct from old.coach_id and (old.coach_id is not null or (yo is not null and not mismo)) then
    perform public.anota_actividad(yo, 'cambiar_de_coach', new.id, p_desde => de,
      p_detalle => case when new.coach_id is null then 'Sin coach' else public.nombre_para_registro(new.coach_id) end);
  end if;
  return null;
exception when others then
  raise warning 'registro_de_actividad: no se pudo anotar el cambio de cuenta (%)', sqlerrm;
  return null;
end $$;

create trigger profiles_registro_de_actividad
  after update of coach_id, role, is_active on public.profiles
  for each row execute function public.registra_cambios_de_cuenta();

-- Correo al dueño: eliminar una cuenta, restablecer una contraseña o nombrar a un coach. Lo manda `avisa-actividad`; si no sale, la tarea de cada hora lo vuelve a intentar.
create or replace function public.pide_aviso_de_actividad()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisa-actividad', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);
  return null;
exception when others then
  raise warning 'registro_de_actividad: no se pudo pedir el aviso (%)', sqlerrm;
  return null;
end $$;

create trigger registro_de_actividad_avisa
  after insert on public.registro_de_actividad
  for each row when (new.resultado = 'bien' and new.accion in ('eliminar_cuenta', 'eliminar_mi_cuenta', 'restablecer_contrasena', 'hacer_coach', 'crear_coach'))
  execute function public.pide_aviso_de_actividad();

-- Lo viejo se limpia solo: el registro a los 12 meses, los frenos a los 2 días y las claves al día siguiente.
create or replace function public.limpia_seguridad()
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from public.registro_de_actividad where creado_en < now() - interval '12 months';
  delete from public.frenos_de_uso where creado_en < now() - interval '2 days';
  delete from public.claves_de_confirmacion where vence_en < now() - interval '1 day';
  if exists (select 1 from public.registro_de_actividad where avisado_en is null and resultado = 'bien' and creado_en > now() - interval '1 day'
              and accion in ('eliminar_cuenta', 'eliminar_mi_cuenta', 'restablecer_contrasena', 'hacer_coach', 'crear_coach')) then
    perform net.http_post(url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisa-actividad', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);
  end if;
end $$;

-- ── 4c. FALLAS DE LA APP ────────────────────────────────────────────────────────────────────────────────────────────
-- Cualquier cuenta puede escribir aquí sin pasar por la app: el servidor vuelve a quitar lo que podría ser un dato, y solo deja pasar los lugares con forma de código.
create or replace function public.limpia_falla()
returns trigger
language plpgsql set search_path = '' as $$
declare t text := coalesce(new.que, '');
begin
  t := regexp_replace(t, '[[:cntrl:]]+', ' ', 'g');
  t := regexp_replace(t, 'https?://\S+', '…', 'gi');
  t := regexp_replace(t, '[^\s@]+@[^\s@]+', '…', 'g');
  t := regexp_replace(t, '"[^"]*"?|''[^'']*''?|`[^`]*`?|«[^»]*»?|“[^”]*”?|‘[^’]*’?', '…', 'g');
  t := regexp_replace(t, '\d{4,}', '#', 'g');
  t := regexp_replace(t, '[^[:alnum:]áéíóúüñÁÉÍÓÚÜÑ\s_.,:;()<>#/$…=+*¿?¡!-]', '', 'g');
  t := btrim(regexp_replace(t, '\s+', ' ', 'g'));
  new.que := coalesce(nullif(left(t, 200), ''), 'Falla sin descripción');
  if new.donde !~ '^[A-Za-z0-9_.-]+:\d+:\d+( < [A-Za-z0-9_.-]+:\d+:\d+)*$' then new.donde := null; end if;
  if new.pantalla !~ '^[A-Za-z][A-Za-z_-]{0,29}$' then new.pantalla := null; end if;
  if new.version !~ '^[0-9A-Za-z.() -]{1,40}$' then new.version := null; end if;
  if new.ios !~ '^[0-9A-Za-z. ]{1,20}$' then new.ios := null; end if;
  new.recibido_en := now();
  return new;
end $$;

create trigger fallas_de_la_app_limpia
  before insert on public.fallas_de_la_app
  for each row execute function public.limpia_falla();

-- ── 7. TIPO DE CUENTA ───────────────────────────────────────────────────────────────────────────────────────────────
-- Una cuenta terminada no vuelve a «sin terminar» desde una sesión: así nadie vuelve a escoger entre atleta y coach. El servidor (invitaciones) sí puede.
create or replace function public.cuida_perfil_completo()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.perfil_completo is true and new.perfil_completo is distinct from true and current_user in ('authenticated', 'anon') then
    raise exception 'Tu cuenta ya está creada';
  end if;
  return new;
end $$;

create trigger profiles_cuida_perfil_completo
  before update of perfil_completo on public.profiles
  for each row execute function public.cuida_perfil_completo();

-- ── PERMISOS: nada de esto se llama desde una sesión ────────────────────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'gasta_intento_previo(text)', 'gasta_intento_de_correo(uuid)', 'aparta_usos(jsonb)', 'suelta_usos(bigint[])', 'usa_clave_de_confirmacion(text, uuid, text, text)',
    'nombre_para_registro(uuid)', 'anota_actividad(uuid, text, uuid, text, text, text, text, text, text)', 'limpia_seguridad()',
    'registra_cambios_de_cuenta()', 'pide_aviso_de_actividad()', 'limpia_falla()', 'cuida_perfil_completo()', 'desde_donde()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

select cron.schedule('limpia-seguridad', '23 * * * *', 'select public.limpia_seguridad()');
