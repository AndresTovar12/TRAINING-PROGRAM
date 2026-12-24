-- PRUEBAS DE «ELIMINAR Y RECUPERAR ATLETAS» (24 dic 2026, docs/sql/2026-12-24-eliminar-y-recuperar-atletas.sql y, el segundo bloque,
-- docs/sql/2026-12-24-ajustes-eliminar-y-recuperar.sql).
-- Se corre DENTRO de una transacción que se deshace: `begin; <este archivo>; rollback;` (con la migración antes, si aún no está aplicada).
-- Cuentas inventadas (tr_*). Al final: una fila por prueba; `paso` dice si salió bien.
create temp table resultados (n serial, prueba text, paso boolean, detalle text);
grant all on resultados to public; grant all on sequence resultados_n_seq to public;

create or replace function pg_temp.soy(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true) $$;
create or replace function pg_temp.falla(q text) returns text language plpgsql as $$
begin execute q; return 'ENTRÓ'; exception when others then return sqlerrm; end $$;

do $t$
declare
  nom text[] := array['tr_ca','tr_cb','tr_directo','tr_gratis','tr_equipo','tr_seva','tr_nuevo','tr_pago','tr_cambio','tr_amedias'];
  u uuid[] := array(select gen_random_uuid() from generate_series(1, 10));
  ca uuid; cb uuid; directo uuid; gratis uuid; delequipo uuid; seva uuid; nuevo uuid; pago uuid; cambio uuid; dueno uuid := public.master_id();
  g uuid; v uuid; vp uuid; c1 uuid; c2 uuid; cp uuid; i int; j jsonb; e text; n0 int; sem text; hoy_ text; pd uuid; pc uuid; pe uuid; pb uuid; st jsonb; av0 int; no_codigo text := 'No puedes unirte con este código. Solicita una invitación a tu entrenador.';
