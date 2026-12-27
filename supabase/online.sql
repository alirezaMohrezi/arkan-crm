-- Run after crm-schema.sql. Website contacts also appear before their first purchase.
begin;
create table if not exists arkan.online_origins (
  contact_id uuid primary key references arkan.contacts(id) on delete cascade,
  source text not null,
  medium text not null default '',
  campaign text not null default '',
  recorded_by text not null,
  recorded_at timestamptz not null default now()
);
alter table arkan.online_origins enable row level security;
revoke all on arkan.online_origins from public, anon, authenticated;
grant select, insert on arkan.online_origins to service_role;
create table if not exists arkan.online_orders (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references arkan.contacts(id) on delete restrict,
  source text not null default '',
  medium text not null default '',
  campaign text not null default '',
  channel text not null check (channel in ('website','social','marketplace')),
  reference text not null check (length(reference) between 1 and 100),
  ordered_on date not null,
  amount_toman bigint not null check (amount_toman between 0 and 999999999999),
  status text not null check (status in ('pending','paid','completed','cancelled','refunded')),
  products text not null,
  updated_by text not null,
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  unique(channel,reference)
);
create index if not exists online_orders_customer on arkan.online_orders(contact_id,ordered_on desc);
alter table arkan.online_orders enable row level security;
revoke all on arkan.online_orders from public, anon, authenticated;
grant select,insert,update on arkan.online_orders to service_role;
commit;

-- Preserve the attribution of the website lead when it becomes a contact.
begin;
alter table arkan.leads add column if not exists online_origin jsonb;
create or replace function arkan.copy_lead_origin() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into arkan.online_origins(contact_id,source,medium,campaign,recorded_by)
  select new.id, l.online_origin->>'source', coalesce(l.online_origin->>'medium',''),
    coalesce(l.online_origin->>'campaign',''), 'website'
  from arkan.leads l where l.id=new.lead_id and length(l.online_origin->>'source')>0
  on conflict (contact_id) do nothing;
  return new;
end;
$$;
drop trigger if exists online_contact_origin on arkan.contacts;
create trigger online_contact_origin after insert or update of lead_id on arkan.contacts
for each row when (new.lead_id is not null) execute function arkan.copy_lead_origin();
commit;
