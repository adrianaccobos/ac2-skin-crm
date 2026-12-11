-- AC² Skin | Phase 3 | Supabase PostgreSQL
-- Run the whole file in the SQL Editor. Keep this file at supabase/schema.sql.
-- Tables and catalogue only. No credentials or real customer data belong here.
begin;

-- Keep all original CSV fields as text, including invalid or missing values.
-- raw_id is a stable import key for a row. Duplicate receipts keep distinct raw_ids.
create table if not exists public.source_online (
  raw_id text primary key,
  order_id text not null,
  full_name text, city text, email text, phone text,
  ordered_at text, items text, amount_eur text, email_opt_in text,
  unique (raw_id, order_id)
);

create table if not exists public.source_store (
  raw_id text primary key,
  ticket_id text not null,
  full_name text, city text, phone text,
  sold_at text, items text, amount_eur text,
  unique (raw_id, ticket_id)
);

create table if not exists public.source_events (
  raw_id text primary key,
  registration_id text not null,
  full_name text, city text, email text, phone text,
  event_name text, attended_at text, sample_sku text, skin_quiz text, email_opt_in text,
  unique (raw_id, registration_id)
);

-- A shared address or phone must never force an identity match.
create table if not exists public.contact (
  contact_id bigint generated always as identity primary key,
  full_name text, name_norm text, city text, city_norm text,
  email_norm text, phone_norm text,
  lifecycle_stage text not null default 'prospect'
    check (lifecycle_stage in ('prospect','customer','repeat','lapsed')),
  merged_into bigint references public.contact(contact_id),
  created_at timestamptz not null default now(),
  check (merged_into is null or merged_into <> contact_id)
);
create index if not exists contact_email_idx on public.contact(email_norm) where merged_into is null;
create index if not exists contact_phone_idx on public.contact(phone_norm) where merged_into is null;
create index if not exists contact_name_city_idx on public.contact(name_norm,city_norm) where merged_into is null;

-- source_ref is the order, ticket or registration ID. The generated keys
-- enforce the right source and transaction without editing the raw tables.
create table if not exists public.contact_source_link (
  source text not null check (source in ('online','store','events')),
  raw_id text not null,
  source_ref text not null,
  contact_id bigint not null references public.contact(contact_id),
  match_method text not null check (match_method in
    ('email_exact','phone_exact','phone_name_flagged','manual_review','new_contact')),
  match_score numeric(4,3) not null check (match_score between 0 and 1),
  resolved_at timestamptz not null default now(),
  primary key (source, raw_id),
  unique (source, raw_id, contact_id, source_ref),
  online_row text generated always as (case when source='online' then raw_id end) stored,
  store_row text generated always as (case when source='store' then raw_id end) stored,
  event_row text generated always as (case when source='events' then raw_id end) stored,
  foreign key (online_row,source_ref) references public.source_online(raw_id,order_id),
  foreign key (store_row,source_ref) references public.source_store(raw_id,ticket_id),
  foreign key (event_row,source_ref) references public.source_events(raw_id,registration_id)
);
create index if not exists link_contact_idx on public.contact_source_link(contact_id);

-- Pass 3 links and flags. Pass 4 queues candidates without linking them.
create table if not exists public.identity_review (
  review_id bigint generated always as identity primary key,
  source text not null check (source in ('online','store','events')),
  raw_id text not null,
  candidate_id bigint not null references public.contact(contact_id),
  match_pass smallint not null check (match_pass in (3,4)),
  reason text not null check (btrim(reason) <> ''),
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (source,raw_id,candidate_id),
  online_row text generated always as (case when source='online' then raw_id end) stored references public.source_online(raw_id),
  store_row text generated always as (case when source='store' then raw_id end) stored references public.source_store(raw_id),
  event_row text generated always as (case when source='events' then raw_id end) stored references public.source_events(raw_id)
);
create index if not exists review_pending_idx on public.identity_review(candidate_id) where status='pending';

-- Only explicit decisions enter this log. Missing consent never means yes.
create table if not exists public.consent_event (
  consent_id bigint generated always as identity primary key,
  contact_id bigint not null references public.contact(contact_id),
  source text not null, raw_id text not null, source_ref text not null,
  channel text not null check (channel in ('email','sms')),
  address text not null check (btrim(address) <> ''),
  opted_in boolean not null,
  recorded_at timestamptz not null,
  foreign key (source,raw_id,contact_id,source_ref)
    references public.contact_source_link(source,raw_id,contact_id,source_ref) on update cascade,
  unique (source,source_ref,channel,address,recorded_at)
);
create index if not exists consent_latest_idx on public.consent_event(contact_id,channel,address,recorded_at desc);

