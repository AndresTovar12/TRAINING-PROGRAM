/* Lo mínimo de la base para probar `docs/sql/2026-12-26-seguridad.sql` en local: las tablas que toca, con sus columnas de verdad, y falsos de lo que pone Supabase (auth, net, cron). */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const MIGRACION = readFileSync(path.resolve(import.meta.dirname, '../docs/sql/2026-12-26-seguridad.sql'), 'utf8');
export const FALSOS = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema net; create schema cron;
grant usage on schema auth, public to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create table public.llamadas_falsas (url text);
create function net.http_post(url text, headers jsonb default '{}', body jsonb default '{}') returns bigint language sql as $$ insert into public.llamadas_falsas values (url); select 1::bigint $$;
create function cron.schedule(nombre text, cada text, orden text) returns bigint language sql as $$ select 1::bigint $$;
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, username text not null, full_name text, role text not null default 'user',
  is_owner boolean not null default false, coach_id uuid references public.profiles(id) on delete set null, is_active boolean not null default true, perfil_completo boolean not null default false);
create table public.codigos_previos (correo text primary key, codigo_hash text not null, expira_en timestamptz not null, intentos integer not null default 0,
  creado_en timestamptz not null default now(), verificado_en timestamptz, ficha_hash text, usado_en timestamptz);
create table public.codigos_de_correo (user_id uuid primary key references auth.users(id) on delete cascade, correo text not null, codigo_hash text not null, expira_en timestamptz not null,
  intentos integer not null default 0, creado_en timestamptz not null default now());
create table public.frenos_de_uso (id bigint generated always as identity primary key, ambito text not null, clave text not null, creado_en timestamptz not null default now());
create index frenos_de_uso_busca_idx on public.frenos_de_uso (ambito, clave, creado_en desc);
create table public.fallas_de_la_app (id uuid primary key default gen_random_uuid(), cuenta uuid not null references auth.users(id) on delete cascade, creado_en timestamptz not null default now(),
  recibido_en timestamptz not null default now(), app text check (app in ('Training Lab', 'TL Completa', 'Web')), version text check (char_length(version) <= 40), ios text check (char_length(ios) <= 20),
  pantalla text check (char_length(pantalla) <= 30), tipo text not null check (tipo in ('pantalla', 'entreno', 'codigo', 'promesa', 'aviso')), que text not null check (char_length(que) <= 300),
  donde text check (char_length(donde) <= 400));
create function public.is_master() returns boolean language sql stable security definer set search_path = 'public' as $$ select exists (select 1 from public.profiles where id = auth.uid() and is_owner) $$;
grant select, insert, update on public.profiles, public.fallas_de_la_app to authenticated;
grant all on all tables in schema public to service_role; grant usage on all sequences in schema public to service_role;
`;

export const DUENO = '00000000-0000-4000-8000-000000000001';
export const COACH = '00000000-0000-4000-8000-000000000002';
export const ATLETA = '00000000-0000-4000-8000-000000000003';
export const PERSONAS = `
insert into auth.users (id) values ('${DUENO}'), ('${COACH}'), ('${ATLETA}');
insert into public.profiles (id, username, full_name, role, is_owner, coach_id, perfil_completo) values
  ('${DUENO}', 'dueno', 'Dueño', 'admin', true, null, true), ('${COACH}', 'coach', 'Coach Uno', 'admin', false, null, true), ('${ATLETA}', 'atleta', 'Atleta Uno', 'user', false, '${COACH}', true);
`;
