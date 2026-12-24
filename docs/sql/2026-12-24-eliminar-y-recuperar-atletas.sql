-- ELIMINAR Y RECUPERAR ATLETAS (24 dic 2026). Ver docs/version-1-todo-gratis.md.
-- Solo agrega: ninguna función cambia de nombre, de lo que recibe ni de lo que contesta. Las apps ya instaladas siguen igual.
--   1. Al eliminar a un atleta se anota qué se le cerró, para poder regresarlo tal como estaba.
--   2. «Eliminados»: la lista de cada coach (`mis_eliminados`) y «Recuperar» / «Deshacer» (`recuperar_atleta`).
--   3. Un atleta eliminado no vuelve con el código ni con el usuario del coach (`agregar_a_mi_equipo`).
--   4. El plan que el coach le armó se cierra al eliminarlo (queda archivado a nombre del coach, nunca se borra) y se reabre al recuperarlo, en la semana
--      donde iba. Si ya tiene otro coach principal, vuelve como el programa de este coach: el plan del otro no se toca.
--   5. El aviso de 10 GB revisa primero si el dueño tiene un teléfono registrado.
--
-- LA REGLA, pensada para cuando la vitrina cobre:
--   · A quien el coach agregó a mano (su atleta, o uno de su equipo) lo puede eliminar y recuperar. Ocupa lugar.
--   · Quien llegó por un plan gratis de la vitrina no ocupa lugar: al recuperarlo vuelve igual, con su plan y su avance.
--   · Un plan pagado nunca se cierra aquí: quien solo tiene uno no se puede eliminar.

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 1. LO QUE SE ANOTA AL ELIMINAR.
alter table public.atletas_quitados
  add column if not exists a_mano boolean,                                      -- era su atleta o de su equipo (ocupaba lugar). Vacío = fila anterior al 24 dic.
  add column if not exists compras_cerradas jsonb not null default '[]'::jsonb, -- [{ id, estado }]: los planes gratis que se le cerraron y cómo estaban
  add column if not exists quitado_por uuid references public.profiles(id) on delete set null,
  add column if not exists alta_en timestamptz,                                 -- si ya estaba «dado de alta», para dejarlo igual
  add column if not exists planes_cerrados jsonb not null default '[]'::jsonb;  -- [{ id, estado, hueco, marcador, sesiones, dias }]: ver `cierra_planes_del_coach`

-- EL PLAN QUE EL COACH LE ARMÓ ----------------------------------------------------------------------------------------------------------------
-- `plans.status = 'archived'` ya existía y todas las apps (también las instaladas) leen solo 'active' y 'draft': para ellas es lo mismo que no tener plan.

-- El marcador («en qué semana va») avanza con el calendario. Al volver se corre las semanas que estuvo eliminado: sigue donde iba.
create or replace function public.corre_marcador(p_marcador jsonb, p_desde timestamptz)
returns jsonb language plpgsql stable set search_path to 'public' as $$
declare n integer;
begin
  if jsonb_typeof(p_marcador) is distinct from 'object' or coalesce(p_marcador->>'fijadoEn', '') !~ '^[0-9]{4}-W[0-9]{2}$' then return p_marcador; end if;
  n := (date_trunc('week', now() at time zone 'America/Mexico_City')::date - date_trunc('week', p_desde at time zone 'America/Mexico_City')::date) / 7;
  if n <= 0 then return p_marcador; end if;
  return p_marcador || jsonb_build_object('fijadoEn', to_char(to_date(p_marcador->>'fijadoEn', 'IYYY-"W"IW') + 7 * n, 'IYYY-"W"IW'), 'motivo', 'recuperado');
end $$;
revoke all on function public.corre_marcador(jsonb, timestamptz) from public, anon, authenticated;

