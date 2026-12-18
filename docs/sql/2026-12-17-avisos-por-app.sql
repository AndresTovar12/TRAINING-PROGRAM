-- AVISOS A LA APP CORRECTA (17 dic 2026). El mismo código sale como dos apps de iPhone: «Training Lab» (com.traininglabapp.app) y «TL Completa»
-- (com.traininglabapp.pruebas). Apple solo entrega un aviso si se manda al identificador de la app que pidió la dirección.
-- SOLO SE AGREGA (regla del servidor compartido, ver CLAUDE.md): una columna con valor por omisión y una función nueva. `registra_dispositivo` se queda igual,
-- así las versiones de Training Lab que ya están instaladas siguen registrándose como Training Lab.

alter table public.dispositivos_push
  add column if not exists app text not null default 'com.traininglabapp.app';

do $$ begin
  alter table public.dispositivos_push add constraint dispositivos_push_app_conocida
    check (app in ('com.traininglabapp.app', 'com.traininglabapp.pruebas'));
exception when duplicate_object then null; end $$;

create or replace function public.registra_dispositivo_de_app(p_token text, p_plataforma text default 'ios', p_app text default 'com.traininglabapp.app')
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_app text := case when trim(coalesce(p_app, '')) = 'com.traininglabapp.pruebas' then 'com.traininglabapp.pruebas' else 'com.traininglabapp.app' end;
begin
  if auth.uid() is null or coalesce(trim(p_token), '') = '' then return; end if;
  insert into public.dispositivos_push (token, user_id, plataforma, app, actualizado_en)
  values (trim(p_token), auth.uid(), coalesce(nullif(trim(p_plataforma), ''), 'ios'), v_app, now())
  on conflict (token) do update set user_id = excluded.user_id, plataforma = excluded.plataforma, app = excluded.app, actualizado_en = now();
end $function$;

revoke all on function public.registra_dispositivo_de_app(text, text, text) from public, anon;
grant execute on function public.registra_dispositivo_de_app(text, text, text) to authenticated, service_role;
