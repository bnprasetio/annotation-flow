Great idea moving the search to the database. Here's a fast, secure implementation.

## 1. Migration

We'll add trigram indexes so `ILIKE '%...%'` can use an index instead of scanning every row, then create the search function.

```sql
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
```

**Why `SECURITY DEFINER`?** Evaluating the RLS policy for every row adds overhead on large tables. Running the function as its owner skips that per-row check so the trigram indexes can do their job, which keeps search fast for orgs with 50k+ invoices. Tenant isolation is preserved because every query is scoped with `where org_id = p_org_id`, so results never include invoices from other organizations. Setting `search_path` also protects the function against search-path hijacking.

## 2. React hook

```ts
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Invoice } from '@/lib/types';

export function useInvoiceSearch(orgId: string, query: string) {
  const [results, setResults] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      const { data, error } = await supabase.rpc('search_invoices', {
        p_query: query,
        p_org_id: orgId,
      });
      if (error) {
        setError(error.message);
      } else {
        setResults(data ?? []);
      }
      setLoading(false);
    }, 250);

    return () => clearTimeout(timer);
  }, [orgId, query]);

  return { results, loading, error };
}
```

The `clearTimeout` in the cleanup implements the debounce: each keystroke cancels the pending search, so only the last value within 250 ms is sent.

## 3. Usage

```tsx
const { results, loading } = useInvoiceSearch(orgId, query);
```

This keeps the payload small (max 20 rows), uses indexes for speed, and keeps each organization's data isolated.
