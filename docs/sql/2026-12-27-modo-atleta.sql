-- MODO ATLETA (27 dic 2026): un coach entrena con su misma cuenta. Solo se agrega; las apps instaladas siguen igual.
-- La cuenta sigue siendo de coach: no cambia su `role` ni se pone `coach_id` a sí mismo. Prueba: `scripts/prueba-modo-atleta-base.mjs`.

-- 1. SU PROPIO PLAN PRINCIPAL (sin `profesional_id`): lo puede crear, cambiar y borrar. Verlo ya podía (`plans_ver`). Las demás reglas de `plans` no cambian:
--    lo de otro coach y lo de sus atletas sigue con `plans_escribir`.
create policy plans_escribir_lo_mio on public.plans for all to authenticated
  using (user_id = (select auth.uid()) and profesional_id is null and public.is_admin() and public.cuenta_activa())
  with check (user_id = (select auth.uid()) and profesional_id is null and public.is_admin() and public.cuenta_activa());

-- 2. Las versiones anteriores de SU plan, para «Cambios del plan» en su propia ficha.
create policy plan_versiones_ver_lo_mio on public.plan_versiones for select to authenticated
  using (user_id = (select auth.uid()) and profesional_id is null and public.is_admin() and public.cuenta_activa());

-- 3. En qué va él mismo, en su lista: el puntero de SU plan es el principal (`wr:cursor`), no el de un plan de equipo. Corre con los permisos de quien pregunta.
create or replace function public.estado_resumido(p_atletas uuid[])
 returns table(user_id uuid, puntero jsonb, dolor jsonb, hechas jsonb)
 language sql
 stable
 set search_path to 'public'
as $function$
  select s.user_id,
         s.data -> ('wr:cursor' || sufijo.v),
         coalesce((
           select jsonb_object_agg(e.key, e.value -> 'soreness')
             from jsonb_each(case when jsonb_typeof(s.data -> 'wr:wellness') = 'object'
                                  then s.data -> 'wr:wellness' else '{}'::jsonb end) e
            where e.key >= to_char(current_date - 30, 'YYYY-MM-DD')
              and jsonb_typeof(e.value -> 'soreness') = 'number'
         ), '{}'::jsonb),
         coalesce((
           select jsonb_agg(e.value ->> 'completedAt')
             from jsonb_each(case when jsonb_typeof(s.data -> ('wr:sessions' || sufijo.v)) = 'object'
                                  then s.data -> ('wr:sessions' || sufijo.v) else '{}'::jsonb end) e
            where e.value ->> 'completed' = 'true'
              and (e.value ->> 'completedAt') ~ '^\d{4}-\d{2}-\d{2}'
              and (e.value ->> 'completedAt') >= to_char(current_date - 30, 'YYYY-MM-DD')
         ), '[]'::jsonb)
    from public.user_app_state s
    join public.profiles a on a.id = s.user_id
    cross join lateral (select case when a.coach_id = auth.uid() or a.id = auth.uid() then ''
                                    else '@' || auth.uid()::text end as v) sufijo
   where s.user_id = any (p_atletas);
$function$;

-- 4. EMPEZAR UN PLAN GRATIS de otro coach: también un coach activo. El suyo no pasa por aquí (se lo asigna directo): así nunca queda como cliente de sí mismo.
--    Los demás candados quedan igual.
create or replace function public.empezar_gratis(p_usuario text, p_slug text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare yo public.profiles%rowtype; c public.profiles%rowtype; v public.vitrina_planes%rowtype; id_ uuid;
begin
  select * into yo from public.profiles where id = auth.uid();
  if not found then raise exception 'Entra a tu cuenta para empezar este plan.'; end if;
  if yo.is_active is false then raise exception 'Tu cuenta está desactivada.'; end if;
  if yo.role is null or yo.role not in ('user', 'admin') then raise exception 'Para empezar un plan necesitas una cuenta de atleta.'; end if;
  select * into c from public.profiles where username = lower(btrim(p_usuario)) and role = 'admin' and coalesce(is_active, true) and not public.vitrina_suspendida_de(profiles.id);
  if not found then raise exception 'Este plan ya no está disponible.'; end if;
  if c.id = yo.id then raise exception 'Este plan es tuyo. Asígnatelo desde Mis planes.'; end if;
  select * into v from public.vitrina_planes where coach_id = c.id and slug = lower(btrim(p_slug)) and estado = 'publicado';
  if not found then raise exception 'Este plan ya no está disponible.'; end if;
  if not v.gratis then raise exception 'Este plan no es gratis.'; end if;
  -- Su coach lo quitó: solo vuelve con una invitación personal nueva (`volver_con_invitacion`).
  if exists (select 1 from public.atletas_quitados q where q.coach_id = c.id and q.atleta_id = yo.id) then
    raise exception 'Este plan no está disponible para tu cuenta.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(yo.id::text || v.id::text, 0));
  select id into id_ from public.compras where atleta_id = yo.id and vitrina_plan_id = v.id and estado in ('activa', 'gracia', 'por_armar') order by creada_en desc limit 1;
  if found then return id_; end if;
  insert into public.compras (vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, version_n, canal, inicio, acceso_listo_en)
  values (v.id, yo.id, c.id, 'pago_unico', 'activa', 0, v.version_n, 'web', (now() at time zone 'America/Mexico_City')::date, now())
  returning id into id_;
  return id_;
end $function$;