begin
  for i in 1..10 loop
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
    values (u[i], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', nom[i] || '@prueba.invalid', jsonb_build_object('username', nom[i], 'full_name', nom[i]));
  end loop;
  ca := u[1]; cb := u[2]; directo := u[3]; gratis := u[4]; delequipo := u[5]; seva := u[6]; nuevo := u[7]; pago := u[8]; cambio := u[9];
  perform set_config('app.completando_perfil', 'on', true);
  update profiles set role = 'admin', perfil_completo = true where id in (ca, cb);
  update profiles set perfil_completo = true where id = any(u);
  update profiles set codigo_coach = 'trcodigoca' where id = ca;
  update profiles set perfil_completo = false where id = u[10];
  update profiles set coach_id = ca where id in (directo, cambio);
  update profiles set coach_id = cb where id in (delequipo, seva);
  perform set_config('app.completando_perfil', 'off', true);
  insert into equipo (atleta_id, profesional_id, estado, aceptado_en) values (delequipo, ca, 'activo', now()), (seva, ca, 'activo', now());
  insert into vinculo_incluye (atleta_id, profesional_id, chat, tecnica, origen) values (directo, ca, true, false, 'invitacion');

  -- Un plan gratis publicado de CA, y uno pagado (la compra se mete a mano).
  insert into programas_guardados (name, created_by, data) values ('Fuerza', ca, '{"kind":"periodized","phases":[{"id":"p1","name":"A","weekData":[{"num":1,"days":[{"day":"Lun","cat":"gym","exercises":[]},{"day":"Mié","cat":"gym","exercises":[]}]}]}]}') returning id into g;
  perform pg_temp.soy(ca); set local role authenticated;
  insert into vitrina_planes (coach_id, programa_guardado_id, contenido, slug, titulo, tipo, precio_mxn, gratis, ventana_semanas) values (ca, g, 'programa', 'fuerza', 'Fuerza', 'pago_unico', 0, true, 4) returning id into v;
  insert into vitrina_planes (coach_id, programa_guardado_id, contenido, slug, titulo, tipo, precio_mxn, ventana_semanas) values (ca, g, 'programa', 'caro', 'Caro', 'pago_unico', 600, 4) returning id into vp;
  perform publicar_plan(v); perform publicar_plan(vp);
  perform pg_temp.soy(directo); c1 := empezar_gratis('tr_ca', 'fuerza');
  perform pg_temp.soy(gratis); c2 := empezar_gratis('tr_ca', 'fuerza');
  reset role;
  insert into compras (vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, version_n, canal, inicio) values (vp, pago, ca, 'pago_unico', 'activa', 600, 1, 'web', current_date) returning id into cp;
  insert into compras (vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, version_n, canal, inicio) values (vp, directo, ca, 'pago_unico', 'activa', 600, 1, 'web', current_date);
  update compras set inicio = current_date - 20, entrada_elegida_en = now() - interval '20 days', fase_de_entrada = 'p1' where id in (c1, c2);

  -- El plan que CA le armó a cada uno, con avance: fase A, semana 2 (puesta hace 3 semanas), una sesión hecha. «equipo» lo tiene en el lugar de CA.
  sem := to_char(current_date - 21, 'IYYY-"W"IW'); hoy_ := to_char(current_date, 'IYYY-"W"IW');
  insert into plans (user_id, title, status, data, created_by) values (directo, 'De CA', 'active', '{"kind":"periodized","phases":[{"id":"p-aaaa","weekData":[{"num":1,"days":[{"day":"Lun"}]},{"num":2,"days":[{"day":"Lun"}]}]}]}', ca) returning id into pd;
  insert into plans (user_id, title, status, data, created_by) select cambio, title, status, data, ca from plans where id = pd returning id into pc;
  insert into plans (user_id, title, status, data, created_by, profesional_id) select delequipo, title, status, data, ca, ca from plans where id = pd returning id into pe;
  st := jsonb_build_object('wr:wellness', '{"x":1}'::jsonb, 'wr:sessions', '{"p-aaaa-w1-d0":{"completed":true,"kg":80},"p-vieja-w1-d0":{"completed":true}}'::jsonb,
    'wr:cursor', jsonb_build_object('phaseId', 'p-aaaa', 'weekNum', 2, 'dayIdx', 0, 'fijadoEn', sem, 'motivo', 'calendario'));
  insert into user_app_state (user_id, data) values (directo, st || jsonb_build_object('wr:cursor@compra:' || c1, jsonb_build_object('phaseId', 'p1', 'weekNum', 1, 'fijadoEn', sem))), (cambio, st),
    (delequipo, jsonb_build_object('wr:sessions@' || ca, st->'wr:sessions', 'wr:cursor@' || ca, st->'wr:cursor'));

  ---------------------------------------------------------------- ELIMINAR
  set local role authenticated; perform pg_temp.soy(ca);
  j := quitar_atleta_de_mi_lista(directo);
  insert into resultados (prueba, paso, detalle) values ('eliminar contesta lo de antes y de qué lista salió', (select array_agg(k order by k) from jsonb_object_keys(j) k) = array['coach_id','id','is_active','quitado_de'] and j->>'quitado_de' = ca::text and j->>'coach_id' is null, j::text);
  perform quitar_atleta_de_mi_lista(gratis); perform quitar_atleta_de_mi_lista(delequipo); perform quitar_atleta_de_mi_lista(cambio);
  e := pg_temp.falla(format('select public.quitar_atleta_de_mi_lista(%L)', pago));
  insert into resultados (prueba, paso, detalle) values ('quien solo tiene un plan PAGADO no se puede eliminar', e = 'Esta persona no está en tu lista', e);
  e := pg_temp.falla(format('select public.quitar_atleta_de_mi_lista(%L)', nuevo));
  insert into resultados (prueba, paso, detalle) values ('no se elimina a un atleta ajeno', e = 'Esta persona no está en tu lista', e);
  reset role;
  insert into resultados (prueba, paso, detalle) select 'el plan pagado de un atleta directo no se cierra', count(*) = 1, count(*)::text from compras where atleta_id = directo and precio_mxn > 0 and estado = 'activa';
  insert into resultados (prueba, paso, detalle) select 'sus planes gratis se cerraron', count(*) = 2, count(*)::text from compras where id in (c1, c2) and estado = 'cancelada';
  insert into resultados (prueba, paso, detalle) select 'el del equipo salió de mi lista y su coach principal no cambió', p.coach_id = cb and q.estado = 'quitado', q.estado from profiles p join equipo q on q.atleta_id = p.id and q.profesional_id = ca where p.id = delequipo;

  ---------------------------------------------------------------- EL PLAN SE CIERRA
  insert into resultados (prueba, paso, detalle) select 'plan · al eliminar se cierra, no se borra', count(*) = 3 and bool_and(status = 'archived' and profesional_id = ca), string_agg(status, ',') from plans where id in (pd, pc, pe);
  insert into resultados (prueba, paso, detalle) select 'plan · su historial y lo que anotó siguen ahí', data->'wr:sessions' = st->'wr:sessions' and data->'wr:wellness' = st->'wr:wellness', null from user_app_state where user_id = directo;
  set local role authenticated; perform pg_temp.soy(directo);
  insert into resultados (prueba, paso, detalle) select 'plan · la app del atleta (también la instalada) ya no recibe ese plan', count(*) = 0, count(*)::text from plans where user_id = directo and status in ('active', 'draft');
  perform pg_temp.soy(ca); insert into resultados (prueba, paso, detalle) select 'plan · el coach tampoco ve ya al atleta ni su plan', count(*) = 0, count(*)::text from plans where user_id = directo;
  reset role;
  update atletas_quitados set quitado_en = now() - interval '21 days' where coach_id = ca; -- como si hubieran pasado 3 semanas

  ---------------------------------------------------------------- 1. NO VUELVE SOLO
  set local role authenticated;
  foreach i in array array[3, 4, 5] loop
    perform pg_temp.soy(u[i]);
    e := pg_temp.falla($q$select public.agregar_a_mi_equipo('trcodigoca')$q$); insert into resultados (prueba, paso, detalle) values ('1 · ' || nom[i] || ' eliminado: con el código no', e = no_codigo, e);
    e := pg_temp.falla($q$select public.agregar_a_mi_equipo('TR_CA')$q$); insert into resultados (prueba, paso, detalle) values ('1 · ' || nom[i] || ' eliminado: con el usuario del coach no', e = no_codigo, e);
    e := pg_temp.falla($q$select public.empezar_gratis('tr_ca', 'fuerza')$q$); insert into resultados (prueba, paso, detalle) values ('1 · ' || nom[i] || ' eliminado: «Empezar gratis» no', e = 'Este plan no está disponible para tu cuenta.', e);
  end loop;

  reset role; insert into atletas_quitados (coach_id, atleta_id) values (ca, u[10]); set local role authenticated; perform pg_temp.soy(u[10]);
  e := pg_temp.falla($q$select public.completar_mi_perfil('tr_amedias', 'athlete', 'X', null, 'trcodigoca')$q$); insert into resultados (prueba, paso, detalle) values ('1 · eliminado con la cuenta a medias: con el código no', e = no_codigo, e);
  reset role; delete from atletas_quitados where atleta_id = u[10]; set local role authenticated;

  ---------------------------------------------------------------- 3. CADA COACH, LOS SUYOS
  perform pg_temp.soy(ca); j := mis_eliminados();
  insert into resultados (prueba, paso, detalle) values ('3 · el coach ve a los suyos', jsonb_array_length(j) = 4, (select string_agg(x->>'nombre', ',') from jsonb_array_elements(j) x));
  insert into resultados (prueba, paso, detalle) values ('3 · la lista no trae correos', j::text not like '%@%', (select string_agg(k, ',') from jsonb_object_keys(j->0) k));
  perform pg_temp.soy(cb);
  insert into resultados (prueba, paso, detalle) values ('3 · otro coach no los ve', mis_eliminados() = '[]'::jsonb, mis_eliminados()::text);
  e := pg_temp.falla(format('select public.mis_eliminados(%L)', ca)); insert into resultados (prueba, paso, detalle) values ('3 · ni pidiendo la lista del otro', e = 'Solo puedes ver tus propios eliminados', e);
  e := pg_temp.falla(format('select public.recuperar_atleta(%L)', directo)); insert into resultados (prueba, paso, detalle) values ('3 · otro coach no lo recupera', e = 'Esta persona no está en tus eliminados', e);
  e := pg_temp.falla(format('select public.recuperar_atleta(%L, %L)', directo, ca)); insert into resultados (prueba, paso, detalle) values ('3 · ni a nombre del otro coach', e = 'Esta persona no está en tus eliminados', e);
  perform pg_temp.soy(directo);
  e := pg_temp.falla(format('select public.recuperar_atleta(%L, %L)', directo, ca)); insert into resultados (prueba, paso, detalle) values ('3 · el atleta no se recupera solo', e = 'Esta persona no está en tus eliminados', e);
  e := pg_temp.falla('select * from public.atletas_quitados'); insert into resultados (prueba, paso, detalle) values ('3 · la tabla no se lee desde la app', e like 'permission denied%', e);
  reset role;

  ---------------------------------------------------------------- 2. RECUPERAR
  -- «cambio» encontró otro coach mientras estaba eliminado.
  perform set_config('app.completando_perfil', 'on', true); update profiles set coach_id = cb where id = cambio; perform set_config('app.completando_perfil', 'off', true);
  -- Su coach nuevo (CB) le arma otro plan, y el atleta avanza en él.
  set local role authenticated; perform pg_temp.soy(cb);
  insert into resultados (prueba, paso, detalle) select '2 · el coach nuevo no recibe el plan del anterior', count(*) = 0, count(*)::text from plans where user_id = cambio and status = 'active';
  insert into resultados (prueba, paso, detalle) select '2 · ni lo puede cambiar', pg_temp.falla(format('update public.plans set title = %L where id = %L', 'X', pc)) = 'ENTRÓ' and (select count(*) from plan_versiones where plan_id = pc) = 0, null;
  insert into plans (user_id, title, status, data, created_by) values (cambio, 'De CB', 'active', '{"kind":"periodized","phases":[{"id":"p-bbbb","weekData":[{"num":1,"days":[{"day":"Lun"}]}]}]}', cb) returning id into pb;
  reset role;
  update user_app_state set data = data || jsonb_build_object('wr:sessions', data->'wr:sessions' || '{"p-bbbb-w1-d0":{"completed":true}}'::jsonb, 'wr:cursor', jsonb_build_object('phaseId', 'p-bbbb', 'weekNum', 1, 'fijadoEn', hoy_, 'motivo', 'plan-nuevo')) where user_id = cambio;
  n0 := atletas_a_mano(ca); select count(*) into av0 from avisos_push where user_id = any(u);
  set local role authenticated; perform pg_temp.soy(ca);
  j := recuperar_atleta(directo);
  reset role;
  insert into resultados (prueba, paso, detalle) select '2 · el plan que le armé vuelve a su lugar, completo', p.status = 'active' and p.profesional_id is null and p.title = 'De CA' and p.data->'phases'->0->>'id' = 'p-aaaa', p.status from plans p where p.id = pd;
  insert into resultados (prueba, paso, detalle) select '2 · con su avance: lo anotado y la semana donde iba (sin saltarse las 3 que estuvo fuera)', data->'wr:sessions' = st->'wr:sessions' and data->'wr:cursor'->>'weekNum' = '2' and data->'wr:cursor'->>'fijadoEn' = hoy_, data->'wr:cursor'->>'fijadoEn' from user_app_state where user_id = directo;
  insert into resultados (prueba, paso, detalle) select '2 · y la semana de su plan gratis', data->('wr:cursor@compra:' || c1)->>'fijadoEn' = hoy_, null from user_app_state where user_id = directo;
  insert into resultados (prueba, paso, detalle) select '2 · el directo vuelve como atleta de este coach', p.coach_id = ca and j->>'tipo' = 'principal', j->>'tipo' from profiles p where p.id = directo;
  insert into resultados (prueba, paso, detalle) select '2 · con su plan gratis y su avance (misma compra, fecha y fase)', c.estado = 'activa' and c.inicio = current_date - 20 and c.fase_de_entrada = 'p1' and c.entrada_elegida_en is not null and c.cancelada_en is null, c.estado || ' ' || c.inicio from compras c where c.id = c1;
  insert into resultados (prueba, paso, detalle) select '2 · conserva su chat y su técnica', chat and not tecnica and origen = 'invitacion', chat || '/' || tecnica from vinculo_incluye where atleta_id = directo and profesional_id = ca;
  set local role authenticated; perform pg_temp.soy(ca);
  j := recuperar_atleta(gratis);
  reset role;
  insert into resultados (prueba, paso, detalle) select '2 · el de plan gratis vuelve igual: sin coach principal y sin ocupar lugar', p.coach_id is null and q.estado = 'activo' and q.origen = 'compra' and c.estado = 'activa' and c.inicio = current_date - 20 and atletas_a_mano(ca) = n0 + 1, (j->>'tipo') || ' · ocupa ' || atletas_a_mano(ca) || ' (antes de recuperar a los dos: ' || n0 || ')'
    from profiles p join equipo q on q.atleta_id = p.id and q.profesional_id = ca join compras c on c.id = c2 where p.id = gratis;
  set local role authenticated; perform pg_temp.soy(ca);
  perform recuperar_atleta(delequipo); j := recuperar_atleta(cambio);
  reset role;
  insert into resultados (prueba, paso, detalle) select '2 · quien ya tiene otro coach entra al equipo', bool_and(p.coach_id = cb and q.estado = 'activo' and q.origen = 'equipo'), string_agg(p.username, ',') from profiles p join equipo q on q.atleta_id = p.id and q.profesional_id = ca where p.id in (delequipo, cambio);
  insert into resultados (prueba, paso, detalle) select '2 · con otro coach: el plan del otro no se tocó', p.status = 'active' and p.profesional_id is null and p.title = 'De CB' and s.data->'wr:cursor'->>'phaseId' = 'p-bbbb' and s.data->'wr:sessions' ? 'p-bbbb-w1-d0', p.title from plans p join user_app_state s on s.user_id = p.user_id where p.id = pb;
  insert into resultados (prueba, paso, detalle) select '2 · con otro coach: el mío vuelve completo, como programa mío', p.status = 'active' and p.profesional_id = ca and s.data->('wr:sessions@' || ca) = '{"p-aaaa-w1-d0":{"completed":true,"kg":80}}'::jsonb and not (s.data->'wr:sessions' ? 'p-aaaa-w1-d0') and s.data->'wr:sessions' ? 'p-vieja-w1-d0'
    and s.data->('wr:cursor@' || ca)->>'weekNum' = '2' and s.data->('wr:cursor@' || ca)->>'fijadoEn' = hoy_, (s.data->('wr:cursor@' || ca))::text from plans p join user_app_state s on s.user_id = p.user_id where p.id = pc;
  insert into resultados (prueba, paso, detalle) select '2 · el del equipo: su plan y su avance como estaban', p.status = 'active' and p.profesional_id = ca and s.data->('wr:sessions@' || ca) = st->'wr:sessions' and s.data->('wr:cursor@' || ca)->>'fijadoEn' = hoy_, p.status from plans p join user_app_state s on s.user_id = p.user_id where p.id = pe;
  insert into resultados (prueba, paso, detalle) select '2 · recuperar no manda «Plan asignado» al teléfono', count(*) = av0, (count(*) - av0)::text from avisos_push where user_id = any(u) and tipo <> 'recuperado';
  set local role authenticated; perform pg_temp.soy(cambio);
  insert into resultados (prueba, paso, detalle) select '2 · el atleta con dos coaches recibe los dos planes', count(*) = 2, string_agg(title, ',' order by title) from plans where user_id = cambio and status = 'active';
  reset role;
  insert into resultados (prueba, paso, detalle) select '2 · ya no están en «Eliminados»', count(*) = 0, count(*)::text from atletas_quitados where coach_id = ca;
  set local role authenticated;
  perform pg_temp.soy(directo); insert into resultados (prueba, paso, detalle) values ('2 · recuperado: su plan gratis abre otra vez (la misma compra)', empezar_gratis('tr_ca', 'fuerza') = c1, null);
  -- Eliminar, deshacer y eliminar otra vez: no se pierde nada.
  perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(directo); perform recuperar_atleta(directo); perform quitar_atleta_de_mi_lista(directo); perform recuperar_atleta(directo);
  reset role;
  insert into resultados (prueba, paso, detalle) select '2 · dos vueltas seguidas dejan todo igual', p.coach_id = ca and c.estado = 'activa' and pl.status = 'active' and pl.profesional_id is null and s.data->'wr:sessions' = st->'wr:sessions', c.estado from profiles p join compras c on c.id = c1 join plans pl on pl.id = pd join user_app_state s on s.user_id = p.id where p.id = directo;

  ---------------------------------------------------------------- 4 y 5. QUIENES SÍ PUEDEN CON EL CÓDIGO
  set local role authenticated;
  perform pg_temp.soy(nuevo); j := agregar_a_mi_equipo('trcodigoca');
  insert into resultados (prueba, paso, detalle) values ('4 · quien nunca fue eliminado se une con el código', j->>'tipo' = 'principal' and (select count(*) from jsonb_object_keys(j)) = 2, j->>'tipo');
  perform pg_temp.soy(seva); perform quitar_de_mi_equipo(ca);
  reset role; insert into resultados (prueba, paso, detalle) select '5 · quien se sale por su cuenta no se anota', count(*) = 0, count(*)::text from atletas_quitados where atleta_id = seva;
  set local role authenticated; perform pg_temp.soy(seva); j := agregar_a_mi_equipo('trcodigoca');
  insert into resultados (prueba, paso, detalle) values ('5 · y vuelve con el código', j->>'tipo' = 'equipo', j->>'tipo');
  reset role;

  ---------------------------------------------------------------- EL DUEÑO
  if dueno is not null then
    set local role authenticated; perform pg_temp.soy(dueno);
    perform quitar_atleta_de_mi_lista(directo);
    insert into resultados (prueba, paso, detalle) values ('el dueño lo elimina: sale en la lista de ESE coach', mis_eliminados(ca)::text like '%' || directo || '%' and mis_eliminados()::text not like '%' || directo || '%', null);
    perform recuperar_atleta(directo, ca);
    reset role; insert into resultados (prueba, paso, detalle) select 'el dueño lo recupera para ese coach', coach_id = ca, null from profiles where id = directo;
    set local role authenticated; perform pg_temp.soy(dueno); perform quitar_atleta_de_mi_lista(directo); update profiles set coach_id = ca where id = directo; reset role;
    insert into resultados (prueba, paso, detalle) select 'si el dueño se lo vuelve a asignar, su plan también se reabre', p.status = 'active' and p.profesional_id is null and not exists (select 1 from atletas_quitados where atleta_id = directo), p.status from plans p where p.id = pd;
  end if;

  ---------------------------------------------------------------- SIN LUGARES (solo con cobros abiertos)
  set local role authenticated; perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(directo); perform quitar_atleta_de_mi_lista(gratis); reset role;
  update ajustes_publicos set valor = '"abierto"' where clave = 'etapa';
  perform set_config('request.jwt.claims', '', true);
  update profiles set limite_atletas = 0 where id = ca;
  set local role authenticated; perform pg_temp.soy(ca);
  e := pg_temp.falla(format('select public.recuperar_atleta(%L)', directo)); insert into resultados (prueba, paso, detalle) values ('sin lugares: contesta el aviso de siempre', e like 'LIMITE_DE_ATLETAS|%', e);
  insert into resultados (prueba, paso, detalle) values ('sin lugares: sigue en «Eliminados»', mis_eliminados()::text like '%' || directo || '%', null);
  j := recuperar_atleta(gratis); insert into resultados (prueba, paso, detalle) values ('sin lugares: el del plan gratis sí vuelve', j->>'tipo' = 'vitrina', j->>'tipo');
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  e := pg_temp.falla('select public.mis_eliminados()'); insert into resultados (prueba, paso, detalle) values ('sin cuenta no se puede nada', e like 'permission denied%', e);
  reset role;
end $t$;

---------------------------------------------------------------- LOS AJUSTES (segundo bloque, con sus propias cuentas)
do $t$
declare
  nom text[] := array['ts_ca','ts_cb','ts_equipo','ts_viejovit','ts_viejodir','ts_apagado','ts_doble','ts_medida','ts_dueno','ts_relleno'];
  u uuid[] := array(select gen_random_uuid() from generate_series(1, 10));
  ca uuid; cb uuid; eq uuid; vv uuid; vd uuid; ap uuid; dob uuid; med uuid; dd uuid; rel uuid; dueno uuid := public.master_id();
  g uuid; v uuid; c1 uuid; c2 uuid; pe uuid; pd uuid; p2 uuid; pm uuid; pr uuid; i int; n0 int; j jsonb; e text; st jsonb; vieja uuid; hace timestamptz := now() - interval '10 days';
  datos jsonb := '{"kind":"periodized","phases":[{"id":"p-aaaa","weekData":[{"num":1,"days":[{"day":"Lun"}]},{"num":2,"days":[{"day":"Lun"}]}]}]}';
begin
  perform set_config('request.jwt.claims', '', true); update ajustes_publicos set valor = '"gratis"' where clave = 'etapa';
  for i in 1..10 loop
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
    values (u[i], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', nom[i] || '@prueba.invalid', jsonb_build_object('username', nom[i], 'full_name', nom[i]));
  end loop;
  ca := u[1]; cb := u[2]; eq := u[3]; vv := u[4]; vd := u[5]; ap := u[6]; dob := u[7]; med := u[8]; dd := u[9]; rel := u[10];
  perform set_config('app.completando_perfil', 'on', true);
  update profiles set role = 'admin' where id in (ca, cb); update profiles set perfil_completo = true where id = any(u);
  update profiles set coach_id = cb where id = eq; update profiles set coach_id = ca where id in (vd, ap, dob, dd, rel);
  insert into equipo (atleta_id, profesional_id, estado, aceptado_en) values (eq, ca, 'activo', now()), (med, ca, 'activo', now());
  update profiles set coach_id = null where id = eq; -- se queda sin coach principal
  insert into programas_guardados (name, created_by, data) values ('Fuerza', ca, '{"kind":"periodized","phases":[{"id":"p1","name":"A","weekData":[{"num":1,"days":[{"day":"Lun","cat":"gym","exercises":[]},{"day":"Mié","cat":"gym","exercises":[]}]}]}]}') returning id into g;
  perform pg_temp.soy(ca); set local role authenticated;
  insert into vitrina_planes (coach_id, programa_guardado_id, contenido, slug, titulo, tipo, precio_mxn, gratis, ventana_semanas) values (ca, g, 'programa', 'fuerza', 'Fuerza', 'pago_unico', 0, true, 4) returning id into v;
  perform publicar_plan(v);
  perform pg_temp.soy(vv); c1 := empezar_gratis('ts_ca', 'fuerza'); perform pg_temp.soy(vd); c2 := empezar_gratis('ts_ca', 'fuerza');
  reset role;
  insert into plans (user_id, title, status, data, created_by, profesional_id) values (eq, 'De C', 'active', datos, ca, ca) returning id into pe;
  insert into plans (user_id, title, status, data, created_by) values (vd, 'De C', 'active', datos, ca) returning id into pd;
  insert into plans (user_id, title, status, data, created_by, profesional_id) values (med, 'A la medida', 'active', datos, ca, ca) returning id into pm;
  st := jsonb_build_object('wr:sessions@' || ca, '{"p-aaaa-w1-d0":{"completed":true}}'::jsonb, 'wr:cursor@' || ca, jsonb_build_object('phaseId', 'p-aaaa', 'weekNum', 2, 'fijadoEn', to_char(current_date - 21, 'IYYY-"W"IW'), 'motivo', 'calendario'));
  insert into user_app_state (user_id, data, updated_at) values (eq, st, hace);
  insert into plan_versiones (plan_id, user_id, title, status, data, motivo, profesional_id, creada_en) select pe, eq, 'v' || n, 'active', '{}', 'edicion', ca, now() - (n || ' days')::interval from generate_series(1, 30) n;
  select id into vieja from plan_versiones where plan_id = pe order by creada_en limit 1;

  -- 1. EL MISMO PUESTO. C lo atiende desde el equipo y el atleta no tiene coach principal.
  set local role authenticated; perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(eq);
  perform pg_temp.soy(eq); -- 6. ¿El atleta puede leer o reactivar su plan cerrado por fuera de la app?
  insert into resultados (prueba, paso, detalle) select '6 · el atleta SÍ puede leer su plan cerrado desde la API (la app no se lo enseña)', count(*) = 1, count(*)::text from plans where id = pe and status = 'archived';
  update plans set status = 'active' where id = pe; get diagnostics i = row_count;
  insert into resultados (prueba, paso, detalle) values ('6 · pero no lo puede reactivar ni cambiar', i = 0, i || ' filas');
  delete from plans where id = pe; get diagnostics i = row_count; insert into resultados (prueba, paso, detalle) values ('6 · ni borrar', i = 0, i || ' filas');
  e := pg_temp.falla(format('insert into public.plans (user_id, title, status, data) values (%L, %L, %L, %L)', eq, 'x', 'active', '{}')); insert into resultados (prueba, paso, detalle) values ('6 · ni ponerse uno', e like '%row-level security%', e);
  reset role; update atletas_quitados set quitado_en = hace where atleta_id = eq; update equipo set quitado_en = hace where atleta_id = eq;
  set local role authenticated; perform pg_temp.soy(ca); j := recuperar_atleta(eq); reset role;
  insert into resultados (prueba, paso, detalle) select '1 · del equipo y sin coach principal: vuelve al equipo, no como principal', p.coach_id is null and j->>'tipo' = 'equipo' and q.estado = 'activo' and q.origen = 'equipo', j->>'tipo' from profiles p join equipo q on q.atleta_id = p.id and q.profesional_id = ca where p.id = eq;
  insert into resultados (prueba, paso, detalle) select '1 · su plan y su avance, donde estaban', p.status = 'active' and p.profesional_id = ca and s.data->('wr:sessions@' || ca) = st->('wr:sessions@' || ca) and s.data->('wr:cursor@' || ca)->>'weekNum' = '2' and not s.data ? 'wr:cursor' and not s.data ? 'wr:sessions', p.status from plans p join user_app_state s on s.user_id = p.user_id where p.id = pe;
  insert into resultados (prueba, paso, detalle) select '5c · con 30 versiones guardadas no se pierde la más vieja', count(*) = 30 and bool_or(id = vieja), count(*)::text from plan_versiones where plan_id = pe;
  insert into resultados (prueba, paso, detalle) select '5d · su «Última actividad» no cambia, aunque se le corrió la semana', updated_at = hace and data->('wr:cursor@' || ca)->>'fijadoEn' > st->('wr:cursor@' || ca)->>'fijadoEn', updated_at::date::text from user_app_state where user_id = eq;
  update user_app_state set data = data || '{"x":1}' where user_id = eq; insert into resultados (prueba, paso, detalle) select '5d · y lo que hace el atleta sí la cambia', updated_at = now(), null from user_app_state where user_id = eq;
  update plans set title = 'Otro' where id = pe; insert into resultados (prueba, paso, detalle) select '5c · un cambio de verdad sí guarda versión', count(*) = 30 and bool_or(title = 'De C'), count(*)::text from plan_versiones where plan_id = pe;

  -- 4. EL AVISO.
  insert into resultados (prueba, paso, detalle) select '4 · el atleta recuperado recibe el aviso', count(*) = 1 and min(cuerpo) = 'ts_ca te agregó de nuevo a sus atletas.', min(cuerpo) from avisos_push where user_id = eq and tipo = 'recuperado';
  set local role authenticated; perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(eq); perform recuperar_atleta(eq); reset role;
  insert into resultados (prueba, paso, detalle) select '4 · con «Deshacer» inmediato, no', count(*) = 1, count(*)::text from avisos_push where user_id = eq and tipo = 'recuperado';

  -- 2. LAS FILAS DEL 22 AL 24 DE DICIEMBRE, tal como se escribían: sin puesto, sin `a_mano` y sin compras.
  update compras set estado = 'cancelada', cancelada_en = now() where id in (c1, c2);
  update profiles set coach_id = null where id = vd;
  insert into atletas_quitados (coach_id, atleta_id) values (ca, vv), (ca, vd);
  update atletas_quitados set quitado_en = hace where coach_id = ca; update compras set cancelada_en = hace where id in (c1, c2); update equipo set quitado_en = hace where atleta_id = vv;
  n0 := atletas_a_mano(ca);
  set local role authenticated; perform pg_temp.soy(ca); j := recuperar_atleta(vv); reset role;
  insert into resultados (prueba, paso, detalle) select '2 · fila vieja, solo tenía un plan gratis: vuelve con él y sin ocupar lugar', j->>'tipo' = 'vitrina' and p.coach_id is null and c.estado = 'activa' and atletas_a_mano(ca) = n0, j->>'tipo' from profiles p join compras c on c.id = c1 where p.id = vv;
  set local role authenticated; perform pg_temp.soy(ca); j := recuperar_atleta(vd); reset role;
  insert into resultados (prueba, paso, detalle) select '2 · fila vieja, su atleta: vuelve como principal, con su plan y su plan gratis', j->>'tipo' = 'principal' and p.coach_id = ca and c.estado = 'activa' and pl.status = 'active' and pl.profesional_id is null, j->>'tipo' from profiles p join compras c on c.id = c2 join plans pl on pl.id = pd where p.id = vd;

  -- 5b. CUENTA DESACTIVADA.
  set local role authenticated; perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(ap); reset role;
  perform set_config('request.jwt.claims', '', true); perform set_config('app.completando_perfil', 'on', true); update profiles set is_active = false where id = ap;
  set local role authenticated; perform pg_temp.soy(ca); e := pg_temp.falla(format('select public.recuperar_atleta(%L)', ap)); reset role;
  insert into resultados (prueba, paso, detalle) select '5b · una cuenta desactivada no se recupera', e like '%desactivada%' and coach_id is null, e from profiles where id = ap;

  -- 5e. ELIMINADO DOS VECES SIN RECUPERARSE, con un plan distinto cada vez.
  insert into plans (user_id, title, status, data, created_by) values (dob, 'Primero', 'active', datos, ca) returning id into pd;
  set local role authenticated; perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(dob); reset role;
  perform set_config('app.recuperando', 'on', true); update profiles set coach_id = ca where id = dob; perform set_config('app.recuperando', '', true);
  insert into plans (user_id, title, status, data, created_by) values (dob, 'Segundo', 'active', datos, ca) returning id into p2;
  set local role authenticated; perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(dob); perform recuperar_atleta(dob);
  insert into resultados (prueba, paso, detalle) select '5e · eliminado dos veces: vuelve el plan más reciente', count(*) = 1 and min(title) = 'Segundo', string_agg(title, ',') from plans where user_id = dob and status = 'active' and profesional_id is null;
  -- El coach es su principal y su lugar ya está ocupado: el otro queda a nombre del coach.
  insert into resultados (prueba, paso, detalle) select '5e · y el primero no se pierde', count(*) = 1, string_agg(title || ' ' || status || ' ' || coalesce(profesional_id::text = ca::text, false), ',') from plans where id = pd and status = 'active' and profesional_id = ca;
  perform quitar_atleta_de_mi_lista(dob); reset role;
  update atletas_quitados set puesto = 'equipo' where atleta_id = dob;
  set local role authenticated; perform pg_temp.soy(ca); perform recuperar_atleta(dob);
  insert into resultados (prueba, paso, detalle) select '5e · si solo cabe uno, el otro queda en «Cambios del plan» del coach', count(*) = 1, string_agg(title, ',') from plan_versiones where user_id = dob and profesional_id = ca;
  reset role;

  -- 6. UN PLAN PAGADO A LA MEDIDA (hoy no se venden): eliminar a alguien del equipo no lo archiva.
  insert into compras (vitrina_plan_id, atleta_id, coach_id, tipo, estado, precio_mxn, version_n, canal, inicio) values (v, med, ca, 'personalizado', 'activa', 900, 1, 'web', current_date);
  set local role authenticated; perform pg_temp.soy(ca); perform quitar_atleta_de_mi_lista(med); reset role;
  insert into resultados (prueba, paso, detalle) select '6 · eliminar a alguien del equipo no archiva un plan pagado a la medida', p.status = 'active' and c.estado = 'activa', p.status || '/' || c.estado from plans p join compras c on c.atleta_id = p.user_id where p.id = pm;

  -- 5a. LA INVITACIÓN TRAE UN PLAN Y YA HABÍA UNO ACTIVO: la base no deja pasar el nuevo si no se archiva antes el otro.
  insert into plans (user_id, title, status, data, created_by) values (rel, 'De la invitación', 'active', datos, ca) returning id into pr;
  e := pg_temp.falla(format('update public.plans set user_id = %L where id = %L', vd, pr));
  update plans set status = 'archived' where user_id = vd and status = 'active' and profesional_id is null; update plans set user_id = vd where id = pr;
  insert into resultados (prueba, paso, detalle) select '5a · sin archivar antes, la invitación fallaba; archivando, queda un solo plan activo', e like '%plans_un_activo_principal%' and count(*) = 1 and min(title) = 'De la invitación', e from plans where user_id = vd and status = 'active' and profesional_id is null;

  -- 3. EL DUEÑO. La base dice de qué lista salió: con eso «Deshacer» va a la correcta.
  if dueno is not null then
    insert into equipo (atleta_id, profesional_id, estado, aceptado_en) values (dd, dueno, 'activo', now());
    set local role authenticated; perform pg_temp.soy(dueno);
    j := quitar_atleta_de_mi_lista(dd); perform recuperar_atleta(dd, (j->>'quitado_de')::uuid);
    insert into resultados (prueba, paso, detalle) select '3 · el dueño elimina a uno SUYO viendo a un coach: «Deshacer» funciona', j->>'quitado_de' = dueno::text and p.coach_id = ca and q.estado = 'activo', null from profiles p join equipo q on q.atleta_id = p.id and q.profesional_id = dueno where p.id = dd;
    j := quitar_atleta_de_mi_lista(vd); insert into resultados (prueba, paso, detalle) values ('3 · y a uno del coach: sale de la lista del coach', j->>'quitado_de' = ca::text and mis_eliminados(ca)::text like '%' || vd || '%' and mis_eliminados(dueno)::text not like '%' || vd || '%', null);
    perform recuperar_atleta(vd, (j->>'quitado_de')::uuid); reset role;
    insert into resultados (prueba, paso, detalle) select '3 · y «Deshacer» lo regresa con su coach', coach_id = ca, null from profiles where id = vd;
  end if;
end $t$;
