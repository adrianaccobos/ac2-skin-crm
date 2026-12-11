begin;

create or replace function public.crm_email_segment_members(p_criteria jsonb)
returns table (contact_id bigint, full_name text, email text, latest_activity date, sku text)
language sql
stable
security invoker
set search_path = ''
as $segment$
  with criteria as (
    select p_criteria->>'kind' as kind,
           nullif(p_criteria->>'sku', '') as selected_sku,
           nullif(p_criteria->>'city', '') as selected_city,
           (p_criteria->>'min_days')::integer as min_days,
           (p_criteria->>'max_days')::integer as max_days,
           date '2026-12-11' as as_of
  ), eligible as (
    select c.contact_id, c.full_name, e.email
    from public.contact c
    join public.crm_contact_email_status e using (contact_id)
    cross join criteria r
    where c.merged_into is null
      and e.email_status = 'opted_in'
      and e.email is not null
      and (r.selected_city is null or c.city_norm = r.selected_city)
      and not exists (
        select 1 from public.contact other
        where other.merged_into is null and other.contact_id <> c.contact_id
          and other.email_norm = e.email
      )
  ), sample_or_sale as (
    select distinct on (i.contact_id)
           i.contact_id, (i.occurred_at at time zone 'UTC')::date as activity_day, x.sku
    from public.interaction i
    join public.interaction_item x using (interaction_id)
    join eligible e using (contact_id)
    cross join criteria r
    where (i.occurred_at at time zone 'UTC')::date <= r.as_of
      and (r.selected_sku is null or x.sku = r.selected_sku)
      and (
        (r.kind = 'sample_conversion' and i.type = 'event' and x.item_type = 'sample' and not exists (
          select 1 from public.interaction sale
          where sale.contact_id = i.contact_id and sale.type = 'purchase'
            and (sale.occurred_at at time zone 'UTC')::date <= r.as_of
        ))
        or
        (r.kind = 'replenishment' and r.selected_sku is not null
          and i.type = 'purchase' and x.item_type = 'sale')
      )
    order by i.contact_id, i.occurred_at desc, i.interaction_id desc, x.sku
  )
  select e.contact_id, e.full_name, e.email, s.activity_day, s.sku
  from sample_or_sale s
  join eligible e using (contact_id)
  cross join criteria r
  where r.as_of - s.activity_day between r.min_days and r.max_days
  order by e.contact_id;
$segment$;

create or replace function public.crm_email_segment_snapshot(p_criteria jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $snapshot$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.contact_id), '[]'::jsonb)
  from public.crm_email_segment_members(p_criteria) s;
$snapshot$;

revoke all on function public.crm_email_segment_members(jsonb) from public, anon, authenticated, service_role;
revoke all on function public.crm_email_segment_snapshot(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.crm_email_segment_members(jsonb) to service_role;
grant execute on function public.crm_email_segment_snapshot(jsonb) to service_role;
grant usage on sequence public.segment_segment_id_seq to service_role;

insert into public.segment (name, channel, criteria) values
  ('Sample to first purchase', 'email', '{"kind":"sample_conversion","sku":"","min_days":7,"max_days":30,"city":""}'),
  ('Skin Prep Veil replenishment', 'email', '{"kind":"replenishment","sku":"AC006","min_days":45,"max_days":75,"city":""}')
on conflict (name) do nothing;

commit;

select s.name, jsonb_array_length(public.crm_email_segment_snapshot(s.criteria)) as audience
from public.segment s
where s.name in ('Sample to first purchase','Skin Prep Veil replenishment')
order by s.name;
