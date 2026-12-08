-- Borrar a un coach con planes en la vitrina fallaba con
-- «No se puede cambiar de dueño un plan en venta.»: la llave coach_id es
-- ON DELETE SET NULL y el candado tomaba ese NULL como cambio de dueño.
-- Ahora se deja pasar SOLO cuando el dueño ya no existe (su cuenta se borró).
-- El plan se queda para quien lo compró (ver «borrar cuenta con compradores»).
create or replace function public.vitrina_planes_cuida()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if tg_op = 'UPDATE' then
    if new.coach_id is distinct from old.coach_id then
      if not (new.coach_id is null
              and not exists (select 1 from public.profiles where id = old.coach_id)) then
        raise exception 'No se puede cambiar de dueño un plan en venta.';
      end if;
    end if;
    if current_user in ('authenticated', 'anon') then
      if new.version_n is distinct from old.version_n or new.publicada_en is distinct from old.publicada_en
         or new.stripe_product_id is distinct from old.stripe_product_id or new.stripe_price_id is distinct from old.stripe_price_id then
        raise exception 'Eso lo cambia la plataforma.';
      end if;
      if new.estado = 'publicado' and old.estado is distinct from 'publicado' then raise exception 'Para publicar usa «Publicar».'; end if;
    end if;
    new.actualizado_en := now();
  end if;
  return new;
end $function$;