-- Archiva los planes de `p_coach` para `p_atleta` y contesta cómo estaban, con una copia del avance de ESE plan. `hueco`: 'principal' (el del coach
-- principal, `profesional_id` null) o 'propio' (el de un profesional del equipo). Lo pegado al programa de otro (`draft`) también se cierra.
create or replace function public.cierra_planes_del_coach(p_atleta uuid, p_coach uuid, p_principal boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare p record; s jsonb; suf text; salida jsonb := '[]'::jsonb; ses jsonb; dia jsonb; fases text[]; de_salud boolean;
  antes text := coalesce(current_setting('tl.solo_etiqueta', true), '');
begin
  select coalesce(data, '{}'::jsonb) into s from public.user_app_state where user_id = p_atleta;
  s := coalesce(s, '{}'::jsonb);
  select coalesce(profesion ~* 'fisio', false) into de_salud from public.profiles where id = p_coach;
  perform set_config('tl.solo_etiqueta', '1', true); -- cerrar un plan no manda aviso al teléfono
  for p in
    select id, status, profesional_id, data, created_at from public.plans
     where user_id = p_atleta and status in ('active', 'draft')
       and (profesional_id = p_coach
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
    delete from public.plan_versiones where plan_id = p.id and creada_en = now(); -- cerrar no es una versión más del plan
    update public.plan_versiones set profesional_id = p_coach where plan_id = p.id and profesional_id is null;
  end loop;
  perform set_config('tl.solo_etiqueta', antes, true);
  return salida;
end $$;
revoke all on function public.cierra_planes_del_coach(uuid, uuid, boolean) from public, anon, authenticated;

-- Reabre lo que cerró `cierra_planes_del_coach`, cuando el atleta YA está otra vez con ese coach. Si es su coach principal y ese lugar está libre, vuelve ahí;
-- si no, vuelve como el programa de este coach y su avance se pasa con él. Lo de otro coach (su plan y lo anotado en él) no se toca.
create or replace function public.reabre_planes_del_coach(p_atleta uuid, p_coach uuid, p_planes jsonb, p_desde timestamptz)
returns void language plpgsql security definer set search_path to 'public' as $$
declare x jsonb; p public.plans%rowtype; s jsonb; principal boolean; destino uuid; de text; a text; otro boolean; mias jsonb; viejas jsonb; marca jsonb;
  antes text := coalesce(current_setting('tl.solo_etiqueta', true), '');
begin
  if jsonb_array_length(coalesce(p_planes, '[]'::jsonb)) = 0 then return; end if;
  select coach_id is not distinct from p_coach into principal from public.profiles where id = p_atleta;
  perform set_config('tl.solo_etiqueta', '1', true); -- recuperar no es «plan nuevo»: sin aviso al teléfono
  for x in select e from jsonb_array_elements(p_planes) e order by (e->>'hueco' = 'principal') desc loop
    select * into p from public.plans where id = (x->>'id')::uuid and user_id = p_atleta and status = 'archived' for update;
    if not found then continue; end if;
    if x->>'estado' = 'draft' then
      update public.plans set status = 'draft' where id = p.id;
      delete from public.plan_versiones where plan_id = p.id and creada_en = now();
      continue;
    end if;
    destino := case when principal and not exists (select 1 from public.plans o where o.user_id = p_atleta and o.status = 'active' and o.profesional_id is null) then null else p_coach end;
    if exists (select 1 from public.plans o where o.user_id = p_atleta and o.status = 'active' and o.profesional_id is not distinct from destino) then continue; end if;
    update public.plans set status = 'active', profesional_id = destino where id = p.id;
    delete from public.plan_versiones where plan_id = p.id and creada_en = now();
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
end $$;
revoke all on function public.reabre_planes_del_coach(uuid, uuid, jsonb, timestamptz) from public, anon, authenticated;

-- Hay otras formas de volver con ese coach: una invitación personal, la invitación a su equipo, o el dueño que se lo asigna. En todas se reabre su plan
-- (igual que hoy, que nunca se cerraba) y deja de estar en «Eliminados». `recuperar_atleta` lo hace por su cuenta.
create or replace function public.volvio_con_su_coach()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_atleta uuid; v_coach uuid; q public.atletas_quitados%rowtype;
begin
  if coalesce(current_setting('app.recuperando', true), '') = 'on' then return null; end if;
  if tg_table_name = 'profiles' then
    if new.coach_id is null or new.coach_id is not distinct from old.coach_id then return null; end if;
    v_atleta := new.id; v_coach := new.coach_id;
  else
    if new.estado <> 'activo' or new.origen <> 'equipo' then return null; end if;
    v_atleta := new.atleta_id; v_coach := new.profesional_id;
  end if;
  delete from public.atletas_quitados where coach_id = v_coach and atleta_id = v_atleta returning * into q;
  if found then perform public.reabre_planes_del_coach(v_atleta, v_coach, q.planes_cerrados, q.quitado_en); end if;
  return null;
end $$;
revoke all on function public.volvio_con_su_coach() from public, anon, authenticated;
create or replace trigger profiles_volvio_con_su_coach after update of coach_id on public.profiles for each row execute function public.volvio_con_su_coach();
create or replace trigger equipo_volvio_con_su_coach after insert or update of estado, origen on public.equipo for each row execute function public.volvio_con_su_coach();

-- ELIMINAR ------------------------------------------------------------------------------------------------------------------------------------

-- Mismo nombre, misma entrada y misma respuesta. Nuevo: también saca a quien el coach atiende desde el EQUIPO (el atleta tiene otro coach
-- principal), y anota lo que cerró.
create or replace function public.quitar_atleta_de_mi_lista(atleta uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare fila jsonb; su_coach uuid; de_la_vitrina boolean; de_mi_equipo boolean; mio boolean; de_quien uuid; cerradas jsonb; era_a_mano boolean; planes jsonb; alta timestamptz;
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
    select jsonb_build_object('id', id, 'coach_id', coach_id, 'is_active', is_active) into fila from public.profiles where id = atleta;
    return fila;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'estado', c.estado)), '[]'::jsonb) into cerradas
    from public.compras c
   where c.atleta_id = atleta and c.coach_id = de_quien and c.precio_mxn = 0 and c.estado in ('activa', 'gracia', 'por_armar');
  era_a_mano := coalesce(su_coach = de_quien, false)
    or exists (select 1 from public.equipo e where e.atleta_id = atleta and e.profesional_id = de_quien and e.estado = 'activo' and e.origen = 'equipo');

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

  insert into public.atletas_quitados (coach_id, atleta_id, a_mano, compras_cerradas, quitado_por, planes_cerrados, alta_en)
  values (de_quien, atleta, era_a_mano, cerradas, auth.uid(), planes, alta)
  on conflict (coach_id, atleta_id) do update
    set quitado_en = now(),
        a_mano = excluded.a_mano or coalesce(public.atletas_quitados.a_mano, false),
        compras_cerradas = public.atletas_quitados.compras_cerradas || excluded.compras_cerradas,
        planes_cerrados = public.atletas_quitados.planes_cerrados || excluded.planes_cerrados,
        alta_en = coalesce(excluded.alta_en, public.atletas_quitados.alta_en),
        quitado_por = excluded.quitado_por;
  select jsonb_build_object('id', id, 'coach_id', coach_id, 'is_active', is_active) into fila from public.profiles where id = atleta;
  return fila;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 2. «ELIMINADOS». Cada coach ve solo a quienes salieron de SU lista; el dueño puede ver la de un coach (`p_coach`). Nunca el correo.
