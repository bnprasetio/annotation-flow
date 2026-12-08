-- Extracted verbatim from responses/model_b/RESPONSE.md by scripts/extract.mjs. Do not edit.
create or replace function public.search_invoices(
  p_query  text,
  p_org_id uuid,
  p_limit  int default 20
)
returns setof public.invoices
language plpgsql
stable
as $$
begin
  return query
    select i.*
    from public.invoices i
    where i.org_id = p_org_id
      and (
        lower(i.number) like '%' || lower(p_query) || '%'
        or lower(i.customer_name) like '%' || lower(p_query) || '%'
      )
    order by i.created_at desc
    limit p_limit;
end;
$$;
