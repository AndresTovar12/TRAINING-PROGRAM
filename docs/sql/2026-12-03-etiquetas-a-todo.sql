-- ETIQUETAS: LO QUE CAMBIA EL COACH LLEGA A TODO, MENOS A LO COMPRADO (3 dic 2026, Andrés: «quiero que lo que yo cambie en mis etiquetas afecte a todo
-- menos a lo que alguien ya compró»). Cierra 4 huecos de docs/etiquetas-que-pasa.md:
--   1. La VITRINA: se reescriben las versiones publicadas que nadie compró. Una versión que alguien compró (pagada o vigente) no se toca.
--   2. Los planes de SUS atletas aunque los haya creado otro (su coach anterior): el programa principal del atleta (sin profesional_id).
--   3. Una propia borrada y vuelta a crear con el mismo nombre: sus sesiones viejas (con el id de la borrada) se reconocen por nombre.
--   4. Una sesión NUEVA con una etiqueta de la app que el coach editó (Gym por defecto): nace con su versión, la guarde quien la guarde (un disparador).

drop function if exists public.edita_etiqueta(text, uuid, text, jsonb);
drop function if exists public.tl_reetiqueta(jsonb, text, text, text, text, jsonb);

-- p_vivos: los ids de las etiquetas propias que existen (hueco 3). p_solo_sin_copia: solo las sesiones que aún no llevan copia (hueco 4).
create or replace function public.tl_reetiqueta(j jsonb, p_modo text, p_slug text, p_tipo_id text, p_viejo text, p_nuevo jsonb,
  p_vivos text[] default null, p_solo_sin_copia boolean default false)
returns jsonb language plpgsql immutable as $$
declare
  r jsonb;
  coincide boolean;
  v_id text;
begin
  if jsonb_typeof(j) = 'array' then
    select coalesce(jsonb_agg(public.tl_reetiqueta(e, p_modo, p_slug, p_tipo_id, p_viejo, p_nuevo, p_vivos, p_solo_sin_copia) order by o), '[]'::jsonb)
      into r from jsonb_array_elements(j) with ordinality as x(e, o);
    return r;
  elsif jsonb_typeof(j) <> 'object' then
    return j;
  end if;
  select coalesce(jsonb_object_agg(key, case when jsonb_typeof(value) in ('object', 'array')
           then public.tl_reetiqueta(value, p_modo, p_slug, p_tipo_id, p_viejo, p_nuevo, p_vivos, p_solo_sin_copia) else value end), '{}'::jsonb)
    into r from jsonb_each(j);
  if not (r ? 'cat' and (r ? 'day' or r ? 'name' or r ? 'exercises' or r ? 'tramos' or r ? 'hibrido' or r ? 'deporte')) then
    return r;
  end if;
  if p_modo = 'app' then
    coincide := r->>'cat' = p_slug and (not p_solo_sin_copia or coalesce(btrim(r->>'catNombre'), '') = '');
  else
    v_id := coalesce(r->>'catTipoId', '');
    coincide := r->>'cat' = 'otro' and (
      v_id = p_tipo_id
      or ((v_id = '' or (p_vivos is not null and not (v_id = any (p_vivos)))) and public.tl_norm(r->>'catNombre') = public.tl_norm(p_viejo)));
  end if;
  if not coincide then return r; end if;
  if p_modo = 'app' and p_nuevo is null then
    return r - 'catNombre' - 'catColor' - 'catIcono';
  end if;
  r := r || jsonb_build_object('catNombre', btrim(p_nuevo->>'nombre'), 'catColor', p_nuevo->>'color', 'catIcono', p_nuevo->'icono');
  if p_modo = 'propio' then r := r || jsonb_build_object('catTipoId', p_tipo_id); end if;
  return r;
end $$;

