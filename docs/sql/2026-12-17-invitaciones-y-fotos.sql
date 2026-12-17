-- REVISIÓN DE SEGURIDAD, SEGUNDA PARTE (17 dic 2026). APLICADA con apply_migration (`invitaciones_y_lista_de_fotos`).
--
-- 1) INVITACIONES. La regla para crear una decía solo «quien invita firma con su nombre» (`coach_id = auth.uid()`). La casilla `atleta_id` (a qué atleta
--    abre el link) no se revisaba: un coach podía escribir a mano, sin la app, una invitación para el atleta de relleno de OTRO coach, abrir ese link
--    y quedarse con él y con su plan. Ahora el atleta tiene que estar en su lista (`es_mi_atleta`). La app nunca escribe aquí directo: lo hace
--    `invitar-atleta` con la llave de servicio, y siempre para un atleta que acaba de poner en la lista de quien invita. Segundo seguro en
--    `activar-invitacion`: el link no se abre si ese atleta ya no está en la lista de quien invitó.
--
-- 2) FOTOS DE PERFIL (bucket `avatars`, público). La regla de lectura dejaba a cualquier coach LISTAR el cajón entero (la carpeta de cada foto es el id
--    de su dueño). Ahora cada quien solo lista su carpeta. Las fotos se siguen viendo por su link público: eso no pasa por esta regla.
--
-- Pruebas: con un coach recién registrado, dentro de una transacción que se deshace.
-- Revertir: la 1 con `with check (is_master() or (is_admin() and cuenta_activa() and coach_id = auth.uid()))`; la 2 con
--           `using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()))`, llamada avatars_read_own_or_admin.

drop policy if exists invitaciones_crear on public.invitaciones;
create policy invitaciones_crear on public.invitaciones
  for insert
  with check (
    public.is_master()
    or (public.is_admin() and public.cuenta_activa() and coach_id = (select auth.uid())
        and (atleta_id is null or public.es_mi_atleta(atleta_id)))
  );

drop policy if exists avatars_read_own_or_admin on storage.objects;
create policy avatars_read_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
