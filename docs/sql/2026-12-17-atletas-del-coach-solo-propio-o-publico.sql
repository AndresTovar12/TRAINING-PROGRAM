-- CUÁNTOS ATLETAS TIENE UN COACH, SOLO PARA QUIEN DEBE VERLO (revisión de seguridad, 17 dic 2026). APLICADA con apply_migration
-- (`atletas_del_coach_solo_propio_o_publico`).
--
-- `atletas_del_coach(p_coach)` contestaba por CUALQUIER coach: un coach recién registrado podía saber cuántos atletas tiene otro. Ahora contesta solo:
--   · por uno mismo («Tu página», src/features/vitrina/TuPagina.jsx);
--   · al dueño de la app;
--   · por un coach con página pública (activo, sin vitrina suspendida y con al menos un plan publicado). Ahí el número ya sale en `perfil_publico`,
--     que la llama por dentro.
-- Para cualquier otro caso devuelve null (la app lo muestra como 0). El conteo es el mismo de antes.
-- Revertir: quitar el `where` final (la función de antes es el mismo select sin esa condición).

create or replace function public.atletas_del_coach(p_coach uuid)
 returns integer
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select (
    select count(distinct a)::int from (
      select id as a from public.profiles where coach_id = p_coach and role = 'user'
      union select atleta_id from public.equipo where profesional_id = p_coach
      union select atleta_id from public.compras where coach_id = p_coach and atleta_id is not null and estado in ('activa', 'gracia', 'vencida', 'cancelada')
    ) x where a is not null
  )
  where p_coach = auth.uid()
     or public.is_master()
     or exists (
       select 1 from public.profiles p
        where p.id = p_coach and p.role = 'admin' and coalesce(p.is_active, true) and not p.vitrina_suspendida
          and exists (select 1 from public.vitrina_planes v where v.coach_id = p.id and v.estado = 'publicado')
     );
$function$;
