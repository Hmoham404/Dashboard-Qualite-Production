-- Espaces IPQC (mode rebut) et QOC (mode FQC). Donnees independantes.
-- Compatible avec les roles existants ; les tables LOT FQC et LOT REBUT sont preservees.
begin;
create extension if not exists pgcrypto;



create table if not exists public.ipqc_inspections (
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
  constraint ipqc_inspections_daily_identity_key unique (inspection_date, department, work_order, product_reference, client_name, lot_number),
  constraint ipqc_inspections_decision_details_check
    check ((decision = 'OK' and corrective_action is null)
      or (decision = 'NOK' and btrim(coalesce(defect,'')) <> '' and corrective_action is not null
        and corrective_action in ('Tri','Rebut','Dérogation')))
);
create index if not exists ipqc_inspections_date_department_idx on public.ipqc_inspections(inspection_date, department);

alter table public.ipqc_inspections enable row level security;
grant select, insert, update on public.ipqc_inspections to anon, authenticated;
drop policy if exists "read ipqc inspections" on public.ipqc_inspections;
drop policy if exists "insert ipqc inspections" on public.ipqc_inspections;
drop policy if exists "update ipqc inspections" on public.ipqc_inspections;
create policy "read ipqc inspections" on public.ipqc_inspections for select to anon, authenticated using (true);
create policy "insert ipqc inspections" on public.ipqc_inspections for insert to anon, authenticated with check (true);
create policy "update ipqc inspections" on public.ipqc_inspections for update to anon, authenticated using (true) with check (true);



create table if not exists public.qoc_inspections (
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
  constraint qoc_inspections_daily_identity_key unique (inspection_date, department, work_order, product_reference, client_name, lot_number),
  constraint qoc_inspections_decision_details_check
    check ((decision = 'OK' and corrective_action is null)
      or (decision = 'NOK' and btrim(coalesce(defect,'')) <> '' and corrective_action is not null
        and corrective_action in ('Tri','Rebut','Dérogation')))
);
create index if not exists qoc_inspections_date_department_idx on public.qoc_inspections(inspection_date, department);

alter table public.qoc_inspections enable row level security;
grant select, insert, update on public.qoc_inspections to anon, authenticated;
drop policy if exists "read qoc inspections" on public.qoc_inspections;
drop policy if exists "insert qoc inspections" on public.qoc_inspections;
drop policy if exists "update qoc inspections" on public.qoc_inspections;
create policy "read qoc inspections" on public.qoc_inspections for select to anon, authenticated using (true);
create policy "insert qoc inspections" on public.qoc_inspections for insert to anon, authenticated with check (true);
create policy "update qoc inspections" on public.qoc_inspections for update to anon, authenticated using (true) with check (true);

-- Apply after supabase-lot-inspections.sql. Existing LOT data is preserved.

alter table public.qoc_inspections add column if not exists anomaly_report jsonb;

create or replace function public.validate_qoc_anomaly_report()
returns trigger language plpgsql set search_path = '' as $$
declare
  field_name text;
  previous_report jsonb;
begin
  if tg_op = 'UPDATE' then previous_report := old.anomaly_report; end if;
  if previous_report is not null and new.anomaly_report is null then
    raise exception 'Un rapport enregistré doit être conservé.';
  end if;
  if new.anomaly_report is null then return new; end if;
  -- Allow import of a local report created during NOK and retained after OK.
  if previous_report is null and new.decision <> 'NOK'
      and (tg_op <> 'INSERT' or new.anomaly_report->'context'->>'decision' is distinct from 'NOK') then
    raise exception 'Un nouveau rapport nécessite un lot NOK enregistré.';
  end if;
  if not coalesce(jsonb_typeof(new.anomaly_report) = 'object'
      and new.anomaly_report->>'version' = '1'
      and new.anomaly_report->>'lot_id' = new.id::text
      and jsonb_typeof(new.anomaly_report->'context') = 'object'
      and btrim(new.anomaly_report->>'id') <> '', false) then
    raise exception 'Rapport d’anomalie invalide.';
  end if;
  foreach field_name in array array['root_cause','immediate_action','immediate_effectiveness','corrective_action','corrective_effectiveness'] loop
    -- Descriptions may be empty; keep the report shape and text types valid.
    if not coalesce(jsonb_typeof(new.anomaly_report->field_name) = 'string', false) then
      raise exception 'Champ du rapport invalide : %', field_name;
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists validate_qoc_anomaly_report on public.qoc_inspections;
create trigger validate_qoc_anomaly_report before insert or update on public.qoc_inspections
  for each row execute function public.validate_qoc_anomaly_report();
notify pgrst, 'reload schema';
commit;
