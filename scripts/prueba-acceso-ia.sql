-- PRUEBA DEL ACCESO CON IA (27 dic 2026, docs/sql/2026-12-27-acceso-ia.sql). Se corre DENTRO de una transacción que se deshace: `begin; <este archivo>; rollback;`.
-- Crea cuentas falsas (zzq_*): no toca ninguna de verdad.
create temp table resultados (n serial, prueba text, paso boolean);
grant all on resultados to public; grant all on sequence resultados_n_seq to public;
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.c@sin-correo.traininglabapp.com', '{"username":"zzq_coach"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.a@sin-correo.traininglabapp.com', '{"username":"zzq_uno"}', now(), now());
create function pg_temp.como(id uuid, cliente text default null) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated', 'client_id', cliente)::text, true) $$;
create function pg_temp.anota(p text, b boolean) returns void language sql as $$ insert into resultados (prueba, paso) values (p, b) $$;
do $$ declare a uuid := '00000000-0000-4000-8000-0000000000a1'; c uuid := '00000000-0000-4000-8000-0000000000c1'; begin
  perform pg_temp.como(a); set local role authenticated;
  perform pg_temp.anota('nace apagado', public.mi_acceso_ia() = false);
  perform public.pon_mi_acceso_ia(true);
  perform pg_temp.anota('lo enciende', public.mi_acceso_ia());
  begin perform 1 from public.accesos_ia; perform pg_temp.anota('la tabla no se lee', false); exception when insufficient_privilege then perform pg_temp.anota('la tabla no se lee', true); end;
  begin perform public.con_acceso_ia(array[a]); perform pg_temp.anota('una cuenta no puede preguntar por otra', false); exception when insufficient_privilege then perform pg_temp.anota('una cuenta no puede preguntar por otra', true); end;
  reset role; perform pg_temp.como(a, 'una-ia'); set local role authenticated;
  begin perform public.pon_mi_acceso_ia(false); perform pg_temp.anota('una IA no lo cambia', false); exception when raise_exception then perform pg_temp.anota('una IA no lo cambia', true); end;
  reset role; perform pg_temp.como(c); set local role authenticated;
  perform pg_temp.anota('el de otra persona no cambia', public.mi_acceso_ia() = false);
  reset role; set local role service_role;
  perform pg_temp.anota('el servidor ve solo a quien autorizó', public.con_acceso_ia(array[a, c]) = array[a]);
  reset role; perform pg_temp.como(a); set local role authenticated;
  perform public.pon_mi_acceso_ia(false);
  reset role; set local role service_role;
  perform pg_temp.anota('al apagarlo deja de salir', public.con_acceso_ia(array[a, c]) = '{}');
  reset role; delete from public.profiles where id = a;
  perform pg_temp.anota('se borra con la cuenta', not exists (select 1 from public.accesos_ia where persona_id = a));
end $$;
select jsonb_agg(jsonb_build_object('prueba', prueba, 'paso', paso) order by n) as resultado from resultados;