create or replace function public.mis_eliminados(p_coach uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare de_quien uuid := coalesce(p_coach, auth.uid());
begin
  if auth.uid() is null then raise exception 'Necesitas entrar a tu cuenta'; end if;
  if de_quien <> auth.uid() and not public.is_master() then raise exception 'Solo puedes ver tus propios eliminados'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'nombre', coalesce(nullif(btrim(p.full_name), ''), p.username), 'foto', p.avatar_url, 'genero', p.genero, 'eliminado_en', q.quitado_en
    ) order by q.quitado_en desc), '[]'::jsonb)
    from public.atletas_quitados q join public.profiles p on p.id = q.atleta_id
   where q.coach_id = de_quien and p.role = 'user' and coalesce(p.is_active, true)
  );
end $$;
revoke all on function public.mis_eliminados(uuid) from public, anon;
grant execute on function public.mis_eliminados(uuid) to authenticated;

-- «Recuperar» y «Deshacer». El atleta no hace nada. Contesta `{ id, tipo }`: 'principal', 'equipo' o 'vitrina'.
--   · Agregado a mano: si no tiene otro coach principal, vuelve como atleta de este coach; si ya tiene otro, entra a su equipo.
--     Ocupa lugar: si el coach ya no tiene, la base contesta `LIMITE_DE_ATLETAS|…` como en cualquier alta.
--   · De la vitrina: vuelve con su plan gratis (el vínculo lo pone `compras_sincroniza_vinculo`) y no ocupa lugar.
--   · El plan que le armó se reabre con su avance (`reabre_planes_del_coach`).
--   · Sus planes gratis regresan como estaban (misma compra: mismo avance). El chat y la técnica (`vinculo_incluye`) no se tocan.
create or replace function public.recuperar_atleta(p_atleta uuid, p_coach uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare de_quien uuid := coalesce(p_coach, auth.uid()); q public.atletas_quitados%rowtype; a public.profiles%rowtype; v_tipo text; antes text := coalesce(current_setting('app.completando_perfil', true), '');
begin
  if auth.uid() is null or not public.cuenta_activa() then raise exception 'Necesitas entrar a tu cuenta'; end if;
  if de_quien <> auth.uid() and not public.is_master() then raise exception 'Esta persona no está en tus eliminados'; end if;
  select * into q from public.atletas_quitados where coach_id = de_quien and atleta_id = p_atleta for update;
  if not found then raise exception 'Esta persona no está en tus eliminados'; end if;
  select * into a from public.profiles where id = p_atleta for update;
  if a.role is distinct from 'user' then raise exception 'Esta cuenta ya no es de atleta'; end if;

  perform set_config('app.recuperando', 'on', true);
  perform set_config('app.completando_perfil', 'on', true); -- para dejar su «dado de alta» como estaba
  if coalesce(q.a_mano, jsonb_array_length(q.compras_cerradas) = 0) then
    if a.coach_id is not distinct from de_quien then
      v_tipo := 'principal';
    elsif a.coach_id is null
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
    from (select (e->>'id')::uuid as id, e->>'estado' as estado from jsonb_array_elements(q.compras_cerradas) e) x
   where c.id = x.id and c.atleta_id = p_atleta and c.coach_id = de_quien and c.precio_mxn = 0 and c.estado = 'cancelada'
     and x.estado in ('activa', 'gracia', 'por_armar')
     and not exists (select 1 from public.compras o where o.atleta_id = p_atleta and o.vitrina_plan_id = c.vitrina_plan_id and o.id <> c.id and o.estado in ('activa', 'gracia', 'por_armar'));

  -- En qué semana va de sus planes gratis: donde iba, no donde diga el calendario.
  update public.user_app_state u set data = u.data || m.v
    from (select jsonb_object_agg(k.clave, public.corre_marcador(w.data->k.clave, q.quitado_en)) as v
            from public.user_app_state w, (select 'wr:cursor@compra:' || (e->>'id') as clave from jsonb_array_elements(q.compras_cerradas) e) k
           where w.user_id = p_atleta and jsonb_typeof(w.data->k.clave) = 'object') m
   where u.user_id = p_atleta and m.v is not null and u.data is distinct from u.data || m.v;
  perform public.reabre_planes_del_coach(p_atleta, de_quien, q.planes_cerrados, q.quitado_en);
  delete from public.atletas_quitados where coach_id = de_quien and atleta_id = p_atleta;
  perform set_config('app.completando_perfil', antes, true);
  perform set_config('app.recuperando', '', true);
  return jsonb_build_object('id', p_atleta, 'tipo', v_tipo);
end $$;
revoke all on function public.recuperar_atleta(uuid, uuid) from public, anon;
grant execute on function public.recuperar_atleta(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 3. UN ATLETA ELIMINADO NO VUELVE CON EL CÓDIGO. Vale con el código y con el usuario del coach (`coach_por_referencia` acepta los dos).
--    Quien se salió por su cuenta (`quitar_de_mi_equipo`) no está en `atletas_quitados` y sí puede volver.
create or replace function public.agregar_a_mi_equipo(p_ref text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare yo uuid := auth.uid(); mi public.profiles; pro uuid;
begin
  if yo is null or not public.cuenta_activa() then raise exception 'Necesitas entrar a tu cuenta'; end if;
  select * into mi from public.profiles where id = yo;
  if mi.role = 'admin' then raise exception 'Este código es para atletas: tú ya eres profesional'; end if;
  pro := public.coach_por_referencia(p_ref);
  if pro is null then raise exception 'No encontramos a nadie con ese código o usuario'; end if;
  if exists (select 1 from public.atletas_quitados q where q.coach_id = pro and q.atleta_id = yo) then
    raise exception 'No puedes unirte con este código. Solicita una invitación a tu entrenador.';
  end if;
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
end $$;

-- La misma regla al completar una cuenta nueva con el código de un coach que ya lo eliminó (entró por un plan gratis y aún no terminaba su perfil).
-- Lo único nuevo es el segundo `if` del bloque del coach.
create or replace function public.completar_mi_perfil(p_usuario text, p_tipo text, p_nombre text default null, p_profesion text default null, p_coach_usuario text default null, p_genero text default null)
returns public.profiles language plpgsql security definer set search_path to 'public' as $$
declare
  yo uuid := auth.uid(); mio public.profiles; v_coach uuid := null; fila public.profiles;
  usuario text := btrim(coalesce(p_usuario, '')); coach_ref text := btrim(coalesce(p_coach_usuario, ''));
begin
  if yo is null then raise exception 'Necesitas una sesión para esto'; end if;
  select * into mio from public.profiles where id = yo;
  if mio is null then raise exception 'No encontramos tu perfil'; end if;
  if mio.perfil_completo then raise exception 'Tu cuenta ya está creada'; end if;
  if usuario !~ '^[a-zA-Z0-9_.]{3,30}$' then raise exception 'El usuario debe tener 3-30 caracteres (letras, números, _ o .)'; end if;
  if not public.nombre_libre(usuario, yo) then raise exception 'Ese nombre de usuario ya está en uso'; end if;
  if p_tipo not in ('athlete', 'coach') then raise exception 'Tipo de cuenta no válido'; end if;
  if p_tipo = 'athlete' and coach_ref <> '' then
    v_coach := public.coach_por_referencia(coach_ref);
    if v_coach is null then raise exception 'No encontramos ningún entrenador con "%"', coach_ref; end if;
    if exists (select 1 from public.atletas_quitados q where q.coach_id = v_coach and q.atleta_id = yo) then
      raise exception 'No puedes unirte con este código. Solicita una invitación a tu entrenador.';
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
  if v_coach is not null then perform public.anota_union_por_codigo(yo, v_coach); end if;
  return fila;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------------------------
-- 4. EL AVISO DE 10 GB, MÁS LIGERO: primero lo barato (¿ya se avisó?, ¿el dueño tiene un teléfono registrado?) y al final contar los videos.
create or replace function public.avisa_almacenamiento()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_dueno uuid; v_nombre text;
begin
  if coalesce(new.tipo, '') not like 'video/%' then return null; end if;
  if exists (select 1 from public.almacenamiento_avisado a where a.coach_id = new.coach_id) then return null; end if;
  v_dueno := public.master_id();
  if not exists (select 1 from public.dispositivos_push d where d.user_id = v_dueno) then return null; end if;
  if not exists (select 1 from public.coaches_con_muchos_videos(new.coach_id)) then return null; end if;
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
