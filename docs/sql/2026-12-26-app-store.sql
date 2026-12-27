-- CAMBIOS PARA LA APP STORE (26 dic 2026). Solo se agrega: nada de lo que usan las apps instaladas cambia de forma. Ver docs/app-store.md.
--   1. perfiles_bloqueados: a quién dejó de ver cada persona en Explorar.
--   2. apple_permisos: el permiso de «Continuar con Apple», para revocarlo al eliminar la cuenta. Solo lo lee el servidor.
--   3. Edad mínima: 13 años, con la fecha de México.
--   4. Palabras no permitidas en la vitrina.

-- ───────────────────────── 1. PERFILES BLOQUEADOS ─────────────────────────
-- Cerrada: nadie la lee ni la escribe directo. Cada quien solo pasa por sus tres funciones, así que un coach no puede averiguar quién lo bloqueó.
create table if not exists public.perfiles_bloqueados (
  persona_id uuid not null references public.profiles(id) on delete cascade,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (persona_id, coach_id),
  check (persona_id <> coach_id)
);
create index if not exists perfiles_bloqueados_coach on public.perfiles_bloqueados (coach_id);
alter table public.perfiles_bloqueados enable row level security;
revoke all on public.perfiles_bloqueados from public, anon, authenticated;
grant all on public.perfiles_bloqueados to service_role;

create or replace function public.bloquear_perfil(p_usuario text) returns void
language plpgsql security definer set search_path to '' as $f$
declare yo uuid := auth.uid(); c uuid;
begin
  if yo is null then raise exception 'Entra a tu cuenta para bloquear.'; end if;
  select id into c from public.profiles where lower(username) = lower(btrim(p_usuario)) and role = 'admin';
  if c is null then raise exception 'Esa página ya no existe.'; end if;
  if c = yo then raise exception 'No puedes bloquear tu propio perfil.'; end if;
  insert into public.perfiles_bloqueados (persona_id, coach_id) values (yo, c) on conflict do nothing;
end $f$;

create or replace function public.desbloquear_perfil(p_usuario text) returns void
language plpgsql security definer set search_path to '' as $f$
begin
  if auth.uid() is null then raise exception 'Entra a tu cuenta para desbloquear.'; end if;
  delete from public.perfiles_bloqueados b using public.profiles p
   where b.persona_id = auth.uid() and p.id = b.coach_id and lower(p.username) = lower(btrim(p_usuario));
end $f$;

create or replace function public.mis_perfiles_bloqueados() returns jsonb
language sql stable security definer set search_path to '' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('usuario', p.username, 'nombre', p.full_name, 'foto', p.avatar_url, 'profesion', p.profesion) order by b.creado_en desc), '[]'::jsonb)
    from public.perfiles_bloqueados b join public.profiles p on p.id = b.coach_id
   where b.persona_id = auth.uid() and p.role = 'admin';
$f$;

revoke all on function public.bloquear_perfil(text), public.desbloquear_perfil(text), public.mis_perfiles_bloqueados() from public, anon;
grant execute on function public.bloquear_perfil(text), public.desbloquear_perfil(text), public.mis_perfiles_bloqueados() to authenticated, service_role;

-- Explorar (la de hoy y la de las apps viejas): misma forma, sin los perfiles que esta persona bloqueó.
do $do$
declare f text; def text; antes text; quita text := E'\n         and not exists (select 1 from public.perfiles_bloqueados b where b.persona_id = auth.uid() and b.coach_id = p.id)';
begin
  foreach f in array array['public.explorar_vitrina(boolean)', 'public.explorar_publico()'] loop
    def := pg_get_functiondef(f::regprocedure);
    if position('perfiles_bloqueados' in def) > 0 then continue; end if;
    antes := 'where p.role = ''admin'' and coalesce(p.is_active, true)';
    if (length(def) - length(replace(def, antes, ''))) / length(antes) <> 1 then raise exception '% cambió: revisa el filtro a mano', f; end if;
    execute replace(def, antes, antes || quita);
  end loop;
end $do$;

-- ───────────────────────── 2. EL PERMISO DE APPLE ─────────────────────────
-- Un renglón por persona y por identificador (Training Lab, TL Completa o la web): Apple solo deja revocar con el mismo con que se obtuvo.
create table if not exists public.apple_permisos (
  user_id uuid not null references auth.users(id) on delete cascade,
  cliente text not null check (cliente in ('com.traininglabapp.app', 'com.traininglabapp.pruebas', 'com.traininglabapp.web')),
  permiso text not null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  primary key (user_id, cliente)
);
alter table public.apple_permisos enable row level security;
revoke all on public.apple_permisos from public, anon, authenticated;
grant all on public.apple_permisos to service_role;

-- ───────────────────────── 3. EDAD MÍNIMA ─────────────────────────
create or replace function public.tiene_la_edad_minima(p_fecha date) returns boolean
language sql stable set search_path to '' as $f$
  select extract(year from pg_catalog.age((now() at time zone 'America/Mexico_City')::date::timestamp, p_fecha::timestamp)) >= 13;
