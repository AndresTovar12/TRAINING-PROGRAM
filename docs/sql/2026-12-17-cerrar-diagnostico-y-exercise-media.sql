-- REVISIÓN DE SEGURIDAD (17 dic 2026). Dos huecos que encontró la revisión de cuentas desconocidas. APLICADA con apply_migration
-- (`cerrar_diagnostico_y_exercise_media`).
--
-- 1) DIAGNÓSTICO DE APPLE SALUD (`diagnosticos_salud`, docs/sql/2026-11-26-diagnosticos-salud.sql). La regla de lectura decía `is_admin() or is_master()`:
--    `is_admin()` es «cualquier coach», y cualquiera puede registrarse como coach. Así, un coach nuevo leía el diagnóstico de cualquier persona (versión de
--    iOS, si dio permisos, errores). Ahora lo lee el dueño de la app y el coach principal de esa persona (`es_mi_atleta`). El equipo (fisio, etc.) no.
--
-- 2) ARCHIVOS VIEJOS DE EJERCICIOS (bucket `exercise-media`). Ya nadie sube ahí (los videos van a R2), pero quedaban 3 archivos y las reglas de cambiar y
--    borrar decían solo `is_admin()`: cualquier coach podía reemplazar o borrar los de otro. Ahora solo su dueño (`owner_id`) o el dueño de la app.
--    Subir y ver no cambian (subir deja al que sube como dueño).
--
-- Pruebas: con un coach recién registrado dentro de una transacción que se deshace (no queda ninguna cuenta).
-- Revertir: volver a crear las dos políticas de antes, con `using ((select public.is_admin()) or (select public.is_master()))` en la 1 y
--           `using (bucket_id = 'exercise-media' and public.is_admin())` en las de update y delete de la 2.

drop policy if exists "diagnosticos_salud: el administrador los lee" on public.diagnosticos_salud;
create policy "diagnosticos_salud: el dueño y su coach los leen" on public.diagnosticos_salud
  for select to authenticated
  using ((select public.is_master()) or public.es_mi_atleta(usuario_id));

drop policy if exists exercise_media_admin_update on storage.objects;
create policy exercise_media_dueno_update on storage.objects
  for update to authenticated
  using (bucket_id = 'exercise-media' and (owner_id = (select auth.uid())::text or (select public.is_master())))
  with check (bucket_id = 'exercise-media' and (owner_id = (select auth.uid())::text or (select public.is_master())));

drop policy if exists exercise_media_admin_delete on storage.objects;
create policy exercise_media_dueno_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'exercise-media' and (owner_id = (select auth.uid())::text or (select public.is_master())));
