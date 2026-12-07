-- Emergency undo of migrations/20261126090000_prices_constraints.sql.
-- The general rows without a size it deleted are not restored: no product
-- could match them.

begin;

drop trigger if exists prices_new_check_unit on public.prices_new;
drop function if exists private.check_price_row_unit();
drop index if exists public.prices_new_general_grade_key;
drop index if exists public.prices_new_product_grade_key;
alter table public.prices_new
  drop constraint if exists prices_new_general_row_has_size;

commit;