create table if not exists public.product (
  sku text primary key,
  name text not null,
  size_ml integer not null check (size_ml > 0),
  category text not null,
  price_eur numeric(10,2) not null check (price_eur > 0)
);

insert into public.product (sku,name,size_ml,category,price_eur) values
  ('AC001','Cloud Cleanser',150,'Cleanser',24),
  ('AC002','Milk Essence',120,'Essence',28),
  ('AC003','Dew Drops',30,'Serum',36),
  ('AC004','Balance Serum',30,'Serum',34),
  ('AC005','Barrier Cream',50,'Moisturiser',38),
  ('AC006','Skin Prep Veil',50,'Skin prep',32),
  ('AC007','Daily Shield SPF50',50,'Sun care',30),
  ('AC008','Lip Cushion',15,'Lip care',18)
on conflict (sku) do nothing;

-- One sale per receipt, one visit per registration. Samples are event line items.
create table if not exists public.interaction (
  interaction_id bigint generated always as identity primary key,
  contact_id bigint not null references public.contact(contact_id),
  source text not null, raw_id text not null, source_ref text not null,
  occurred_at timestamptz not null,
  type text not null,
  channel text not null,
  amount_eur numeric(12,2) not null check (amount_eur >= 0),
  foreign key (source,raw_id,contact_id,source_ref)
    references public.contact_source_link(source,raw_id,contact_id,source_ref) on update cascade,
  unique (source,source_ref),
  unique (interaction_id,type),
  check ((source='events' and type='event' and channel='event' and amount_eur=0)
      or (source='online' and type='purchase' and channel='online' and amount_eur>0)
      or (source='store' and type='purchase' and channel='store' and amount_eur>0))
);
create index if not exists interaction_timeline_idx on public.interaction(contact_id,occurred_at desc);

create table if not exists public.interaction_item (
  item_id bigint generated always as identity primary key,
  interaction_id bigint not null,
  sku text not null references public.product(sku),
  item_type text not null check (item_type in ('sample','sale')),
  quantity integer not null check (quantity > 0),
  unit_price_eur numeric(10,2) not null,
  parent_type text generated always as
    (case when item_type='sample' then 'event' else 'purchase' end) stored,
  foreign key (interaction_id,parent_type) references public.interaction(interaction_id,type),
  unique (interaction_id,sku),
  check ((item_type='sample' and unit_price_eur=0) or (item_type='sale' and unit_price_eur>0))
);
create index if not exists item_sku_idx on public.interaction_item(sku,item_type);

-- Store live rule definitions. Eligibility and consent are enforced separately.
create table if not exists public.segment (
  segment_id bigint generated always as identity primary key,
  name text not null unique check (btrim(name) <> ''),
  channel text not null default 'email' check (channel in ('email','sms')),
  criteria jsonb not null check (jsonb_typeof(criteria)='object' and criteria <> '{}'::jsonb),
  created_at timestamptz not null default now()
);

-- Scope permissions to this project's tables only. No direct browser access.
-- Supabase service_role runs on the server only. Raw sources are append-only for that role.
do $security$
declare
  t text;
begin
  foreach t in array array['source_online','source_store','source_events','contact',
    'contact_source_link','identity_review','consent_event','product','interaction',
    'interaction_item','segment']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role',t);
    execute format('grant select on table public.%I to service_role',t);
    if t <> 'product' then
      execute format('grant insert on table public.%I to service_role',t);
    end if;
  end loop;
end
$security$;
grant update (full_name,name_norm,city,city_norm,email_norm,phone_norm,lifecycle_stage,merged_into)
  on public.contact to service_role;
grant update (contact_id,match_method,match_score,resolved_at) on public.contact_source_link to service_role;
grant update (status,reviewed_at) on public.identity_review to service_role;
grant update (name,channel,criteria) on public.segment to service_role;
commit;

-- Check the installation. Expected on the first run: 11 | 11 | 8 | 0.
select count(*) as crm_tables,
       count(*) filter (where relrowsecurity) as rls_enabled,
       (select count(*) from public.product) as products,
       (select count(*) from public.contact) as contacts
from pg_catalog.pg_class
where relnamespace='public'::regnamespace and relkind='r'
  and relname in ('source_online','source_store','source_events','contact',
      'contact_source_link','identity_review','consent_event','product','interaction',
      'interaction_item','segment');
