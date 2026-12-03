-- EDITAR ETIQUETAS (3 dic 2026, aprobado por Andrés). Ver src/lib/etiquetas.js (la misma regla en JS) y src/features/admin/useTiposDeSesion.js.
--
-- Editar una etiqueta cambia su copia en TODAS las sesiones del coach que la usan: sus planes (los suyos y los de sus atletas), Mis planes (programas,
-- rutinas y workouts). NO cambia las copias que otros compraron en la vitrina: esas viven en `vitrina_versiones` y no se tocan.
-- Todo en UNA función: o se escriben todas o ninguna (si algo falla, la base deshace todo).

-- 1) El nombre normalizado, igual que `normaliza` de src/lib/iconosDeTipo.js (sin acentos, minúsculas, sin espacios a los lados).
create or replace function public.tl_norm(t text)
returns text language sql immutable as $$
  select btrim(lower(translate(coalesce(t, ''), 'ÁÉÍÓÚÜÑÀÈÌÒÙÄËÏÖáéíóúüñàèìòùäëïö', 'AEIOUUNAEIOUAEIOaeiouunaeiouaeio')))
$$;

-- 2) Recorre cualquier jsonb y cambia la copia de la etiqueta en cada SESIÓN (un objeto con `cat` y algo de día) que la lleve.
--    p_modo 'propio': cat 'otro' y (catTipoId = p_tipo_id, o sin catTipoId y el nombre ANTERIOR); se le escribe también su catTipoId.
--    p_modo 'app':    cat = p_slug; con p_nuevo null («Volver al original») se quita la copia.
create or replace function public.tl_reetiqueta(j jsonb, p_modo text, p_slug text, p_tipo_id text, p_viejo text, p_nuevo jsonb)
returns jsonb language plpgsql immutable as $$
declare
  r jsonb;
  coincide boolean;
begin
  if jsonb_typeof(j) = 'array' then
    select coalesce(jsonb_agg(public.tl_reetiqueta(e, p_modo, p_slug, p_tipo_id, p_viejo, p_nuevo) order by o), '[]'::jsonb)
      into r from jsonb_array_elements(j) with ordinality as x(e, o);
    return r;
  elsif jsonb_typeof(j) <> 'object' then
    return j;
  end if;
  select coalesce(jsonb_object_agg(key, case when jsonb_typeof(value) in ('object', 'array')
           then public.tl_reetiqueta(value, p_modo, p_slug, p_tipo_id, p_viejo, p_nuevo) else value end), '{}'::jsonb)
    into r from jsonb_each(j);
  if not (r ? 'cat' and (r ? 'day' or r ? 'name' or r ? 'exercises' or r ? 'tramos' or r ? 'hibrido' or r ? 'deporte')) then
    return r;
  end if;
  if p_modo = 'app' then
    coincide := r->>'cat' = p_slug;
  else
    coincide := r->>'cat' = 'otro' and (
      case when coalesce(r->>'catTipoId', '') <> '' then r->>'catTipoId' = p_tipo_id
           else public.tl_norm(r->>'catNombre') = public.tl_norm(p_viejo) end);
  end if;
  if not coincide then return r; end if;
  if p_modo = 'app' and p_nuevo is null then
    return r - 'catNombre' - 'catColor' - 'catIcono';
  end if;
  r := r || jsonb_build_object('catNombre', btrim(p_nuevo->>'nombre'), 'catColor', p_nuevo->>'color', 'catIcono', p_nuevo->'icono');
  if p_modo = 'propio' then r := r || jsonb_build_object('catTipoId', p_tipo_id); end if;
  return r;
end $$;

