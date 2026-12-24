-- LA APP ANOTA SUS FALLAS (24 dic 2026, encargo «el entreno nunca se traba», punto 8). Una fila por falla (`src/lib/fallasDeLaApp.js`): fecha, cuál app, versión, iOS,
-- pantalla, qué falló y la cuenta. Sin nombres, correos, ubicación ni nada que la persona haya escrito: la app lo limpia antes de mandarlo (`src/lib/fallaLimpia.js`).
-- Cada cuenta solo agrega las suyas. SOLO EL DUEÑO las lee (`is_master()`); un coach recibe la lista vacía. Se borran con la cuenta. Solo agrega: nada existente cambia.
-- Topes: la app manda 20 por sesión; aquí se guardan las 100 más recientes de cada cuenta. Prueba: `scripts/prueba-fallas-de-la-app.sql`.

create table if not exists public.fallas_de_la_app (
  id uuid primary key default gen_random_uuid(),
  cuenta uuid not null references auth.users(id) on delete cascade,
  creado_en timestamptz not null default now(),   -- cuándo falló, según el teléfono
  recibido_en timestamptz not null default now(),
  app text check (app in ('Training Lab', 'TL Completa', 'Web')),
  version text check (char_length(version) <= 40),
  ios text check (char_length(ios) <= 20),
  pantalla text check (char_length(pantalla) <= 30),
  tipo text not null check (tipo in ('pantalla', 'entreno', 'codigo', 'promesa', 'aviso')),
  que text not null check (char_length(que) <= 300),
  donde text check (char_length(donde) <= 400)
);

create index if not exists fallas_de_la_app_cuenta on public.fallas_de_la_app (cuenta, recibido_en desc);
create index if not exists fallas_de_la_app_recibido on public.fallas_de_la_app (recibido_en desc);

alter table public.fallas_de_la_app enable row level security;
revoke all on public.fallas_de_la_app from anon, authenticated;
grant insert, select on public.fallas_de_la_app to authenticated;

create policy "fallas_de_la_app: anota las suyas" on public.fallas_de_la_app
  for insert to authenticated with check (cuenta = (select auth.uid()));

create policy "fallas_de_la_app: solo el dueño las lee" on public.fallas_de_la_app
  for select to authenticated using ((select public.is_master()));

create or replace function public.fallas_de_la_app_deja_100()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.fallas_de_la_app f
  where f.cuenta = new.cuenta
    and f.id not in (
      select x.id from public.fallas_de_la_app x
      where x.cuenta = new.cuenta
      order by x.recibido_en desc, x.creado_en desc, x.id desc
      limit 100
    );
  return null;
end;
$$;

revoke all on function public.fallas_de_la_app_deja_100() from public, anon, authenticated;

create trigger fallas_de_la_app_deja_100
  after insert on public.fallas_de_la_app
  for each row execute function public.fallas_de_la_app_deja_100();
