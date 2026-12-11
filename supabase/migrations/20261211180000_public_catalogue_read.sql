-- Allow the website to read the public product catalogue with its publishable key.
begin;

grant select on table public.product to anon, authenticated;

create policy "Read the public product catalogue"
  on public.product
  for select
  to anon, authenticated
  using (true);

commit;

select count(*) as products,
       has_table_privilege('anon', 'public.product', 'SELECT') as catalogue_readable,
       not has_table_privilege('anon', 'public.contact', 'SELECT') as contacts_protected
from public.product;