$f$;

-- Solo mira la fecha cuando CAMBIA: a las cuentas que ya existen no se les pide ni se les bloquea nada, y quien no manda fecha puede seguir registrándose.
create or replace function public.cuida_la_edad_minima() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if new.fecha_nacimiento is null then return new; end if;
  if tg_op = 'UPDATE' and new.fecha_nacimiento is not distinct from old.fecha_nacimiento then return new; end if;
  if not public.tiene_la_edad_minima(new.fecha_nacimiento) then
    raise exception 'Debes tener al menos 13 años para usar Training Lab.' using hint = 'MENOR_DE_EDAD';
  end if;
  return new;
end $f$;
drop trigger if exists profiles_edad_minima on public.profiles;
create trigger profiles_edad_minima before insert or update of fecha_nacimiento on public.profiles for each row execute function public.cuida_la_edad_minima();
revoke all on function public.tiene_la_edad_minima(date), public.cuida_la_edad_minima() from public, anon, authenticated;
grant execute on function public.tiene_la_edad_minima(date) to service_role;

-- ───────────────────────── 4. PALABRAS NO PERMITIDAS EN LA VITRINA ─────────────────────────
-- Se compara la palabra ENTERA (y su plural), sin mayúsculas ni acentos. La «ñ» se queda: «cono» es un cono de entrenamiento. Fuera a propósito: palabras que en un entreno son
-- normales («retrasado», «mamado», «culo») o que son apodos («Kike»).
create table if not exists public.palabras_no_permitidas (palabra text primary key);
alter table public.palabras_no_permitidas enable row level security;
revoke all on public.palabras_no_permitidas from public, anon, authenticated;
grant all on public.palabras_no_permitidas to service_role;
insert into public.palabras_no_permitidas (palabra) values
  ('puta'), ('puto'), ('putita'), ('putito'), ('putada'), ('hijoputa'), ('hijueputa'), ('hdp'), ('pendejo'), ('pendeja'), ('pendejada'), ('cabron'), ('cabrona'), ('cabrones'),
  ('chinga'), ('chingar'), ('chingada'), ('chingado'), ('chingadera'), ('chingatumadre'), ('verga'), ('vergazo'), ('mierda'), ('pinche'), ('culero'), ('culera'), ('coño'),
  ('joto'), ('maricon'), ('maricona'), ('marica'), ('gilipollas'), ('malparido'), ('malparida'), ('carajo'), ('follar'), ('puñetas'), ('puñetero'), ('ramera'),
  ('prostituta'), ('negrata'), ('sudaca'), ('nazi'), ('porno'), ('pornografia'), ('porn'), ('fuck'), ('fucker'), ('fucking'), ('fucked'), ('motherfucker'), ('shit'), ('bullshit'),
  ('bitch'), ('asshole'), ('cunt'), ('whore'), ('slut'), ('nigger'), ('nigga'), ('faggot')
on conflict do nothing;

create or replace function public.tiene_palabras_no_permitidas(p_texto text) returns boolean
language sql stable security definer set search_path to '' as $f$
  with limpio as (select translate(lower(coalesce(p_texto, '')), 'áàäâãéèëêíìïîóòöôõúùüû', 'aaaaaeeeeiiiiooooouuuu') t),
  palabras as (
    select distinct w from limpio, regexp_split_to_table(t || ' ' || translate(t, '013457@$', 'oieastas'), '[^a-z0-9ñ]+') w where w <> ''
  )
  select exists (select 1 from palabras x join public.palabras_no_permitidas n on x.w in (n.palabra, n.palabra || 's', n.palabra || 'es'));
$f$;

