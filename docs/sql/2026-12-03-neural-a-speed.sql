-- QUITAR «NEURAL» Y PASAR SUS SESIONES A «speed» (3 dic 2026, aprobado por Andrés: «sí, cambia todo»).
-- Ya aplicado antes (migración neural_a_speed_respaldo_y_etiqueta): la etiqueta «speed» de @andrestovar_coach y el respaldo
-- public.respaldo_neural_2026_12_03 (2 planes · 16 sesiones; 8 de Mis planes · 688 sesiones).
--
-- Este paso va DESPUÉS de publicar el código (rama quitar-neural): así ningún editor abierto ni teléfono viejo vuelve a escribir «speed».
-- Cada sesión con cat 'speed' pasa a la etiqueta propia «speed» de quien la lleva. Nada más cambia (ni nombre, ni Disciplina, ni piezas, ni lo hecho).
-- La vitrina (vitrina_versiones) NO se reescribe: la red de seguridad del código la enseña como «speed».

create or replace function public.tl_speed_a_propia(j jsonb, p_tipo_id text, p_icono text)
returns jsonb language plpgsql immutable as $$
declare r jsonb;
begin
  if jsonb_typeof(j) = 'array' then
    select coalesce(jsonb_agg(public.tl_speed_a_propia(e, p_tipo_id, p_icono) order by o), '[]'::jsonb) into r from jsonb_array_elements(j) with ordinality as x(e, o);
    return r;
  elsif jsonb_typeof(j) <> 'object' then
    return j;
  end if;
  select coalesce(jsonb_object_agg(key, case when jsonb_typeof(value) in ('object', 'array') then public.tl_speed_a_propia(value, p_tipo_id, p_icono) else value end), '{}'::jsonb)
    into r from jsonb_each(j);
  if r->>'cat' = 'speed' then
    r := r || jsonb_build_object('cat', 'otro', 'catNombre', 'speed', 'catColor', '#5DA0FF', 'catIcono', p_icono, 'catTipoId', p_tipo_id);
  end if;
  return r;
end $$;

do $$
declare
  v_admin text := (select id::text from public.session_types where coach_id = '11111111-1111-1111-1111-111111111111' and nombre = 'speed');
  v_coach text := (select id::text from public.session_types where coach_id = '3826769c-3a93-4661-be95-fb446de12b2a' and nombre = 'speed');
begin
  if v_admin is null or v_coach is null then raise exception 'Falta una etiqueta speed'; end if;
  -- Sin el aviso «Plan actualizado» (ver avisa_cambio_de_plan).
  perform set_config('tl.solo_etiqueta', '1', true);
  -- El plan de @andrestovar lo lleva @andrestovar_coach: va a SU etiqueta. Los demás, a la de @andrestovar_admin (las copias QA sin dueño también).
  update public.plans set data = public.tl_speed_a_propia(data, case when user_id = '22222222-2222-2222-2222-222222222222' then v_coach else v_admin end, 'rayo')
    where jsonb_path_exists(data, 'lax $.** ? (@.cat == "speed")');
  update public.programas_guardados set data = public.tl_speed_a_propia(data, v_admin, 'rayo')
    where jsonb_path_exists(data, 'lax $.** ? (@.cat == "speed")');
  update public.routine_templates set data = public.tl_speed_a_propia(data, v_admin, 'rayo')
    where jsonb_path_exists(data, 'lax $.** ? (@.cat == "speed")');
  perform set_config('tl.solo_etiqueta', '0', true);
end $$;

drop function public.tl_speed_a_propia(jsonb, text, text);

-- DESHACER (si hiciera falta): regresa cada fila tal cual estaba.
-- update public.plans p set data = r.data from public.respaldo_neural_2026_12_03 r where r.tabla = 'plans' and r.fila_id = p.id;
-- update public.programas_guardados p set data = r.data from public.respaldo_neural_2026_12_03 r where r.tabla = 'programas_guardados' and r.fila_id = p.id;
-- update public.routine_templates p set data = r.data from public.respaldo_neural_2026_12_03 r where r.tabla = 'routine_templates' and r.fila_id = p.id;
