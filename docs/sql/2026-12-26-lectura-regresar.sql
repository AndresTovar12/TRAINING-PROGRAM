-- PARA DESHACER docs/sql/2026-12-26-lectura.sql, del último paso al primero. Cada bloque va solo.

-- PASO 7
alter policy exercises_select_all_auth on public.exercises using (true);

-- PASO 6
alter policy video_posters_select on public.video_posters using (true);
alter policy exercise_media_select on public.exercise_media using (true);

-- PASO 5 (dejar la tabla no estorba; esto solo apaga los avisos)
drop trigger if exists zz_anota_claves on public.plans;
drop trigger if exists zz_anota_claves on public.user_routines;
drop trigger if exists zz_anota_claves on public.programas_guardados;
drop trigger if exists zz_anota_claves on public.routine_templates;
drop trigger if exists zz_anota_claves on public.vitrina_versiones;
drop trigger if exists zz_anota_claves on public.vitrina_planes;

-- PASO 4b (los datos vuelven al perfil; las funciones pueden seguir leyendo la tabla nueva)
drop trigger if exists profiles_zz_poderes on public.profiles;
update public.profiles p set limite_atletas = t.limite_atletas, comision_especial = t.comision_especial, vitrina_suspendida = t.vitrina_suspendida
  from public.poderes_del_profesional t where t.profesional_id = p.id;

-- PASO 3
create or replace function public.perfil_publico(p_usuario text) returns jsonb language sql stable security definer set search_path = 'public' as $$ select public.perfil_publico_base(p_usuario) $$;
create or replace function public.plan_publico(p_usuario text, p_slug text) returns jsonb language sql stable security definer set search_path = 'public' as $$ select public.plan_publico_base(p_usuario, p_slug) $$;

-- PASO 2
grant select on public.compras to authenticated;

-- PASO 1
alter policy calendario_ver on public.apple_calendario using (true);
alter policy paquetes_ver on public.paquetes_de_lugares using (activo or public.is_master());
alter policy ajustes_publicos_ver on public.ajustes_publicos using (true);
alter policy "diagnosticos_salud: el dueño y su coach los leen" on public.diagnosticos_salud using ((select public.is_master()) or public.es_mi_atleta(usuario_id));
alter policy historial_del_marcador_ver on public.historial_del_marcador using (user_id = (select auth.uid()) or public.is_master() or (public.is_admin() and public.cuenta_activa() and public.atiendo_a(user_id)));
create policy exercise_media_admin_insert on storage.objects for insert to authenticated with check (bucket_id = 'exercise-media' and public.is_admin());
create policy exercise_media_admin_read on storage.objects for select to authenticated using (bucket_id = 'exercise-media' and public.is_admin());