-- Todos los textos de un dato (los nombres y las notas de un plan), sin las direcciones de videos y fotos.
create or replace function public.textos_del_dato(p jsonb) returns text
language sql immutable set search_path to '' as $f$
  select string_agg(v #>> '{}', E'\n') from jsonb_path_query(coalesce(p, 'null'::jsonb), 'strict $.** ? (@.type() == "string")') v where v #>> '{}' !~* '^(https?|data|blob):';
$f$;

create or replace function public.exige_palabras_permitidas(p_texto text) returns void
language plpgsql stable security definer set search_path to '' as $f$
begin
  if public.tiene_palabras_no_permitidas(p_texto) then
    raise exception 'Este texto contiene palabras no permitidas. Modifícalo para continuar.' using hint = 'PALABRAS_NO_PERMITIDAS';
  end if;
end $f$;

create or replace function public.textos_del_plan_de_vitrina(v public.vitrina_planes) returns text
language sql stable set search_path to '' as $f$
  select concat_ws(E'\n', v.titulo, v.slug, v.descripcion, v.para_quien, v.para_ti_si, v.objetivo, v.nivel, array_to_string(v.deportes, ' '), array_to_string(v.equipo, ' '), public.textos_del_dato(v.cuestionario));
$f$;
create or replace function public.textos_del_perfil_publico(p public.profiles) returns text
language sql stable set search_path to '' as $f$
  select concat_ws(E'\n', p.full_name, p.profesion, p.bio, p.logros, p.certificaciones, public.textos_del_dato(p.redes));
$f$;

-- El plan de la vitrina: al crearlo, y cuando cambia alguno de sus textos. Lo que ya estaba publicado y no se toca, sigue igual.
create or replace function public.cuida_palabras_del_plan() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if tg_op = 'INSERT' or public.textos_del_plan_de_vitrina(new) is distinct from public.textos_del_plan_de_vitrina(old) then
    perform public.exige_palabras_permitidas(public.textos_del_plan_de_vitrina(new));
  end if;
  return new;
end $f$;
drop trigger if exists vitrina_planes_palabras on public.vitrina_planes;
create trigger vitrina_planes_palabras before insert or update on public.vitrina_planes for each row execute function public.cuida_palabras_del_plan();

-- Publicar (cada versión): el plan entero por dentro, los textos de la vitrina y los de la página del coach. Con «biblioteca», los nombres de sus clases.
create or replace function public.cuida_palabras_al_publicar() returns trigger
language plpgsql security definer set search_path to '' as $f$
declare v public.vitrina_planes%rowtype; c public.profiles%rowtype; clases text;
begin
  select * into v from public.vitrina_planes where id = new.vitrina_plan_id;
  select * into c from public.profiles where id = v.coach_id;
  if v.contenido = 'biblioteca' then
    select string_agg(concat_ws(E'\n', t.name, t.descripcion), E'\n') into clases from public.routine_templates t where t.created_by = v.coach_id and t.kind = 'day' and t.data ? 'clase';
  end if;
  perform public.exige_palabras_permitidas(concat_ws(E'\n', new.titulo, public.textos_del_dato(new.data), public.textos_del_plan_de_vitrina(v), public.textos_del_perfil_publico(c), clases));
  return new;
end $f$;
drop trigger if exists vitrina_versiones_palabras on public.vitrina_versiones;
create trigger vitrina_versiones_palabras before insert on public.vitrina_versiones for each row execute function public.cuida_palabras_al_publicar();

-- La página del coach: su nombre, su oficio, su biografía, sus logros, sus certificaciones y sus redes. Solo cuentas de coach ya hechas.
create or replace function public.cuida_palabras_del_perfil() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if old.role = 'admin' and old.perfil_completo is true and public.textos_del_perfil_publico(new) is distinct from public.textos_del_perfil_publico(old) then
    perform public.exige_palabras_permitidas(public.textos_del_perfil_publico(new));
  end if;
  return new;
end $f$;
drop trigger if exists profiles_palabras on public.profiles;
create trigger profiles_palabras before update of full_name, profesion, bio, logros, certificaciones, redes on public.profiles for each row execute function public.cuida_palabras_del_perfil();

create or replace function public.cuida_palabras_del_resultado() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if tg_op = 'INSERT' or (new.titulo, new.atleta) is distinct from (old.titulo, old.atleta) then
    perform public.exige_palabras_permitidas(concat_ws(E'\n', new.titulo, new.atleta));
  end if;
  return new;
end $f$;
drop trigger if exists resultados_palabras on public.resultados_de_atletas;
create trigger resultados_palabras before insert or update on public.resultados_de_atletas for each row execute function public.cuida_palabras_del_resultado();

-- Las clases de una biblioteca publicada salen solas en la vitrina: su nombre se revisa al guardarlas.
create or replace function public.cuida_palabras_de_la_clase() returns trigger
language plpgsql security definer set search_path to '' as $f$
begin
  if new.kind = 'day' and new.data ? 'clase'
     and (tg_op = 'INSERT' or (new.name, new.descripcion) is distinct from (old.name, old.descripcion) or not (old.data ? 'clase'))
     and exists (select 1 from public.vitrina_planes v where v.coach_id = new.created_by and v.contenido = 'biblioteca' and v.estado = 'publicado') then
    perform public.exige_palabras_permitidas(concat_ws(E'\n', new.name, new.descripcion));
  end if;
  return new;
end $f$;
drop trigger if exists routine_templates_palabras on public.routine_templates;
create trigger routine_templates_palabras before insert or update on public.routine_templates for each row execute function public.cuida_palabras_de_la_clase();

revoke all on function public.tiene_palabras_no_permitidas(text), public.textos_del_dato(jsonb), public.exige_palabras_permitidas(text),
  public.textos_del_plan_de_vitrina(public.vitrina_planes), public.textos_del_perfil_publico(public.profiles), public.cuida_palabras_del_plan(), public.cuida_palabras_al_publicar(),
  public.cuida_palabras_del_perfil(), public.cuida_palabras_del_resultado(), public.cuida_palabras_de_la_clase() from public, anon, authenticated;
grant execute on function public.tiene_palabras_no_permitidas(text), public.textos_del_dato(jsonb) to service_role;
