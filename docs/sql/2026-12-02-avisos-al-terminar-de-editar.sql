-- AVISOS DEL PLAN: AL TERMINAR DE EDITAR Y TÍTULOS NUEVOS (2 dic 2026).
-- Andrés probó: asignó un plan (llegó «Plan nuevo»), a los 3 minutos le cambió algo y no llegó nada: la regla de «uno por hora» lo calló.
-- Decidió:
--   · el aviso de cambio sale UNA vez, cuando el coach lleva 15 minutos sin cambiar nada (no en el primer cambio);
--   · si esos cambios siguen a un plan recién asignado (la misma tanda), no sale otro: el «plan nuevo» ya lo cubre;
--   · textos (2 dic, después de varias vueltas): sin nombre del coach ni del plan, con «asignar» y «actualizar» (más profesional):
--       «Plan asignado» · «Tu nuevo plan ya está disponible.»
--       «Plan actualizado» · «Tu plan tiene cambios. Revísalos antes de tu próxima sesión.»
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

    insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos)
    values (
      new.user_id, 'plan_nuevo', 'Plan asignado', 'Tu nuevo plan ya está disponible.',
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
begin
  for r in
    select t.user_id, t.plan_id, t.quien, p.title
    from public.avisos_plan_tanda t join public.plans p on p.id = t.plan_id
    where t.pendiente and t.ultimo_cambio_en < now() - interval '15 minutes' and p.status = 'active'
    for update of t skip locked
  loop
    insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos)
    values (
      r.user_id, 'plan_cambiado', 'Plan actualizado', 'Tu plan tiene cambios. Revísalos antes de tu próxima sesión.',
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

-- 5) (2 dic, después) «Tu primera sesión es hoy»: el aviso de plan nuevo sale un minuto después (`enviar_desde`) y la regla pide a la función
--    que espere (`{"espera": 65}`): para entonces la app del coach ya guardó en qué semana empieza el atleta. La función agrega la frase solo si
--    puede asegurarla (supabase/functions/avisos-push/primeraSesion.ts). Aplicado como migración `avisos_plan_nuevo_espera_un_minuto`:
--      alter table public.avisos_push add column if not exists enviar_desde timestamptz;
--      en avisa_cambio_de_plan, el insert del plan nuevo lleva `enviar_desde = now() + interval '60 seconds'` y el http_post
--      `body := '{"espera": 65}'::jsonb, timeout_milliseconds := 120000`.
