-- Rules for prices_new that until now only the app kept (SPEC §10.1).
--
-- 1. A general row (product_id null) needs a size. Without one it matches no
--    product: the lookup compares size_id with the product's size. Such rows
--    are deleted first (staging had one, id 124; production none).
-- 2. One row per product and grade, and one general row per unit, size and
--    grade. Before, the lookup took whichever duplicate loaded first. A
--    second insert (e.g. a double click on the admin page) is now refused
--    with 23505, which the app shows as "already exists".
-- 3. A product's own row has the product's unit. The lookup ignores own rows
--    of another unit, so such a row would silently do nothing. Checked when a
--    row is written; a later unit change of the product leaves its old rows
--    as they are (they stay ignored, as before).
--
-- Undo with supabase/rollbacks/prices_constraints_rollback.sql.

begin;

do $$
declare
  v_rows text;
begin
  select string_agg(format('id %s (unit %s, grade %s, price %s)', id, unit_id, category_id, price), '; ')
  into v_rows
  from public.prices_new
  where product_id is null and size_id is null;

  if v_rows is not null then
    raise notice 'deleting general price rows without a size: %', v_rows;
    delete from public.prices_new where product_id is null and size_id is null;
  end if;
end;
$$;

alter table public.prices_new
  drop constraint if exists prices_new_general_row_has_size;
alter table public.prices_new
  add constraint prices_new_general_row_has_size
  check (product_id is not null or size_id is not null);

create unique index if not exists prices_new_product_grade_key
  on public.prices_new (product_id, category_id)
  where product_id is not null;

create unique index if not exists prices_new_general_grade_key
  on public.prices_new (unit_id, size_id, category_id)
  where product_id is null;

create or replace function private.check_price_row_unit()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_unit integer;
begin
  if new.product_id is null then
    return new;
  end if;

  select unit_id into v_unit from public.products where id = new.product_id;
  if v_unit is distinct from new.unit_id then
    raise exception 'Price row unit % does not match the unit % of product %',
      new.unit_id, v_unit, new.product_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists prices_new_check_unit on public.prices_new;
create trigger prices_new_check_unit
  before insert or update of unit_id, product_id on public.prices_new
  for each row execute function private.check_price_row_unit();

commit;
