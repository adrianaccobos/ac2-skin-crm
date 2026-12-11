begin;

-- Refresh planner statistics after the initial bulk imports.
analyze public.contact;
analyze public.interaction;
analyze public.consent_event;
analyze public.identity_review;

create or replace view public.crm_contact_directory with (security_invoker = true) as
with activity as (
  select contact_id, count(*) as interactions,
         count(*) filter (where type = 'purchase') as purchases,
         coalesce(sum(amount_eur) filter (where type = 'purchase'), 0) as total_spend_eur,
         max(occurred_at) as last_activity
  from public.interaction
  group by contact_id
)
select c.contact_id, c.full_name, c.city, c.phone_norm as phone,
       c.lifecycle_stage, e.email, e.email_status,
       coalesce(a.interactions, 0) as interaction_count,
       coalesce(a.purchases, 0) as purchase_count,
       coalesce(a.total_spend_eur, 0) as total_spend_eur,
       a.last_activity,
       lower(concat_ws(' ', c.name_norm, c.city_norm, e.email, c.phone_norm)) as search_text
from public.contact c
join public.crm_contact_email_status e using (contact_id)
left join activity a using (contact_id)
where c.merged_into is null;

revoke all on public.crm_contact_directory from public, anon, authenticated, service_role;
grant select on public.crm_contact_directory to service_role;

commit;

select count(*) as contacts,
       count(*) filter (where email_status = 'opted_in') as email_opt_in,
       count(*) filter (where email_status = 'needs_review') as needs_review
from public.crm_contact_directory;
