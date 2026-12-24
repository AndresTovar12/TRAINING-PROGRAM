-- AJUSTES A «ELIMINAR Y RECUPERAR» (24 dic 2026). Va después de 2026-12-24-eliminar-y-recuperar-atletas.sql. Ver docs/version-1-todo-gratis.md.
-- Solo agrega: ninguna función cambia de nombre ni de lo que recibe. `quitar_atleta_de_mi_lista` contesta un dato MÁS (`quitado_de`); lo de antes sigue igual.
--   1. Se guarda el puesto (coach principal, equipo o vitrina) y al recuperar vuelve a ese mismo.
--   2. Una fila sin esos datos (como las que se escribían del 22 al 24 de diciembre) se completa sola con lo que quedó en la base.
--   3. Al recuperar, el atleta recibe un aviso; con un «Deshacer» inmediato, no.
--   4. Eliminar y recuperar ya no gastan versiones del plan ni cambian la «Última actividad» del atleta.
--   5. No se recupera una cuenta desactivada. Un plan pagado a la medida nunca se cierra. Un plan sin lugar libre queda en «Cambios del plan».
-- Al volver con una INVITACIÓN se reabre el plan que el coach le armó; sus planes gratis no: los puede empezar otra vez desde la vitrina.

alter table public.atletas_quitados add column if not exists puesto text; -- 'principal', 'equipo' o 'vitrina'. Vacío = fila anterior a estos ajustes.

-- Qué puesto tenía. Sin el dato, se sabe por lo que cambió en ese mismo instante: si se cerró su fila de equipo que venía de un plan de la vitrina, era solo eso
-- (un coach principal no tiene fila de equipo con su atleta).
create or replace function public.puesto_del_eliminado(q public.atletas_quitados)
returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(q.puesto, case
    when q.a_mano is false then 'vitrina'
    when exists (select 1 from public.equipo e where e.atleta_id = q.atleta_id and e.profesional_id = q.coach_id and e.origen = 'equipo'
                   and e.quitado_en between q.quitado_en - interval '1 second' and q.quitado_en + interval '1 second') then 'equipo'
    when q.a_mano is null and exists (select 1 from public.equipo e where e.atleta_id = q.atleta_id and e.profesional_id = q.coach_id and e.origen = 'compra'
                   and e.quitado_en between q.quitado_en - interval '1 second' and q.quitado_en + interval '1 second') then 'vitrina'
    else 'principal' end);
$$;
revoke all on function public.puesto_del_eliminado(public.atletas_quitados) from public, anon, authenticated;

-- Qué planes gratis se le cerraron. Sin el dato, los que se cancelaron en ese mismo instante.
create or replace function public.compras_del_eliminado(q public.atletas_quitados)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when q.a_mano is not null or jsonb_array_length(q.compras_cerradas) > 0 then q.compras_cerradas else (
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'estado', 'activa')), '[]'::jsonb) from public.compras c
     where c.atleta_id = q.atleta_id and c.coach_id = q.coach_id and c.precio_mxn = 0 and c.estado = 'cancelada'
       and c.cancelada_en between q.quitado_en - interval '1 second' and q.quitado_en + interval '1 second') end;
$$;
revoke all on function public.compras_del_eliminado(public.atletas_quitados) from public, anon, authenticated;

