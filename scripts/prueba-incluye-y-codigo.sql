-- PRUEBAS DE «LO QUE INCLUYE» Y «EL CÓDIGO ES EL USUARIO» (7 dic 2026, docs/sql/2026-12-07-incluye-y-codigo.sql).
-- Se corre DENTRO de una transacción que se deshace: `begin; <este archivo>; rollback;` (con la migración antes, si aún no está aplicada).
-- Crea cuentas falsas (zzq_*), se hace pasar por cada una con `request.jwt.claims` y deja el resultado en la tabla temporal `resultados`.
-- Al final: `select * from resultados order by n;` — cada fila dice si pasó.

create temp table resultados (n serial, prueba text, paso boolean, detalle text);
grant all on resultados to public;
grant all on sequence resultados_n_seq to public;

-- Cuentas falsas: dos coaches (C, D) y cuatro atletas de C (viejo, invitado sin chat, sin técnica, nuevo por código).
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.c@sin-correo.traininglabapp.com', '{"username":"zzq_coach"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.d@sin-correo.traininglabapp.com', '{"username":"zzq_otro"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.v@sin-correo.traininglabapp.com', '{"username":"zzq_viejo"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.i@sin-correo.traininglabapp.com', '{"username":"zzq_invitado"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.t@sin-correo.traininglabapp.com', '{"username":"zzq_sintec"}', now(), now()),
  ('00000000-0000-4000-8000-0000000000a4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzq.n@sin-correo.traininglabapp.com', '{"username":"zzq_nuevo"}', now(), now());
update public.profiles set role = 'admin', perfil_completo = true, is_active = true where id in ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1');
update public.profiles set coach_id = '00000000-0000-4000-8000-0000000000c1', is_active = true, perfil_completo = true
 where id in ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a3');
update public.profiles set is_active = true, perfil_completo = true where id = '00000000-0000-4000-8000-0000000000a4';
-- Como lo deja invitar-atleta: el invitado sin chat (ni técnica); el otro con chat y sin técnica.
insert into public.vinculo_incluye (atleta_id, profesional_id, chat, tecnica, origen) values
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000c1', false, false, 'invitacion'),
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000c1', true, false, 'invitacion');

insert into resultados (prueba, paso, detalle)
select 'un coach nuevo empieza con su usuario como código', codigo_coach = 'zzq_coach', codigo_coach from public.profiles where id = '00000000-0000-4000-8000-0000000000c1';
insert into resultados (prueba, paso, detalle)
select 'después de la migración, todos los códigos son iguales al usuario', count(*) = 0, count(*)::text || ' distintos'
  from public.profiles where role = 'admin' and codigo_coach is distinct from username;
insert into resultados (prueba, paso)
select 'atleta viejo, sin fila: chat y técnica',
  public.vinculo_escribible('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1')
  and public.vinculo_tecnica('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1');
insert into resultados (prueba, paso)
select 'invitado con el chat apagado: sin chat', not public.vinculo_escribible('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000c1');
insert into resultados (prueba, paso)
select 'técnica apagada: chat sí, técnica no',
  public.vinculo_escribible('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000c1')
  and not public.vinculo_tecnica('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000c1');
insert into resultados (prueba, paso)
select 'buscar «ZZQ_Coach» encuentra a zzq_coach (sin mayúsculas)', public.coach_por_referencia('  ZZQ_Coach ') = '00000000-0000-4000-8000-0000000000c1';

-- Lo de abajo, haciéndose pasar por cada cuenta.
create or replace function pg_temp.como(id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true);
$$;

-- El invitado sin chat no puede escribir; el de técnica apagada no puede mandar técnica.
select pg_temp.como('00000000-0000-4000-8000-0000000000a2');
set local role authenticated;
insert into resultados (prueba, paso) select 'invitado sin chat: puede_escribir dice que no', not public.puede_escribir('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000c1');
reset role;
select pg_temp.como('00000000-0000-4000-8000-0000000000a3');
set local role authenticated;
do $$ begin
  perform public.mandar_tecnica('00000000-0000-4000-8000-0000000000c1', 'Sentadilla', null, null, null, '00000000-0000-4000-8000-0000000000a3/00000000-0000-4000-8000-0000000000c1/x.mp4', 'video/mp4', 10, 1000);
  insert into resultados (prueba, paso, detalle) values ('técnica apagada: no puede mandar video de técnica', false, 'lo dejó mandar');
exception when others then
  insert into resultados (prueba, paso, detalle) values ('técnica apagada: no puede mandar video de técnica', sqlerrm ~ 'No le puedes mandar', sqlerrm);
end $$;
-- El atleta no puede cambiar su fila.
do $$ begin
  update public.vinculo_incluye set tecnica = true where atleta_id = '00000000-0000-4000-8000-0000000000a3';
  insert into resultados (prueba, paso, detalle) values ('el atleta no puede cambiar lo que incluye', false, 'lo dejó');
exception when others then
  insert into resultados (prueba, paso, detalle) values ('el atleta no puede cambiar lo que incluye', true, sqlerrm);
end $$;
do $$ begin
  perform public.cambia_lo_que_incluye('00000000-0000-4000-8000-0000000000a3', true, true);
  insert into resultados (prueba, paso, detalle) values ('el atleta no puede usar cambia_lo_que_incluye', false, 'lo dejó');
exception when others then
  insert into resultados (prueba, paso, detalle) values ('el atleta no puede usar cambia_lo_que_incluye', true, sqlerrm);
end $$;
reset role;

-- El coach principal sí: técnica prendida prende el chat.
select pg_temp.como('00000000-0000-4000-8000-0000000000c1');
set local role authenticated;
do $$ declare f public.vinculo_incluye; begin
  f := public.cambia_lo_que_incluye('00000000-0000-4000-8000-0000000000a2', false, true);
  insert into resultados (prueba, paso, detalle) values ('el coach principal la cambia; técnica prende el chat', f.chat and f.tecnica, f.chat::text || '/' || f.tecnica::text);
  f := public.cambia_lo_que_incluye('00000000-0000-4000-8000-0000000000a2', false, true);
  f := public.cambia_lo_que_incluye('00000000-0000-4000-8000-0000000000a2', false, false);
  insert into resultados (prueba, paso, detalle) values ('apagar el chat apaga la técnica', not f.chat and not f.tecnica, f.chat::text || '/' || f.tecnica::text);
end $$;
-- El código no se cambia directo; con cambia_mi_codigo, no igual al usuario de otro.
do $$ begin
  update public.profiles set codigo_coach = 'zzq_nuevo_codigo' where id = '00000000-0000-4000-8000-0000000000c1';
  insert into resultados (prueba, paso, detalle) values ('el código no se cambia directo desde la app', false, 'lo dejó');
exception when others then
  insert into resultados (prueba, paso, detalle) values ('el código no se cambia directo desde la app', sqlerrm ~ 'Tu código', sqlerrm);
end $$;
do $$ begin
  perform public.cambia_mi_codigo('zzq_otro');
  insert into resultados (prueba, paso, detalle) values ('no se puede poner un código igual al usuario de otro', false, 'lo dejó');
exception when others then
  insert into resultados (prueba, paso, detalle) values ('no se puede poner un código igual al usuario de otro', sqlerrm ~ 'en uso', sqlerrm);
end $$;
insert into resultados (prueba, paso) select 'codigo_libre: el usuario de otro no está libre; uno nuevo sí', not public.codigo_libre('ZZQ_OTRO') and public.codigo_libre('zzq.nuevo.cod') and not public.codigo_libre('ab');
do $$ begin
  insert into resultados (prueba, paso, detalle) values ('cambia_mi_codigo con uno libre', public.cambia_mi_codigo('Zzq.Entrena') = 'Zzq.Entrena', null);
exception when others then
  insert into resultados (prueba, paso, detalle) values ('cambia_mi_codigo con uno libre', false, sqlerrm);
end $$;
-- Los ajustes de su código: sin chat (y por la regla, sin técnica).
update public.profiles set codigo_chat = false, codigo_tecnica = false where id = '00000000-0000-4000-8000-0000000000c1';
reset role;

-- Al revés: un usuario no puede ser igual al código de otra persona.
select pg_temp.como('00000000-0000-4000-8000-0000000000d1');
set local role authenticated;
do $$ begin
  update public.profiles set username = 'zzq.entrena' where id = '00000000-0000-4000-8000-0000000000d1';
  insert into resultados (prueba, paso, detalle) values ('no se puede poner un usuario igual al código de otro', false, 'lo dejó');
exception when others then
  insert into resultados (prueba, paso, detalle) values ('no se puede poner un usuario igual al código de otro', sqlerrm ~ 'en uso', sqlerrm);
end $$;
insert into resultados (prueba, paso) select 'nombre_libre ve los códigos de otros', not public.nombre_libre('ZZQ.ENTRENA') and public.nombre_libre('zzq_otro');
-- Si el código era igual al usuario, cambia con él.
update public.profiles set username = 'zzq_otro2' where id = '00000000-0000-4000-8000-0000000000d1';
insert into resultados (prueba, paso, detalle) select 'el código sigue al usuario', codigo_coach = 'zzq_otro2', codigo_coach from public.profiles where id = '00000000-0000-4000-8000-0000000000d1';
reset role;

-- Unirse con el código guarda la fila con los ajustes del coach en ese momento.
select pg_temp.como('00000000-0000-4000-8000-0000000000a4');
set local role authenticated;
do $$ declare r jsonb; begin
  r := public.agregar_a_mi_equipo('zzq.entrena');
  insert into resultados (prueba, paso, detalle) values ('unirse con el código (nuevo código, con mayúsculas distintas)', r->>'tipo' = 'principal', r::text);
exception when others then
  insert into resultados (prueba, paso, detalle) values ('unirse con el código (nuevo código, con mayúsculas distintas)', false, sqlerrm);
end $$;
reset role;
insert into resultados (prueba, paso, detalle)
select 'unirse con el código guarda la fila con los ajustes del coach', count(*) = 1 and bool_and(origen = 'codigo' and not chat and not tecnica), json_agg(i)::text
  from public.vinculo_incluye i where atleta_id = '00000000-0000-4000-8000-0000000000a4';
insert into resultados (prueba, paso)
select 'y ese atleta queda sin chat', not public.vinculo_escribible('00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-0000000000c1');
