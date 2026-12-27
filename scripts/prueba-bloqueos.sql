-- PRUEBA DE «BLOQUEAR PERFIL» Y DE LAS PALABRAS NO PERMITIDAS (26 dic 2026, docs/sql/2026-12-26-app-store.sql).
-- Se corre DENTRO de una transacción que se deshace: `begin; <este archivo>; rollback;`. Crea cuentas falsas (zzq_*): no toca ninguna de verdad.
create temp table resultados (n serial, prueba text, paso boolean);
grant all on resultados to public; grant all on sequence resultados_n_seq to public;
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.c@sin-correo.traininglabapp.com', '{"username":"zzq_coach"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.a@sin-correo.traininglabapp.com', '{"username":"zzq_uno"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.o@sin-correo.traininglabapp.com', '{"username":"zzq_dos"}', now(), now());
update public.profiles set role = 'admin', perfil_completo = true, is_active = true where id = '00000000-0000-4000-8000-0000000000c1';

create function pg_temp.como(id uuid) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) $$;
create function pg_temp.anota(p text, b boolean) returns void language sql as $$ insert into resultados (prueba, paso) values (p, b) $$;

do $$ begin
  perform pg_temp.como('00000000-0000-4000-8000-0000000000a1'); set local role authenticated;
  perform public.bloquear_perfil('ZZQ_Coach'); perform public.bloquear_perfil('zzq_coach');
  perform pg_temp.anota('bloquea (y dos veces no falla)', jsonb_array_length(public.mis_perfiles_bloqueados()) = 1);
  begin perform public.bloquear_perfil('zzq_no_existe'); perform pg_temp.anota('uno que no existe no se bloquea', false); exception when others then perform pg_temp.anota('uno que no existe no se bloquea', true); end;
  begin perform 1 from public.perfiles_bloqueados; perform pg_temp.anota('la tabla no se lee', false); exception when insufficient_privilege then perform pg_temp.anota('la tabla no se lee', true); end;
  reset role;
  perform pg_temp.como('00000000-0000-4000-8000-0000000000a2'); set local role authenticated;
  perform pg_temp.anota('otra persona no ve bloqueos ajenos', jsonb_array_length(public.mis_perfiles_bloqueados()) = 0);
  reset role;
  perform pg_temp.como('00000000-0000-4000-8000-0000000000c1'); set local role authenticated;
  perform pg_temp.anota('el coach no se entera', jsonb_array_length(public.mis_perfiles_bloqueados()) = 0);
  begin perform public.bloquear_perfil('zzq_coach'); perform pg_temp.anota('nadie se bloquea a sí mismo', false); exception when others then perform pg_temp.anota('nadie se bloquea a sí mismo', true); end;
  reset role;
  perform pg_temp.como('00000000-0000-4000-8000-0000000000a1'); set local role authenticated;
  perform public.desbloquear_perfil('zzq_coach');
  perform pg_temp.anota('desbloquea', jsonb_array_length(public.mis_perfiles_bloqueados()) = 0);
  begin update public.profiles set fecha_nacimiento = current_date - 365 * 10 where id = auth.uid(); perform pg_temp.anota('10 años no se guarda', false); exception when others then perform pg_temp.anota('10 años no se guarda', sqlerrm like 'Debes tener al menos 13%'); end;
  update public.profiles set fecha_nacimiento = '1990-05-05' where id = auth.uid();
  perform pg_temp.anota('un adulto sí se guarda', (select fecha_nacimiento = '1990-05-05' from public.profiles where id = auth.uid()));
  reset role;
end $$;
select jsonb_agg(jsonb_build_object('prueba', prueba, 'paso', paso) order by n) as resultado from resultados;