-- LAS VERSIONES DEL PLAN. Se guardan 30 por plan. Lo nuevo es el segundo `if`: cerrar y reabrir no cambian el plan, así que ni guardan una versión ni tiran la más vieja.
create or replace function public.guardar_version_del_plan()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_cliente_id text := auth.jwt() ->> 'client_id'; v_cliente text; v_motivo text;
begin
  if tg_op = 'UPDATE' and new.data is not distinct from old.data and new.title is not distinct from old.title and new.status is not distinct from old.status then return new; end if;
  if tg_op = 'UPDATE' and coalesce(current_setting('app.sin_version', true), '') = 'on'
     and new.data is not distinct from old.data and new.title is not distinct from old.title then return new; end if;
  -- La cuenta ya no existe (borrado en cascada): no hay a quién guardarle la versión.
  if tg_op = 'DELETE' and not exists (select 1 from public.profiles where id = old.user_id) then return old; end if;
  if v_cliente_id is not null then
    select c.client_name into v_cliente from auth.oauth_clients c where c.id::text = v_cliente_id;
    v_cliente := coalesce(nullif(v_cliente, ''), 'IA');
  end if;
  v_motivo := coalesce(nullif(current_setting('app.motivo_version', true), ''), case tg_op when 'DELETE' then 'borrado' else 'edicion' end);
  insert into public.plan_versiones (plan_id, user_id, title, status, data, version_de, cambiada_por, cliente_ia, motivo, profesional_id)
  values (old.id, old.user_id, old.title, old.status, old.data, old.updated_at, auth.uid(), v_cliente, v_motivo, old.profesional_id);
  delete from public.plan_versiones where id in (select id from public.plan_versiones where plan_id = old.id order by creada_en desc offset 30);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- LA «ÚLTIMA ACTIVIDAD» del atleta es la fecha de su avance (`user_app_state.updated_at`). Correrle las semanas al recuperarlo no es actividad suya.
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path to '' as $$
begin
  if tg_table_name = 'user_app_state' and coalesce(current_setting('app.sin_fecha', true), '') = 'on' then return new; end if;
  new.updated_at = now();
  return new;
end $$;

