-- LOT Défaut : même structure que LOT, dans une table séparée.
-- A exécuter une fois dans Supabase > SQL Editor. Peut être relancé sans risque.
-- Les tables et données existantes (lot_inspections, etc.) ne sont pas modifiées.
begin;
create extension if not exists pgcrypto;

create table if not exists public.lot_defects (
  id uuid primary key default gen_random_uuid(),
  inspection_date date not null,
  department text not null check (department in ('Injection','Metallisation','Assemblage','Serigraphie','Soudure')),
  work_order text not null check (btrim(work_order) <> ''),
  product_reference text not null check (btrim(product_reference) <> ''),
  client_name text not null check (btrim(client_name) <> ''),
  lot_number text not null check (btrim(lot_number) <> ''),
  lot_qty integer not null check (lot_qty > 0),
  sample_qty integer not null check (sample_qty > 0 and sample_qty <= lot_qty),
  decision text not null check (decision in ('OK','NOK')),
  defect text,
  corrective_action text,
  inspector_name text not null check (btrim(inspector_name) <> ''),
  anomaly_report jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lot_defects_daily_identity_key unique (inspection_date, department, work_order, product_reference, client_name, lot_number),
  constraint lot_defects_decision_details_check
    check ((decision = 'OK' and corrective_action is null)
      or (decision = 'NOK' and btrim(coalesce(defect,'')) <> '' and corrective_action is not null
        and corrective_action in ('Tri','Rebut','Dérogation')))
);
create index if not exists lot_defects_date_department_idx on public.lot_defects(inspection_date, department);

alter table public.lot_defects enable row level security;
grant select, insert, update on public.lot_defects to anon, authenticated;
drop policy if exists "read lot defects" on public.lot_defects;
drop policy if exists "insert lot defects" on public.lot_defects;
drop policy if exists "update lot defects" on public.lot_defects;
create policy "read lot defects" on public.lot_defects for select to anon, authenticated using (true);
create policy "insert lot defects" on public.lot_defects for insert to anon, authenticated with check (true);
create policy "update lot defects" on public.lot_defects for update to anon, authenticated using (true) with check (true);
commit;