-- 3) Lo que llama la app. Devuelve cuántas filas cambió.
create or replace function public.edita_etiqueta(p_modo text, p_tipo_id uuid, p_slug text, p_nuevo jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_quien uuid := auth.uid();
  v_viejo text;
  n_planes integer := 0;
  n_programas integer := 0;
  n_rutinas integer := 0;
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

  -- Renombrar una etiqueta NO le manda «Plan actualizado» al atleta (ver avisa_cambio_de_plan).
  perform set_config('tl.solo_etiqueta', '1', true);

  with x as (
    select id, public.tl_reetiqueta(data, p_modo, p_slug, p_tipo_id::text, v_viejo, p_nuevo) as nuevo
    from public.plans where created_by = v_quien or user_id = v_quien
  )
  update public.plans p set data = x.nuevo from x where p.id = x.id and x.nuevo is distinct from p.data;
  get diagnostics n_planes = row_count;

  with x as (
    select id, public.tl_reetiqueta(data, p_modo, p_slug, p_tipo_id::text, v_viejo, p_nuevo) as nuevo
    from public.programas_guardados where created_by = v_quien
  )
  update public.programas_guardados p set data = x.nuevo from x where p.id = x.id and x.nuevo is distinct from p.data;
  get diagnostics n_programas = row_count;

  with x as (
    select id, public.tl_reetiqueta(data, p_modo, p_slug, p_tipo_id::text, v_viejo, p_nuevo) as nuevo
    from public.routine_templates where created_by = v_quien
  )
  update public.routine_templates p set data = x.nuevo from x where p.id = x.id and x.nuevo is distinct from p.data;
  get diagnostics n_rutinas = row_count;

  perform set_config('tl.solo_etiqueta', '0', true);
  return jsonb_build_object('planes', n_planes, 'programas', n_programas, 'rutinas', n_rutinas);
end $$;
revoke all on function public.edita_etiqueta(text, uuid, text, jsonb) from public, anon;
grant execute on function public.edita_etiqueta(text, uuid, text, jsonb) to authenticated;

-- 4) El aviso «Plan actualizado» no sale por un cambio de etiqueta (una sola línea nueva: `tl.solo_etiqueta`).
create or replace function public.avisa_cambio_de_plan()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_quien uuid := auth.uid();
  v_anterior timestamptz;
  v_cubierta boolean;
  v_nuevo boolean;
  v_sigue boolean;
begin
  if new.status is distinct from 'active' then return new; end if;
  -- Editar una etiqueta reescribe su copia en todas las sesiones del coach (edita_etiqueta): no es un cambio del plan para el atleta.
  if coalesce(current_setting('tl.solo_etiqueta', true), '') = '1' then return new; end if;
  if tg_op = 'UPDATE' and new.data is not distinct from old.data and new.title is not distinct from old.title and old.status is not distinct from new.status then
    return new;
  end if;
  if v_quien is not null and v_quien = new.user_id then return new; end if;
  if not jsonb_path_exists(coalesce(new.data, '{}'::jsonb), '$.phases[*].weekData[*].days[*]') then return new; end if;

  v_nuevo := tg_op = 'INSERT' or old.status is distinct from 'active' or new.title is distinct from old.title;
  select ultimo_cambio_en, cubierta into v_anterior, v_cubierta from public.avisos_plan_tanda where user_id = new.user_id and plan_id = new.id;
  v_sigue := v_anterior is not null and now() - v_anterior < interval '15 minutes';

  if v_nuevo then
    insert into public.avisos_plan_tanda (user_id, plan_id, ultimo_cambio_en, pendiente, cubierta, quien)
    values (new.user_id, new.id, now(), false, true, v_quien)
    on conflict (user_id, plan_id) do update set ultimo_cambio_en = now(), pendiente = false, cubierta = true, quien = excluded.quien;

    -- Sale un minuto después: para entonces la app del coach ya guardó en qué semana empieza el atleta y la función puede decir bien
    -- «Tu primera sesión es hoy» (ver supabase/functions/avisos-push/primeraSesion.ts).
    insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos, enviar_desde)
    values (
      new.user_id, 'plan_nuevo', 'Plan asignado', 'Tu nuevo plan ya está disponible.',
      jsonb_build_object('tipo', 'plan', 'plan_id', new.id), now() + interval '60 seconds'
    );
    perform net.http_post(
      url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{"espera": 65}'::jsonb,
      timeout_milliseconds := 120000
    );
    return new;
  end if;

  insert into public.avisos_plan_tanda (user_id, plan_id, ultimo_cambio_en, pendiente, cubierta, quien)
  values (new.user_id, new.id, now(), true, false, v_quien)
  on conflict (user_id, plan_id) do update set
    ultimo_cambio_en = now(),
    cubierta = case when v_sigue then coalesce(v_cubierta, false) else false end,
    pendiente = not (case when v_sigue then coalesce(v_cubierta, false) else false end),
    quien = coalesce(excluded.quien, avisos_plan_tanda.quien);
  return new;
exception when others then
  raise warning 'avisa_cambio_de_plan: %', sqlerrm;
  return new;
end $function$;
