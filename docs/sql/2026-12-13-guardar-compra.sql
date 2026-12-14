-- «GUARDAR» UN PLAN COMPRADO (13 dic 2026). APLICADA con apply_migration (`guardar_compra` y `guardar_compra_en_mis_planes`).
--
-- Un pago único que ya terminó se quedaba en su última semana para siempre y no había cómo quitarlo de la semana. Guardado = no sale en Home, Entrenar, el reloj ni
-- «Tu programa»; sigue en Mi perfil → Mis planes y lo que el atleta anotó no se toca. Una membresía guardada se sigue cobrando (la app lo dice antes).
--   · compras.guardada_en: null = a la vista.
--   · guarda_compra(compra, guardar): solo el dueño de la compra (atleta_id = auth.uid()). En `compras` nadie escribe desde la app: no hay política de UPDATE.
--   · Al elegir otra vez cuándo empieza («Volver a empezar», función `compra-lista`) o al volver a pagar una que ya no estaba viva, se pone sola a la vista.
-- Pruebas: scripts/prueba-guardar-compra.sql (dentro de una transacción que se deshace).
-- Revertir: drop trigger compras_a_la_vista on public.compras; drop function public.compras_a_la_vista(); drop function public.guarda_compra(uuid, boolean);
--           alter table public.compras drop column guardada_en;

alter table public.compras add column if not exists guardada_en timestamptz;
comment on column public.compras.guardada_en is 'El atleta la guardó: no sale en su semana. null = a la vista. La escribe guarda_compra().';

create or replace function public.guarda_compra(p_compra uuid, p_guardar boolean)
returns timestamptz language plpgsql security definer set search_path to '' as $$
declare
  v_guardada timestamptz;
begin
  update public.compras
     set guardada_en = case when p_guardar then coalesce(guardada_en, now()) end
   where id = p_compra and atleta_id = auth.uid()
  returning guardada_en into v_guardada;
  if not found then
    raise exception 'Ese plan no está en tu cuenta.' using errcode = '42501';
  end if;
  return v_guardada;
end;
$$;
revoke execute on function public.guarda_compra(uuid, boolean) from public, anon;
grant execute on function public.guarda_compra(uuid, boolean) to authenticated;

create or replace function public.compras_a_la_vista()
returns trigger language plpgsql set search_path to '' as $$
begin
  new.guardada_en := null;
  return new;
end;
$$;
revoke execute on function public.compras_a_la_vista() from public, anon, authenticated;
drop trigger if exists compras_a_la_vista on public.compras;
create trigger compras_a_la_vista before update on public.compras for each row
  when (old.guardada_en is not null and (
    new.entrada_elegida_en is distinct from old.entrada_elegida_en
    or (new.estado = 'activa' and old.estado in ('vencida', 'cancelada', 'reembolsada'))
  ))
  execute function public.compras_a_la_vista();

-- «Mis planes» (docs/sql/2026-11-26-mis-planes.sql) dice además cuál está guardada. Se cambia sobre la definición viva, sin volver a escribirla.
do $$
declare
  v text := pg_get_functiondef('public.mis_planes_comprados()'::regprocedure);
  v_nueva text := replace(v, $q$'fecha_meta', c.fecha_meta,$q$, $q$'fecha_meta', c.fecha_meta, 'guardada_en', c.guardada_en,$q$);
begin
  if v like '%guardada_en%' then return; end if;
  if v_nueva = v then raise exception 'mis_planes_comprados cambió: revisar a mano'; end if;
  execute v_nueva;
end $$;
