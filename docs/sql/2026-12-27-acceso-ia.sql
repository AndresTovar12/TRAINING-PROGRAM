-- ACCESO CON INTELIGENCIA ARTIFICIAL (27 dic 2026). Solo se agrega. Ver docs/app-store.md, punto 7.
-- La persona autoriza (o no) que su coach consulte sus datos de salud y sus entrenos con un asistente de IA. Sin fila = no autorizado.
-- Cerrada: cada quien solo pasa por sus dos funciones; si alguien autorizó o no, lo pregunta únicamente el servidor (el conector), nunca otra cuenta.
create table if not exists public.accesos_ia (
  persona_id uuid primary key references public.profiles(id) on delete cascade,
  activo boolean not null default false,
  cambiado_en timestamptz not null default now()
);
alter table public.accesos_ia enable row level security;
revoke all on public.accesos_ia from public, anon, authenticated;
grant all on public.accesos_ia to service_role;

create or replace function public.mi_acceso_ia() returns boolean
language sql stable security definer set search_path to '' as $f$
  select coalesce((select a.activo from public.accesos_ia a where a.persona_id = auth.uid()), false);
$f$;

create or replace function public.pon_mi_acceso_ia(p_activo boolean) returns boolean
language plpgsql security definer set search_path to '' as $f$
begin
  if auth.uid() is null then raise exception 'Entra a tu cuenta para cambiarlo.'; end if;
  -- Lo decide la persona en la app, nunca una IA conectada a su cuenta.
  if coalesce(auth.jwt() ->> 'client_id', '') <> '' then raise exception 'Esto solo se cambia en la app.'; end if;
  insert into public.accesos_ia as a (persona_id, activo) values (auth.uid(), coalesce(p_activo, false))
  on conflict (persona_id) do update set activo = excluded.activo, cambiado_en = now() where a.activo is distinct from excluded.activo;
  return coalesce(p_activo, false);
end $f$;

-- De estas personas, las que sí autorizaron. Solo la llama el servidor.
create or replace function public.con_acceso_ia(p_personas uuid[]) returns uuid[]
language sql stable security definer set search_path to '' as $f$
  select coalesce(array_agg(a.persona_id), '{}') from public.accesos_ia a where a.activo and a.persona_id = any (p_personas);
$f$;

revoke all on function public.mi_acceso_ia(), public.pon_mi_acceso_ia(boolean), public.con_acceso_ia(uuid[]) from public, anon, authenticated;
grant execute on function public.mi_acceso_ia(), public.pon_mi_acceso_ia(boolean) to authenticated, service_role;
grant execute on function public.con_acceso_ia(uuid[]) to service_role;
