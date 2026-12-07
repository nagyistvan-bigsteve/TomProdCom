-- Emergency undo of migrations/20261126090100_fix_swapped_dimensions.sql:
-- swaps width and thickness of the three products back.

begin;

update public.products p
set width = v.thickness, thickness = v.width
from (values
  ('2.5x15x180', 15::numeric, 2.5::double precision),
  ('7.5x15x200', 15::numeric, 7.5::double precision),
  ('15x20x200', 20::numeric, 15::double precision)
) as v(name, width, thickness)
where p.name = v.name
  and p.unit_id = 3
  and p.width = v.width
  and p.thickness = v.thickness;

commit;