create or replace function public.cierra_planes_del_coach(p_atleta uuid, p_coach uuid, p_principal boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p record; s jsonb; suf text; salida jsonb := '[]'::jsonb; ses jsonb; dia jsonb; fases text[]; de_salud boolean; pagado boolean;
  antes text := coalesce(current_setting('tl.solo_etiqueta', true), ''); antes_v text := coalesce(current_setting('app.sin_version', true), '');
begin
  select coalesce(data, '{}'::jsonb) into s from public.user_app_state where user_id = p_atleta;
  s := coalesce(s, '{}'::jsonb);
  select coalesce(profesion ~* 'fisio', false) into de_salud from public.profiles where id = p_coach;
  -- Un plan hecho a la medida y PAGADO nunca se cierra (hoy no se venden; cuando existan, el plan entregado será uno de este coach para este atleta).
  pagado := exists (select 1 from public.compras c where c.atleta_id = p_atleta and c.coach_id = p_coach and c.precio_mxn > 0 and c.tipo = 'personalizado'
                      and c.estado in ('activa', 'gracia', 'por_armar', 'vencida'));
  perform set_config('tl.solo_etiqueta', '1', true); -- cerrar un plan no manda aviso al teléfono
  perform set_config('app.sin_version', 'on', true); -- ni es una versión más del plan
  for p in
    select id, status, profesional_id, data, created_at from public.plans
     where user_id = p_atleta and status in ('active', 'draft')
       and ((profesional_id = p_coach and not pagado)
            -- Un fisio frente al plan que hizo otra persona no lo cierra: no es suyo.
            or (p_principal and profesional_id is null and (not de_salud or created_by is null or created_by = p_coach)))
     for update
  loop
    suf := case when p.profesional_id is null then '' else '@' || p_coach::text end;
    select coalesce(array_agg(f->>'id'), '{}') into fases from jsonb_array_elements(case when jsonb_typeof(p.data->'phases') = 'array' then p.data->'phases' else '[]'::jsonb end) f;
    -- Las llaves de lo anotado: `<fase>-w<semana>-d<día>`, o `wk-<semana del calendario>-d<día>` en una rutina que se repite.
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into ses
      from jsonb_each(case when jsonb_typeof(s->('wr:sessions' || suf)) = 'object' then s->('wr:sessions' || suf) else '{}'::jsonb end) e
     where regexp_replace(e.key, '-w[0-9]+-.*$', '') = any(fases)
        or (p.data->>'kind' = 'weekly' and e.key ~ '^wk-[0-9]{4}-W[0-9]{2}-' and substr(e.key, 4, 8) >= to_char(p.created_at at time zone 'America/Mexico_City', 'IYYY-"W"IW'));
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into dia
      from jsonb_each(case when jsonb_typeof(s->('wr:dias' || suf)) = 'object' then s->('wr:dias' || suf) else '{}'::jsonb end) e
     where regexp_replace(e.key, '-w[0-9]+-.*$', '') = any(fases);
    salida := salida || jsonb_build_object('id', p.id, 'estado', p.status, 'hueco', case when p.profesional_id is null then 'principal' else 'propio' end,
      'marcador', s->('wr:cursor' || suf), 'sesiones', ses, 'dias', dia);
    -- A nombre del coach: así un coach nuevo no ve ni cambia este plan ni sus versiones.
    update public.plans set status = 'archived', profesional_id = p_coach where id = p.id;
    update public.plan_versiones set profesional_id = p_coach where plan_id = p.id and profesional_id is null;
  end loop;
  perform set_config('tl.solo_etiqueta', antes, true);
  perform set_config('app.sin_version', antes_v, true);
  return salida;
end $$;

create or replace function public.reabre_planes_del_coach(p_atleta uuid, p_coach uuid, p_planes jsonb, p_desde timestamptz)
returns void language plpgsql security definer set search_path to 'public' as $$
declare x jsonb; p public.plans%rowtype; s jsonb; principal boolean; destino uuid; de text; a text; otro boolean; mias jsonb; viejas jsonb; marca jsonb;
  antes text := coalesce(current_setting('tl.solo_etiqueta', true), ''); antes_v text := coalesce(current_setting('app.sin_version', true), ''); antes_f text := coalesce(current_setting('app.sin_fecha', true), '');
begin
  if jsonb_array_length(coalesce(p_planes, '[]'::jsonb)) = 0 then return; end if;
  select coach_id is not distinct from p_coach into principal from public.profiles where id = p_atleta;
  perform set_config('tl.solo_etiqueta', '1', true); -- recuperar no es «plan nuevo»: sin aviso al teléfono
  perform set_config('app.sin_version', 'on', true);  -- ni es una versión más del plan
  perform set_config('app.sin_fecha', 'on', true);    -- ni es actividad del atleta
  -- Si se le eliminó dos veces, el plan más reciente de cada lugar va primero.
  for x in select e from jsonb_array_elements(p_planes) with ordinality t(e, n) order by (principal and e->>'hueco' = 'principal') desc, n desc loop
    select * into p from public.plans where id = (x->>'id')::uuid and user_id = p_atleta and status = 'archived' for update;
    if not found then continue; end if;
    if x->>'estado' = 'draft' then
      update public.plans set status = 'draft' where id = p.id;
      continue;
    end if;
    destino := case when principal and not exists (select 1 from public.plans o where o.user_id = p_atleta and o.status = 'active' and o.profesional_id is null) then null else p_coach end;
    if exists (select 1 from public.plans o where o.user_id = p_atleta and o.status = 'active' and o.profesional_id is not distinct from destino) then
      -- Su lugar ya lo tiene otro plan de este coach. No se pierde: queda en «Cambios del plan», de donde se puede regresar.
      insert into public.plan_versiones (plan_id, user_id, title, status, data, version_de, cambiada_por, motivo, profesional_id)
      values (p.id, p_atleta, p.title, 'active', p.data, p.updated_at, auth.uid(), 'edicion', destino);
      continue;
    end if;
    update public.plans set status = 'active', profesional_id = destino where id = p.id;
    update public.plan_versiones set profesional_id = destino where plan_id = p.id and profesional_id is distinct from destino;

    de := case when x->>'hueco' = 'principal' then '' else '@' || p_coach::text end;
    a := case when destino is null then '' else '@' || p_coach::text end;
    select data into s from public.user_app_state where user_id = p_atleta for update;
    if not found then continue; end if;
    s := coalesce(s, '{}'::jsonb);
    -- ¿Alguien más usó ese lugar mientras tanto? Entonces manda la copia que se guardó al eliminarlo.
    otro := de = '' and exists (select 1 from public.plans o where o.user_id = p_atleta and o.id <> p.id
                                  and (o.created_at >= p_desde or (o.status = 'active' and o.profesional_id is null)));
    viejas := case when jsonb_typeof(s->('wr:sessions' || de)) = 'object' then s->('wr:sessions' || de) else '{}'::jsonb end;
    select coalesce(jsonb_object_agg(e.key, case when otro then e.value else coalesce(viejas->e.key, e.value) end), '{}'::jsonb) into mias from jsonb_each(coalesce(x->'sesiones', '{}'::jsonb)) e;
    marca := public.corre_marcador(case when otro then x->'marcador' else coalesce(s->('wr:cursor' || de), x->'marcador') end, p_desde);
    if jsonb_typeof(marca) = 'object' and (otro or a <> de) then marca := marca || '{"motivo":"recuperado"}'::jsonb; end if;
    if a <> de then
      -- Se pasa a su lugar nuevo. Del viejo sale solo lo que es de este plan y nadie cambió: si se quedara, contaría dos veces en «Tus entrenos».
      select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into viejas from jsonb_each(viejas) e where not (mias ? e.key and mias->e.key = e.value);
      if s ? ('wr:sessions' || de) then s := s || jsonb_build_object('wr:sessions' || de, viejas); end if;
      if a = '' then s := s - ('wr:cursor' || de); end if;
    end if;
    if mias <> '{}'::jsonb then
      s := s || jsonb_build_object('wr:sessions' || a, case when jsonb_typeof(s->('wr:sessions' || a)) = 'object' then s->('wr:sessions' || a) else '{}'::jsonb end || mias);
    end if;
    if jsonb_typeof(marca) = 'object' then s := s || jsonb_build_object('wr:cursor' || a, marca); end if;
    if (otro or a <> de) and coalesce(x->'dias', '{}'::jsonb) <> '{}'::jsonb then
      s := s || jsonb_build_object('wr:dias' || a, case when jsonb_typeof(s->('wr:dias' || a)) = 'object' then s->('wr:dias' || a) else '{}'::jsonb end || (x->'dias'));
    end if;
    update public.user_app_state set data = s where user_id = p_atleta and data is distinct from s;
  end loop;
  perform set_config('tl.solo_etiqueta', antes, true);
  perform set_config('app.sin_version', antes_v, true);
  perform set_config('app.sin_fecha', antes_f, true);
end $$;

create or replace function public.quitar_atleta_de_mi_lista(atleta uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare fila jsonb; su_coach uuid; de_la_vitrina boolean; de_mi_equipo boolean; mio boolean; de_quien uuid; cerradas jsonb; era_a_mano boolean; planes jsonb; alta timestamptz; v_puesto text;
begin
  select coach_id into su_coach from public.profiles where id = atleta;
  de_la_vitrina := exists (select 1 from public.compras c where c.atleta_id = atleta and c.coach_id = auth.uid() and c.precio_mxn = 0 and c.estado in ('activa', 'gracia', 'por_armar'));
  de_mi_equipo := exists (select 1 from public.equipo e where e.atleta_id = atleta and e.profesional_id = auth.uid() and e.estado = 'activo' and e.origen = 'equipo');
  mio := coalesce(su_coach = auth.uid(), false) or de_la_vitrina or de_mi_equipo;
  if not (mio or public.is_master()) then
    raise exception 'Esta persona no está en tu lista';
  end if;
  -- De la lista de quién sale: la mía, o la de su coach cuando lo elimina el dueño.
  de_quien := case when mio then auth.uid() else su_coach end;
  if de_quien is null then
    select jsonb_build_object('id', id, 'coach_id', coach_id, 'is_active', is_active, 'quitado_de', de_quien) into fila from public.profiles where id = atleta;
    return fila;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'estado', c.estado)), '[]'::jsonb) into cerradas
    from public.compras c
   where c.atleta_id = atleta and c.coach_id = de_quien and c.precio_mxn = 0 and c.estado in ('activa', 'gracia', 'por_armar');
  v_puesto := case when su_coach = de_quien then 'principal'
    when exists (select 1 from public.equipo e where e.atleta_id = atleta and e.profesional_id = de_quien and e.estado = 'activo' and e.origen = 'equipo') then 'equipo'
    else 'vitrina' end;
  era_a_mano := v_puesto <> 'vitrina';

  alta := coalesce((select alta_en from public.profiles where id = atleta and coach_id = de_quien),
                   (select e.alta_en from public.equipo e where e.atleta_id = atleta and e.profesional_id = de_quien and e.estado = 'activo'));
  planes := public.cierra_planes_del_coach(atleta, de_quien, coalesce(su_coach = de_quien, false));

  update public.compras c set estado = 'cancelada', cancelada_en = now(), actualizada_en = now()
   where c.id in (select (x->>'id')::uuid from jsonb_array_elements(cerradas) x);
  if coalesce(su_coach = de_quien, false) then
    update public.profiles set coach_id = null where id = atleta;
  end if;
  update public.equipo e set estado = 'quitado', quitado_en = now()
   where e.atleta_id = atleta and e.profesional_id = de_quien and e.estado = 'activo' and e.origen = 'equipo';

  insert into public.atletas_quitados (coach_id, atleta_id, a_mano, compras_cerradas, quitado_por, planes_cerrados, alta_en, puesto)
  values (de_quien, atleta, era_a_mano, cerradas, auth.uid(), planes, alta, v_puesto)
  on conflict (coach_id, atleta_id) do update
    set quitado_en = now(),
        a_mano = excluded.a_mano or coalesce(public.atletas_quitados.a_mano, false),
        compras_cerradas = public.atletas_quitados.compras_cerradas || excluded.compras_cerradas,
        planes_cerrados = public.atletas_quitados.planes_cerrados || excluded.planes_cerrados,
        alta_en = coalesce(excluded.alta_en, public.atletas_quitados.alta_en),
        quitado_por = excluded.quitado_por,
        puesto = case when excluded.puesto = 'vitrina' then coalesce(public.atletas_quitados.puesto, 'vitrina') else excluded.puesto end;
  select jsonb_build_object('id', id, 'coach_id', coach_id, 'is_active', is_active, 'quitado_de', de_quien) into fila from public.profiles where id = atleta;
  return fila;
