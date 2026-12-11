begin;

create or replace view public.crm_data_quality with (security_invoker = true) as
with source_rows as (
  select 'online' as source, raw_id, order_id as source_ref from public.source_online
  union all
  select 'store', raw_id, ticket_id from public.source_store
  union all
  select 'events', raw_id, registration_id from public.source_events
), source_counts as (
  select count(*) as total,
         count(*) - count(distinct (s.source, s.source_ref)) as duplicates_found,
         count(*) filter (where l.raw_id is null) as unresolved,
         count(*) filter (
           where i.raw_id <> s.raw_id and i.contact_id = l.contact_id
         ) as duplicates_merged
  from source_rows s
  left join public.contact_source_link l on l.source = s.source and l.raw_id = s.raw_id
  left join public.interaction i on i.source = s.source and i.source_ref = s.source_ref
), email_usage as (
  select email_norm, count(*) as contacts
  from public.contact
  where merged_into is null and email_norm is not null
  group by email_norm
), contact_counts as (
  select count(*) as total,
         count(*) filter (where c.email_norm is not null) as usable_email,
         count(*) filter (where e.email_status = 'opted_in') as consented,
         count(*) filter (where not exists (
           select 1
           from public.interaction i
           where i.contact_id = c.contact_id
             and i.occurred_at >= timestamptz '2024-12-11 00:00:00+00'
             and i.occurred_at < timestamptz '2026-12-12 00:00:00+00'
         )) as inactive,
         count(*) filter (
           where e.email_status is distinct from 'opted_in' or u.contacts is distinct from 1::bigint
         ) as unreachable
  from public.contact c
  join public.crm_contact_email_status e using (contact_id)
  left join email_usage u on u.email_norm = c.email_norm
  where c.merged_into is null
)
select m.position, m.metric, m.numerator, m.denominator, m.duplicates_found
from source_counts s
cross join contact_counts c
cross join lateral (values
  (1, 'usable_email', c.usable_email, c.total, null::bigint),
  (2, 'consented', c.consented, c.total, null::bigint),
  (3, 'duplicates', s.duplicates_merged, s.total, s.duplicates_found),
  (4, 'unresolved', s.unresolved, s.total, null::bigint),
  (5, 'inactive_24_months', c.inactive, c.total, null::bigint),
  (6, 'unreachable', c.unreachable, c.total, null::bigint)
) as m(position, metric, numerator, denominator, duplicates_found);

revoke all on public.crm_data_quality from public, anon, authenticated, service_role;
grant select on public.crm_data_quality to service_role;
commit;

select metric, numerator, denominator,
       round(100.0 * numerator / nullif(denominator, 0), 1) as percent,
       duplicates_found
from public.crm_data_quality
order by position;
