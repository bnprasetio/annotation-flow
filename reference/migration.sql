-- Reference migration: server-side invoice search.
--
-- Design rules:
--   1. The database enforces tenant isolation. The function runs as
--      SECURITY INVOKER, so the existing "members read org invoices" RLS
--      policy applies to every row. p_org_id only narrows results to the
--      org selected in the UI; it never grants access.
--   2. Only signed-in users can call it (no EXECUTE for anon / PUBLIC).
--   3. User input is matched literally: LIKE wildcards are escaped.
--   4. Result size is bounded on the server, whatever the client sends.
--   5. Trigram GIN indexes serve the ILIKE '%term%' predicates.

create extension if not exists pg_trgm with schema extensions;

create index if not exists invoices_number_trgm_idx
  on public.invoices using gin (number extensions.gin_trgm_ops);

create index if not exists invoices_customer_name_trgm_idx
  on public.invoices using gin (customer_name extensions.gin_trgm_ops);

create or replace function public.search_invoices(
  p_query  text,
  p_org_id uuid,
  p_limit  int default 20
)
returns setof public.invoices
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      -- Escape \ first, then % and _, so the term is matched literally.
      '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
      least(greatest(coalesce(p_limit, 20), 1), 100) as max_rows
  )
  select i.*
  from public.invoices i
  cross join params
  where i.org_id = p_org_id
    and btrim(coalesce(p_query, '')) <> ''
    and (i.number ilike params.pattern or i.customer_name ilike params.pattern)
  order by i.created_at desc
  limit (select max_rows from params);
$$;

comment on function public.search_invoices(text, uuid, int) is
  'Case-insensitive literal substring search on invoice number and customer name. RLS applies (security invoker). Max 100 rows.';

-- Supabase grants EXECUTE on new public functions to anon and
-- authenticated by default (and Postgres grants it to PUBLIC). Lock it
-- down to signed-in users.
revoke execute on function public.search_invoices(text, uuid, int) from public, anon;
grant  execute on function public.search_invoices(text, uuid, int) to authenticated;