end $$;

create or replace function public.recuperar_atleta(p_atleta uuid, p_coach uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare de_quien uuid := coalesce(p_coach, auth.uid()); q public.atletas_quitados%rowtype; a public.profiles%rowtype; v_tipo text; antes text := coalesce(current_setting('app.completando_perfil', true), '');
  v_puesto text; v_compras jsonb; v_nombre text; antes_f text := coalesce(current_setting('app.sin_fecha', true), '');
begin
  if auth.uid() is null or not public.cuenta_activa() then raise exception 'Necesitas entrar a tu cuenta'; end if;
  if de_quien <> auth.uid() and not public.is_master() then raise exception 'Esta persona no está en tus eliminados'; end if;
  select * into q from public.atletas_quitados where coach_id = de_quien and atleta_id = p_atleta for update;
  if not found then raise exception 'Esta persona no está en tus eliminados'; end if;
  select * into a from public.profiles where id = p_atleta for update;
  if a.role is distinct from 'user' then raise exception 'Esta cuenta ya no es de atleta'; end if;
  if not coalesce(a.is_active, true) then raise exception 'La cuenta de esta persona está desactivada. No se puede recuperar.'; end if;
  v_puesto := public.puesto_del_eliminado(q);
  v_compras := public.compras_del_eliminado(q);

  perform set_config('app.recuperando', 'on', true);
  perform set_config('app.completando_perfil', 'on', true); -- para dejar su «dado de alta» como estaba
  if v_puesto <> 'vitrina' then
    if a.coach_id is not distinct from de_quien then
      v_tipo := 'principal';
    elsif v_puesto = 'principal' and a.coach_id is null
      and not exists (select 1 from public.equipo e where e.atleta_id = p_atleta and e.profesional_id = de_quien and e.estado in ('activo', 'pendiente')) then
      update public.profiles set coach_id = de_quien, alta_en = q.alta_en where id = p_atleta;
      v_tipo := 'principal';
    else
      insert into public.equipo (atleta_id, profesional_id, estado, origen, invitado_por, aceptado_en, alta_en)
      values (p_atleta, de_quien, 'activo', 'equipo', de_quien, now(), q.alta_en)
      on conflict (atleta_id, profesional_id) do update
        set estado = 'activo', origen = 'equipo', invitado_por = excluded.invitado_por, aceptado_en = now(), quitado_en = null, alta_en = excluded.alta_en, aviso_coach_visto_en = null;
      v_tipo := 'equipo';
    end if;
  else
    v_tipo := 'vitrina';
  end if;

  update public.compras c set estado = x.estado, cancelada_en = null, actualizada_en = now()
    from (select (e->>'id')::uuid as id, e->>'estado' as estado from jsonb_array_elements(v_compras) e) x
   where c.id = x.id and c.atleta_id = p_atleta and c.coach_id = de_quien and c.precio_mxn = 0 and c.estado = 'cancelada'
     and x.estado in ('activa', 'gracia', 'por_armar')
     and not exists (select 1 from public.compras o where o.atleta_id = p_atleta and o.vitrina_plan_id = c.vitrina_plan_id and o.id <> c.id and o.estado in ('activa', 'gracia', 'por_armar'));

  -- En qué semana va de sus planes gratis: donde iba, no donde diga el calendario.
  perform set_config('app.sin_fecha', 'on', true);
  update public.user_app_state u set data = u.data || m.v
    from (select jsonb_object_agg(k.clave, public.corre_marcador(w.data->k.clave, q.quitado_en)) as v
            from public.user_app_state w, (select 'wr:cursor@compra:' || (e->>'id') as clave from jsonb_array_elements(v_compras) e) k
           where w.user_id = p_atleta and jsonb_typeof(w.data->k.clave) = 'object') m
   where u.user_id = p_atleta and m.v is not null and u.data is distinct from u.data || m.v;
  perform set_config('app.sin_fecha', antes_f, true);
  perform public.reabre_planes_del_coach(p_atleta, de_quien, q.planes_cerrados, q.quitado_en);
  delete from public.atletas_quitados where coach_id = de_quien and atleta_id = p_atleta;
  perform set_config('app.completando_perfil', antes, true);
  perform set_config('app.recuperando', '', true);

  -- EL AVISO AL ATLETA. En el primer minuto es un «Deshacer» (el botón dura 7 segundos): para él no pasó nada. Se decide aquí, con la hora de la base, para que
  -- valga igual en las apps ya instaladas. Si el aviso falla, el atleta queda recuperado de todos modos.
  if now() - q.quitado_en > interval '1 minute' then
    begin
      select coalesce(nullif(btrim(full_name), ''), username) into v_nombre from public.profiles where id = de_quien;
      insert into public.avisos_push (user_id, tipo, titulo, cuerpo, datos)
      values (p_atleta, 'recuperado', 'Estás de vuelta', v_nombre || ' te agregó de nuevo a sus atletas.', jsonb_build_object('tipo', 'recuperado'));
      perform net.http_post(
        url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/avisos-push',
        headers := '{"Content-Type":"application/json"}'::jsonb,
        body := '{}'::jsonb
      );
    exception when others then raise warning 'recuperar_atleta (aviso): %', sqlerrm;
    end;
  end if;
  return jsonb_build_object('id', p_atleta, 'tipo', v_tipo);
end $$;