create or replace function public.edita_etiqueta(p_modo text, p_tipo_id uuid, p_slug text, p_nuevo jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_quien uuid := auth.uid();
  v_viejo text;
  v_vivos text[];
  n_planes integer := 0;
  n_programas integer := 0;
  n_rutinas integer := 0;
  n_vitrina integer := 0;
begin
  if v_quien is null then raise exception 'Tu sesión expiró. Vuelve a entrar.'; end if;
  if p_nuevo is not null and coalesce(btrim(p_nuevo->>'nombre'), '') = '' then raise exception 'Falta el nombre.'; end if;

  if p_modo = 'propio' then
    if p_nuevo is null then raise exception 'Falta el nombre.'; end if;
    select nombre into v_viejo from public.session_types where id = p_tipo_id and coach_id = v_quien for update;
    if not found then raise exception 'Esa etiqueta no es tuya.'; end if;
    update public.session_types
      set nombre = btrim(p_nuevo->>'nombre'), color = p_nuevo->>'color', icono = nullif(p_nuevo->>'icono', '')
      where id = p_tipo_id;
    select array_agg(id::text) into v_vivos from public.session_types where coach_id = v_quien;
  elsif p_modo = 'app' then
    if p_slug is null or p_slug = 'off' then raise exception 'Esa etiqueta no se cambia.'; end if;
    insert into public.user_app_state (user_id, data) values (v_quien, '{}'::jsonb) on conflict (user_id) do nothing;
    update public.user_app_state
      set data = jsonb_set(coalesce(data, '{}'::jsonb), '{ui:tipos-editados}',
            case when p_nuevo is null then coalesce(data->'ui:tipos-editados', '{}'::jsonb) - p_slug
                 else coalesce(data->'ui:tipos-editados', '{}'::jsonb) || jsonb_build_object(p_slug,
                   jsonb_build_object('nombre', btrim(p_nuevo->>'nombre'), 'color', p_nuevo->>'color', 'icono', p_nuevo->'icono')) end, true),
          updated_at = now()
      where user_id = v_quien;
  else
    raise exception 'Modo desconocido.';
  end if;

  -- Renombrar una etiqueta NO le manda «Plan actualizado» al atleta (ver avisa_cambio_de_plan); y el disparador de la copia no estorba (tl_copia_de_la_app).
  perform set_config('tl.solo_etiqueta', '1', true);

  -- Sus planes, los que creó para otros, y el programa principal de SUS atletas aunque lo haya creado otro (hueco 2).
  with x as (
    select id, public.tl_reetiqueta(data, p_modo, p_slug, p_tipo_id::text, v_viejo, p_nuevo, v_vivos) as nuevo
    from public.plans p
    where p.created_by = v_quien or p.user_id = v_quien
       or (p.profesional_id is null and p.user_id in (select a.id from public.profiles a where a.coach_id = v_quien))
  )
  update public.plans p set data = x.nuevo from x where p.id = x.id and x.nuevo is distinct from p.data;
  get diagnostics n_planes = row_count;

  with x as (
    select id, public.tl_reetiqueta(data, p_modo, p_slug, p_tipo_id::text, v_viejo, p_nuevo, v_vivos) as nuevo
    from public.programas_guardados where created_by = v_quien
  )
  update public.programas_guardados p set data = x.nuevo from x where p.id = x.id and x.nuevo is distinct from p.data;
  get diagnostics n_programas = row_count;

  with x as (
    select id, public.tl_reetiqueta(data, p_modo, p_slug, p_tipo_id::text, v_viejo, p_nuevo, v_vivos) as nuevo
    from public.routine_templates where created_by = v_quien
  )
  update public.routine_templates p set data = x.nuevo from x where p.id = x.id and x.nuevo is distinct from p.data;
  get diagnostics n_rutinas = row_count;

  -- La vitrina (hueco 1): cada versión publicada de SUS planes que nadie compró. Comprada = pagada o vigente (activa, en gracia o por armar),
  -- sea la versión que compró o la que tenía antes de actualizarse.
  with x as (
    select vv.vitrina_plan_id, vv.n, public.tl_reetiqueta(vv.data, p_modo, p_slug, p_tipo_id::text, v_viejo, p_nuevo, v_vivos) as nuevo
    from public.vitrina_versiones vv join public.vitrina_planes vp on vp.id = vv.vitrina_plan_id
    where vp.coach_id = v_quien
      and not exists (
        select 1 from public.compras c
        where c.vitrina_plan_id = vv.vitrina_plan_id and vv.n in (c.version_n, c.version_previa_n)
          and (c.pagada_en is not null or c.estado in ('activa', 'gracia', 'por_armar')))
  )
  update public.vitrina_versiones vv set data = x.nuevo from x
    where vv.vitrina_plan_id = x.vitrina_plan_id and vv.n = x.n and x.nuevo is distinct from vv.data;
  get diagnostics n_vitrina = row_count;

  perform set_config('tl.solo_etiqueta', '0', true);
  return jsonb_build_object('planes', n_planes, 'programas', n_programas, 'rutinas', n_rutinas, 'vitrina', n_vitrina);
end $$;
revoke all on function public.edita_etiqueta(text, uuid, text, jsonb) from public, anon;
grant execute on function public.edita_etiqueta(text, uuid, text, jsonb) to authenticated;

-- Hueco 4: una sesión con una etiqueta de la app que su coach editó, y sin copia, nace con la versión del coach. Lo hace la base al guardar, venga de
-- donde venga (el editor, la IA, «Agregar otra sesión» con Gym por defecto). Solo agrega la copia que falta: nunca cambia una que ya está.
create or replace function public.tl_copia_de_la_app()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_editados jsonb;
  k text;
begin
  if coalesce(current_setting('tl.solo_etiqueta', true), '') = '1' or new.data is null or new.created_by is null then return new; end if;
  select data->'ui:tipos-editados' into v_editados from public.user_app_state where user_id = new.created_by;
  if v_editados is null or jsonb_typeof(v_editados) <> 'object' or v_editados = '{}'::jsonb then return new; end if;
  for k in select jsonb_object_keys(v_editados) loop
    if k <> 'off' then
      new.data := public.tl_reetiqueta(new.data, 'app', k, null, null, v_editados->k, null, true);
    end if;
  end loop;
  return new;
exception when others then
  raise warning 'tl_copia_de_la_app: %', sqlerrm;
  return new;
end $$;

drop trigger if exists tl_copia_de_la_app on public.plans;
create trigger tl_copia_de_la_app before insert or update of data on public.plans for each row execute function public.tl_copia_de_la_app();
drop trigger if exists tl_copia_de_la_app on public.programas_guardados;
create trigger tl_copia_de_la_app before insert or update of data on public.programas_guardados for each row execute function public.tl_copia_de_la_app();
drop trigger if exists tl_copia_de_la_app on public.routine_templates;
create trigger tl_copia_de_la_app before insert or update of data on public.routine_templates for each row execute function public.tl_copia_de_la_app();

-- «Neural» en la vitrina: las 3 versiones de «PROGRAMA WR PROFESIONAL» no las compró nadie (3 pruebas canceladas sin pagar): pasan a la «speed» de
-- @andrestovar_admin como lo demás. Respaldo antes, en la misma tabla de respaldo.
insert into public.respaldo_neural_2026_12_03 (tabla, fila_id, data)
select 'vitrina_versiones:' || vv.n, vv.vitrina_plan_id, vv.data from public.vitrina_versiones vv
where jsonb_path_exists(vv.data, 'lax $.** ? (@.cat == "speed")')
on conflict do nothing;

create or replace function public.tl_speed_a_propia(j jsonb, p_tipo_id text, p_icono text)
returns jsonb language plpgsql immutable as $$
declare r jsonb;
begin
  if jsonb_typeof(j) = 'array' then
    select coalesce(jsonb_agg(public.tl_speed_a_propia(e, p_tipo_id, p_icono) order by o), '[]'::jsonb) into r from jsonb_array_elements(j) with ordinality as x(e, o);
    return r;
  elsif jsonb_typeof(j) <> 'object' then
    return j;
  end if;
  select coalesce(jsonb_object_agg(key, case when jsonb_typeof(value) in ('object', 'array') then public.tl_speed_a_propia(value, p_tipo_id, p_icono) else value end), '{}'::jsonb)
    into r from jsonb_each(j);
  if r->>'cat' = 'speed' then
    r := r || jsonb_build_object('cat', 'otro', 'catNombre', 'speed', 'catColor', '#5DA0FF', 'catIcono', p_icono, 'catTipoId', p_tipo_id);
  end if;
  return r;
end $$;

update public.vitrina_versiones vv
  set data = public.tl_speed_a_propia(vv.data, (select id::text from public.session_types where coach_id = '11111111-1111-1111-1111-111111111111' and nombre = 'speed'), 'rayo')
  where jsonb_path_exists(vv.data, 'lax $.** ? (@.cat == "speed")')
    and not exists (
      select 1 from public.compras c
      where c.vitrina_plan_id = vv.vitrina_plan_id and vv.n in (c.version_n, c.version_previa_n)
        and (c.pagada_en is not null or c.estado in ('activa', 'gracia', 'por_armar')));

drop function public.tl_speed_a_propia(jsonb, text, text);
