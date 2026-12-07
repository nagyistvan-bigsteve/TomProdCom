-- Three production products had width and thickness swapped (name is
-- thickness x width x length). The B board discount looks at the thickness,
-- so "2.5x15x180" in grade B was charged 1250 instead of 1200, unlike its
-- sibling "2.5x15x220". The volume does not change (width x thickness).
--
-- Matched by name and the current swapped values, so it changes nothing when
-- the data is already right or the products do not exist (staging).
-- Undo with supabase/rollbacks/fix_swapped_dimensions_rollback.sql.

begin;

update public.products p
set width = v.width, thickness = v.thickness
from (values
  ('2.5x15x180', 15::numeric, 2.5::double precision),
  ('7.5x15x200', 15::numeric, 7.5::double precision),
  ('15x20x200', 20::numeric, 15::double precision)
) as v(name, width, thickness)
where p.name = v.name
  and p.unit_id = 3
  and p.width = v.thickness
  and p.thickness = v.width;

commit;
