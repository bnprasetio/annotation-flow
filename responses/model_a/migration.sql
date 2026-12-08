-- Extracted verbatim from responses/model_a/RESPONSE.md by scripts/extract.mjs. Do not edit.
-- migration: add server-side invoice search
create extension if not exists pg_trgm;

create index if not exists invoices_number_trgm
  on public.invoices using gin (number gin_trgm_ops);

create index if not exists invoices_customer_trgm
  on public.invoices using gin (customer_name gin_trgm_ops);

create or replace function public.search_invoices(
  p_query  text,
  p_org_id uuid,
  p_limit  int default 20
)
returns setof public.invoices
language sql
stable
security definer
set search_path = public
as $$
  select *
  from invoices
  where org_id = p_org_id
    and (
      number ilike '%' || p_query || '%'
      or customer_name ilike '%' || p_query || '%'
    )
  order by created_at desc
  limit p_limit;
$$;
