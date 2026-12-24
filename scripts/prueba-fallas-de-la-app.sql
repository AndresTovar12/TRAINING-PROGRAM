-- Quién anota y quién lee `fallas_de_la_app` (24 dic 2026). Se corre con el SQL de Supabase y se deshace entero. Usa cuentas que ya existen, sin cambiarlas ni mostrar cuáles son.
begin;
create temp table r (prueba text, bien boolean) on commit drop;
grant all on r to authenticated;
select set_config('t.duenio', (select id::text from public.profiles where is_owner limit 1), true),
       set_config('t.coach', (select id::text from public.profiles where role = 'admin' and not coalesce(is_owner, false) limit 1), true),
       set_config('t.atleta', (select id::text from public.profiles where role = 'user' limit 1), true);
set local role authenticated;
-- La atleta anota una suya y no la puede leer; tampoco puede anotar a nombre de otra cuenta.
select set_config('request.jwt.claims', json_build_object('sub', current_setting('t.atleta'), 'role', 'authenticated')::text, true);
insert into public.fallas_de_la_app (cuenta, app, tipo, que) select current_setting('t.atleta')::uuid, 'Web', 'codigo', 'prueba ' || g from generate_series(1, 105) g;
insert into r select 'la atleta no lee el registro', count(*) = 0 from public.fallas_de_la_app;
do $$ begin
  insert into public.fallas_de_la_app (cuenta, app, tipo, que) values (current_setting('t.coach')::uuid, 'Web', 'codigo', 'a nombre de otro');
  insert into r values ('no se anota a nombre de otra cuenta', false);
exception when insufficient_privilege then insert into r values ('no se anota a nombre de otra cuenta', true); end $$;
do $$ begin
  insert into public.fallas_de_la_app (cuenta, app, tipo, que) values (current_setting('t.atleta')::uuid, 'Web', 'codigo', repeat('x', 301));
  insert into r values ('un texto largo se rechaza', false);
exception when check_violation then insert into r values ('un texto largo se rechaza', true); end $$;
do $$ begin
  delete from public.fallas_de_la_app;
  insert into r values ('nadie borra desde la app', false);
exception when insufficient_privilege then insert into r values ('nadie borra desde la app', true); end $$;
-- Un coach no lo puede leer.
select set_config('request.jwt.claims', json_build_object('sub', current_setting('t.coach'), 'role', 'authenticated')::text, true);
insert into r select 'un coach no lee el registro', count(*) = 0 from public.fallas_de_la_app;
-- El dueño sí, y quedan las 100 más recientes de esa cuenta.
select set_config('request.jwt.claims', json_build_object('sub', current_setting('t.duenio'), 'role', 'authenticated')::text, true);
insert into r select 'el dueño sí las lee', count(*) > 0 from public.fallas_de_la_app where que like 'prueba %';
insert into r select 'quedan 100 por cuenta', count(*) = 100 from public.fallas_de_la_app where cuenta = current_setting('t.atleta')::uuid;
reset role;
select prueba, bien from r;
rollback;
