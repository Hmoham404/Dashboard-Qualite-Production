-- Run once in Supabase SQL Editor for an existing installation. Safe to reapply.
-- Preserves all inspections, quantities and anomaly reports.
begin;
-- A lot number may be reused on another inspection date.
-- Remove only the legacy five-column uniqueness, regardless of its generated name.
do $lot_daily_identity$
declare
  previous_constraint record;
begin
  for previous_constraint in
    select conname from pg_catalog.pg_constraint
    where conrelid = 'public.lot_inspections'::regclass and contype = 'u'
      and array_length(conkey, 1) = 5
      and conkey @> array(
        select attnum from pg_catalog.pg_attribute
        where attrelid = 'public.lot_inspections'::regclass
          and attname in ('department', 'work_order', 'product_reference', 'client_name', 'lot_number')
      )
  loop
    execute format('alter table public.lot_inspections drop constraint %I', previous_constraint.conname);
  end loop;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.lot_inspections'::regclass
      and conname = 'lot_inspections_daily_identity_key'
  ) then
    alter table public.lot_inspections add constraint lot_inspections_daily_identity_key
      unique (inspection_date, department, work_order, product_reference, client_name, lot_number);
  end if;
end $lot_daily_identity$;
commit;
