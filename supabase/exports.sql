-- Apply after crm-schema.sql
begin;
create table if not exists arkan.export_cases (
  deal_id uuid primary key references arkan.deals(id) on delete restrict,
  destination text not null,
  product text not null,
  stage text not null check (stage in ('inquiry','quote','sample','negotiation','proforma','confirmed','shipped','delivered','lost')),
  kg numeric(12,3) not null check (kg > 0),
  currency text not null check (currency in ('USD','EUR','AED','INR','CNY','TRY','GBP')),
  total numeric(14,2) not null check (total >= 0),
  paid numeric(14,2) not null check (paid between 0 and total),
  terms text, tracking text, follow_up date, notes text,
  updated_by text not null,
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now()
);
alter table arkan.export_cases enable row level security;
revoke all on arkan.export_cases from public, anon, authenticated;
grant select,insert,update on arkan.export_cases to service_role;
commit;
