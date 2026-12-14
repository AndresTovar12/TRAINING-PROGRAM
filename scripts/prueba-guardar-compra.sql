-- PRUEBAS DE «GUARDAR» UN PLAN COMPRADO (13 dic 2026, docs/sql/2026-12-13-guardar-compra.sql).
-- Se corre DENTRO de una transacción que se deshace: `begin; <este archivo>; rollback;`. Crea cuentas falsas (zzq_*) y una compra de mentira.
-- Al final: `select * from resultados order by n;` — cada fila dice si pasó.

create temp table resultados (n serial, prueba text, paso boolean, detalle text);
grant all on resultados to public;
grant all on sequence resultados_n_seq to public;

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.c@sin-correo.traininglabapp.com', '{"username":"zzq_coach"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.a@sin-correo.traininglabapp.com', '{"username":"zzq_duena"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.o@sin-correo.traininglabapp.com', '{"username":"zzq_ajena"}', now(), now());
update public.profiles set role = 'admin', perfil_completo = true, is_active = true where id = '00000000-0000-4000-8000-0000000000c1';
insert into public.vitrina_planes (id, coach_id, slug, titulo, contenido, tipo, precio_mxn, ventana_semanas)
  values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000c1', 'zzq-plan', 'Plan de prueba', 'programa', 'pago_unico', 500, 4);
insert into public.compras (id, vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, inicio)
  values ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1', 'pago_unico', 'activa', 500, current_date);

create or replace function pg_temp.como(id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true);
$$;
create or replace function pg_temp.guardada() returns timestamptz language sql as $$ select guardada_en from public.compras where id = '00000000-0000-4000-8000-0000000000e1' $$;

-- Otra persona y el propio coach que la vendió: no pueden.
do $$ declare quien uuid; begin
  foreach quien in array array['00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000c1']::uuid[] loop
    perform pg_temp.como(quien);
    set local role authenticated;
    begin
      perform public.guarda_compra('00000000-0000-4000-8000-0000000000e1', true);
      insert into resultados (prueba, paso, detalle) values ('una compra ajena no se puede guardar', false, 'la dejó guardar');
    exception when insufficient_privilege then
      insert into resultados (prueba, paso, detalle) values ('una compra ajena no se puede guardar', true, sqlerrm);
    end;
    reset role;
  end loop;
end $$;
insert into resultados (prueba, paso) select 'después de los intentos ajenos sigue a la vista', pg_temp.guardada() is null;

-- Sin sesión (anon): ni siquiera la puede llamar.
insert into resultados (prueba, paso) select 'sin sesión no se puede llamar', not has_function_privilege('anon', 'public.guarda_compra(uuid, boolean)', 'execute');

-- La dueña.
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
insert into resultados (prueba, paso) select 'la dueña la guarda', public.guarda_compra('00000000-0000-4000-8000-0000000000e1', true) is not null;
insert into resultados (prueba, paso) select 'la dueña la lee guardada (así la app sabe qué esconder)', count(*) = 1 from public.compras where id = '00000000-0000-4000-8000-0000000000e1' and guardada_en is not null;
do $$ declare n int; begin
  update public.compras set guardada_en = null, estado = 'cancelada' where id = '00000000-0000-4000-8000-0000000000e1';
  get diagnostics n = row_count;
  insert into resultados (prueba, paso, detalle) values ('la dueña no puede escribir la compra por fuera de la función', n = 0, n || ' filas');
end $$;
insert into resultados (prueba, paso) select 'la dueña la regresa', public.guarda_compra('00000000-0000-4000-8000-0000000000e1', false) is null;
select public.guarda_compra('00000000-0000-4000-8000-0000000000e1', true);
reset role;
insert into resultados (prueba, paso) select 'guardarla no cambia su estado (una membresía se sigue cobrando)', estado = 'activa' and cancelada_en is null from public.compras where id = '00000000-0000-4000-8000-0000000000e1';

-- Lo que hace el servidor.
update public.compras set periodo_hasta = now() + interval '30 days', actualizada_en = now() where id = '00000000-0000-4000-8000-0000000000e1';
insert into resultados (prueba, paso) select 'una renovación no la saca de guardados', pg_temp.guardada() is not null;
update public.compras set inicio = current_date, entrada_elegida_en = now() where id = '00000000-0000-4000-8000-0000000000e1';
insert into resultados (prueba, paso) select '«Volver a empezar» la pone a la vista', pg_temp.guardada() is null;
update public.compras set guardada_en = now(), estado = 'vencida' where id = '00000000-0000-4000-8000-0000000000e1';
update public.compras set estado = 'activa' where id = '00000000-0000-4000-8000-0000000000e1';
insert into resultados (prueba, paso) select 'volver a pagar una vencida la pone a la vista', pg_temp.guardada() is null;
