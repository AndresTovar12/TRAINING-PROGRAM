-- TRAZAS DEL GPS (8 dic 2026). Toda carrera con mapa sube su traza (GPS + sensor de movimiento, gzip) a este bucket PRIVADO, para ajustar la pausa
-- automática y el ritmo con carreras reales. Ruta: «<cuenta>/<id del entreno>.json.gz» (`src/lib/trazaGpsApi.js`).
--   · Subir: cada cuenta solo a SU carpeta (INSERT). Nadie puede cambiar ni borrar (sin políticas de UPDATE/DELETE).
--   · Leer: solo el DUEÑO (is_owner). Ojo: en esta app role 'admin' es el COACH; ningún coach ni atleta lee trazas, ni las propias.
--   · Se borran a los 90 días: la función «limpia-trazas» (pg_cron diario) pide los nombres vencidos a `trazas_vencidas` y los quita con la API de
--     Storage (Supabase no deja borrar storage.objects con SQL).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trazas', 'trazas', false, 20971520, array['application/gzip'])
on conflict (id) do nothing;

create policy "trazas: cada cuenta sube a su carpeta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'trazas' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "trazas: solo el dueño lee" on storage.objects
  for select to authenticated
  using (bucket_id = 'trazas' and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_owner));

-- Los nombres de las trazas de más de `dias` días (para «limpia-trazas»). Solo la llave de servicio.
create or replace function public.trazas_vencidas(dias integer, lote integer default 500)
returns table (name text)
language sql
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'trazas' and o.created_at < now() - make_interval(days => dias)
  order by o.created_at
  limit lote
$$;
revoke execute on function public.trazas_vencidas(integer, integer) from public, anon, authenticated;
grant execute on function public.trazas_vencidas(integer, integer) to service_role;

-- (Solo aditiva: `apply_migration` rechaza en silencio lo que lleva drop/update/unschedule.)
-- Una vez al día (04:35 UTC, después de «limpia-mensajes»).
select cron.schedule('limpia-trazas', '35 4 * * *', $cron$
  select net.http_post(url := 'https://ozwqqzrkgunrgxxwxmop.supabase.co/functions/v1/limpia-trazas', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb)
$cron$);
