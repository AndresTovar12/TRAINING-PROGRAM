-- AVISOS DEL PLAN: AL TERMINAR DE EDITAR Y TÍTULOS NUEVOS (2 dic 2026).
-- Andrés probó: asignó un plan (llegó «Plan nuevo»), a los 3 minutos le cambió algo y no llegó nada: la regla de «uno por hora» lo calló.
-- Decidió:
--   · el aviso de cambio sale UNA vez, cuando el coach lleva 15 minutos sin cambiar nada (no en el primer cambio);
--   · si esos cambios siguen a un plan recién asignado (la misma tanda), no sale otro: el «plan nuevo» ya lo cubre;
--   · títulos sin nombre: «Tienes un plan nuevo» y «Hay cambios en tu plan»; el texto se queda («Andres Tovar te asignó el plan «X».»).
-- Reemplaza la regla de docs/sql/2026-12-01-avisos-push.sql (el plan nuevo sigue avisando al momento).

-- 1) La tanda guarda si hay un cambio por avisar, si la cubre un plan nuevo y quién cambió.
alter table public.avisos_plan_tanda add column if not exists pendiente boolean not null default false;
alter table public.avisos_plan_tanda add column if not exists cubierta boolean not null default false;
alter table public.avisos_plan_tanda add column if not exists quien uuid;

-- 2) La regla al crear o cambiar un plan.
create or replace function public.avisa_cambio_de_plan()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_quien uuid := auth.uid();
  v_nombre text;
  v_anterior timestamptz;
  v_cubierta boolean;
  v_nuevo boolean;
  v_sigue boolean;
begin
  if new.status is distinct from 'active' then return new; end if;
  if tg_op = 'UPDATE' and new.data is not distinct from old.data and new.title is not distinct from old.title and old.status is not distinct from new.status then
    return new;
  end if;
  if v_quien is not null and v_quien = new.user_id then return new; end if;
  if not jsonb_path_exists(coalesce(new.data, '{}'::jsonb), '$.phases[*].weekData[*].days[*]') then return new; end if;

  v_nuevo := tg_op = 'INSERT' or old.status is distinct from 'active' or new.title is distinct from old.title;
  select ultimo_cambio_en, cubierta into v_anterior, v_cubierta from public.avisos_plan_tanda where user_id = new.user_id and plan_id = new.id;
  -- La misma tanda: el cambio anterior fue hace menos de 15 minutos.
  v_sigue := v_anterior is not null and now() - v_anterior < interval '15 minutes';

  if v_nuevo then
    -- Plan nuevo: avisa ya, y lo que se cambie enseguida queda cubierto por este aviso.
    insert into public.avisos_plan_tanda (user_id, plan_id, ultimo_cambio_en, pendiente, cubierta, quien)
    values (new.user_id, new.id, now(), false, true, v_quien)
    on conflict (user_id, plan_id) do update set ultimo_cambio_en = now(), pendiente = false, cubierta = true, quien = excluded.quien;

    if v_quien is not null then
      select coalesce(nullif(trim(full_name), ''), username) into v_nombre from public.profiles where id = v_quien;
    end if;
    insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos)
    values (
      new.user_id, 'plan_nuevo', 'Tienes un plan nuevo',
      case when v_nombre is null then format('Tu plan «%s» ya está en la app.', new.title) else format('%s te asignó el plan «%s».', v_nombre, new.title) end,
      jsonb_build_object('tipo', 'plan', 'plan_id', new.id)
    );
    perform net.http_post(
      url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{}'::jsonb
    );
    return new;
  end if;

  -- Un cambio: no avisa todavía. Queda pendiente y sale cuando el coach lleve 15 minutos sin cambiar nada (`envia_cambios_de_plan`).
  -- Si sigue la tanda de un plan nuevo, queda cubierto y no sale.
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
end $$;

-- 3) Los cambios que ya se asentaron (15 minutos sin tocar): un aviso por plan. Lo corre la tarea de cada 5 minutos.
create or replace function public.envia_cambios_de_plan()
returns integer language plpgsql security definer set search_path = public as $$
declare
  r record;
  n integer := 0;
  v_nombre text;
begin
  for r in
    select t.user_id, t.plan_id, t.quien, p.title
    from public.avisos_plan_tanda t join public.plans p on p.id = t.plan_id
    where t.pendiente and t.ultimo_cambio_en < now() - interval '15 minutes' and p.status = 'active'
    for update of t skip locked
  loop
    v_nombre := null;
    if r.quien is not null then
      select coalesce(nullif(trim(full_name), ''), username) into v_nombre from public.profiles where id = r.quien;
    end if;
    insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos)
    values (
      r.user_id, 'plan_cambiado', 'Hay cambios en tu plan',
      case when v_nombre is null then format('Tu plan «%s» se actualizó.', r.title) else format('%s actualizó tu plan «%s».', v_nombre, r.title) end,
      jsonb_build_object('tipo', 'plan', 'plan_id', r.plan_id)
    );
    update public.avisos_plan_tanda set pendiente = false where user_id = r.user_id and plan_id = r.plan_id;
    n := n + 1;
  end loop;
  -- Un plan que dejó de estar activo antes de avisar ya no avisa.
  update public.avisos_plan_tanda t set pendiente = false
  where t.pendiente and t.ultimo_cambio_en < now() - interval '15 minutes'
    and not exists (select 1 from public.plans p where p.id = t.plan_id and p.status = 'active');
  if n > 0 then
    perform net.http_post(
      url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{}'::jsonb
    );
  end if;
  return n;
end $$;
revoke all on function public.envia_cambios_de_plan() from public, anon, authenticated;

-- 4) La tarea: cada 5 minutos, los cambios asentados (y lo que haya quedado en la cola).
select cron.schedule('avisos-push', '*/5 * * * *', $$
  select public.envia_cambios_de_plan();
  select net.http_post(url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb)
$$);
