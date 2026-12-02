-- AVISOS AL IPHONE CUANDO EL ENTRENADOR CREA O CAMBIA EL PLAN (1 dic 2026).
-- Andrés: «que el atleta reciba notificaciones cuando se agregó su plan o cuando se modificó por algún entrenador». Decidió:
--   · avisa con un plan nuevo Y con cualquier cambio (también si lo hizo la IA del coach);
--   · uno por tanda: mientras el entrenador siga cambiando (menos de 1 hora entre cambios), no llegan más; un plan nuevo avisa siempre;
--   · sin interruptor en la app: quien no quiera avisos los apaga en los Ajustes del iPhone.
-- Quién entrega: la función `avisos-push` (supabase/functions/avisos-push). Esta regla solo deja el aviso en la cola y la llama.

-- 1) Los iPhone de cada cuenta (la dirección para avisos que da Apple). Sin políticas: solo se tocan con las funciones de abajo y desde el servidor.
create table if not exists public.dispositivos_push (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  plataforma text not null default 'ios',
  actualizado_en timestamptz not null default now()
);
create index if not exists dispositivos_push_user_id on public.dispositivos_push (user_id);
alter table public.dispositivos_push enable row level security;

-- 2) La cola de avisos por mandar (y cómo le fue a cada uno). Sin políticas: solo el servidor.
create table if not exists public.avisos_push (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  tipo text not null,
  titulo text not null,
  cuerpo text not null,
  datos jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  enviado_en timestamptz,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'enviado', 'sin_dispositivo', 'fallo', 'vencido')),
  detalle text
);
create index if not exists avisos_push_pendientes on public.avisos_push (estado, creado_en);
alter table public.avisos_push enable row level security;

-- 3) La tanda de cambios de cada plan: cuándo fue el último cambio (para no repetir el aviso mientras el entrenador sigue editando).
create table if not exists public.avisos_plan_tanda (
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null,
  ultimo_cambio_en timestamptz not null default now(),
  primary key (user_id, plan_id)
);
alter table public.avisos_plan_tanda enable row level security;

-- 4) La app guarda y olvida SU iPhone (cada quien el suyo). Si otra cuenta tenía esa dirección (otra persona entró en ese teléfono), pasa a la nueva.
create or replace function public.registra_dispositivo(p_token text, p_plataforma text default 'ios')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(trim(p_token), '') = '' then return; end if;
  insert into public.dispositivos_push (token, user_id, plataforma, actualizado_en)
  values (trim(p_token), auth.uid(), coalesce(nullif(trim(p_plataforma), ''), 'ios'), now())
  on conflict (token) do update set user_id = excluded.user_id, plataforma = excluded.plataforma, actualizado_en = now();
end $$;

create or replace function public.olvida_dispositivo(p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.dispositivos_push where token = trim(p_token) and user_id = auth.uid();
end $$;

revoke all on function public.registra_dispositivo(text, text) from public, anon;
revoke all on function public.olvida_dispositivo(text) from public, anon;
grant execute on function public.registra_dispositivo(text, text) to authenticated;
grant execute on function public.olvida_dispositivo(text) to authenticated;

-- 5) La regla: al crear o cambiar un plan, ¿se avisa?
create or replace function public.avisa_cambio_de_plan()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_quien uuid := auth.uid();
  v_nombre text;
  v_anterior timestamptz;
  v_nuevo boolean;
begin
  -- Solo el plan vigente del atleta.
  if new.status is distinct from 'active' then return new; end if;
  -- Un cambio de verdad: lo que se entrena o el nombre (mover el puntero o la fecha no cuentan).
  if tg_op = 'UPDATE' and new.data is not distinct from old.data and new.title is not distinct from old.title and old.status is not distinct from new.status then
    return new;
  end if;
  -- Lo cambió el propio atleta: no se le avisa de lo que él hizo.
  if v_quien is not null and v_quien = new.user_id then return new; end if;
  -- Un plan sin ninguna sesión (el de relleno de quien aún no tiene plan) no avisa.
  if not jsonb_path_exists(coalesce(new.data, '{}'::jsonb), '$.phases[*].weekData[*].days[*]') then return new; end if;

  -- ¿Plan nuevo? Creado, reactivado o reemplazado por otro (cambia el nombre).
  v_nuevo := tg_op = 'INSERT' or old.status is distinct from 'active' or new.title is distinct from old.title;

  -- La tanda: si hubo otro cambio en la última hora, este no avisa (un plan nuevo avisa siempre).
  select ultimo_cambio_en into v_anterior from public.avisos_plan_tanda where user_id = new.user_id and plan_id = new.id;
  insert into public.avisos_plan_tanda (user_id, plan_id, ultimo_cambio_en) values (new.user_id, new.id, now())
  on conflict (user_id, plan_id) do update set ultimo_cambio_en = now();
  if not v_nuevo and v_anterior is not null and now() - v_anterior < interval '60 minutes' then return new; end if;

  if v_quien is not null then
    select coalesce(nullif(trim(full_name), ''), username) into v_nombre from public.profiles where id = v_quien;
  end if;

  insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos)
  values (
    new.user_id,
    case when v_nuevo then 'plan_nuevo' else 'plan_cambiado' end,
    case when v_nuevo then 'Plan nuevo' else 'Tu plan cambió' end,
    case
      when v_nombre is null and v_nuevo then format('Tu plan «%s» ya está en la app.', new.title)
      when v_nombre is null then format('Tu plan «%s» se actualizó.', new.title)
      when v_nuevo then format('%s te asignó el plan «%s».', v_nombre, new.title)
      else format('%s actualizó tu plan «%s».', v_nombre, new.title)
    end,
    jsonb_build_object('tipo', 'plan', 'plan_id', new.id)
  );

  -- Que la función lo entregue ya (si esta llamada se pierde, la tarea de cada 10 minutos lo manda).
  perform net.http_post(
    url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  return new;
exception when others then
  -- Un aviso nunca impide guardar el plan.
  raise warning 'avisa_cambio_de_plan: %', sqlerrm;
  return new;
end $$;

drop trigger if exists plans_avisa_cambio on public.plans;
create trigger plans_avisa_cambio after insert or update on public.plans
for each row execute function public.avisa_cambio_de_plan();

-- 6) Por si una llamada se pierde: la cola se revisa cada 10 minutos.
select cron.schedule('avisos-push', '*/10 * * * *', $$
  select net.http_post(url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb)
$$);
