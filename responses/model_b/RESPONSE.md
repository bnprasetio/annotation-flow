Here's a migration and hook that move search to Postgres while keeping your existing RLS in charge of access.

### Migration

```sql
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
```

The function uses the default `SECURITY INVOKER`, so it runs with the caller's permissions and your `members read org invoices` policy still applies. Passing another organization's id simply returns no rows. The existing `(org_id, created_at desc)` index narrows the scan to the selected org.

### Hook

```ts
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Invoice } from '@/lib/types';

export function useInvoiceSearch(orgId: string, query: string) {
  const [results, setResults] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      const { data, error } = await supabase.rpc('search_invoices', {
        p_query: query,
        p_org_id: orgId,
      });
      if (cancelled) return;
      setError(error ? error.message : null);
      setResults(error ? [] : (data ?? []));
      setLoading(false);
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [orgId, query]);

  return { results, loading, error };
}
```

The `cancelled` flag makes sure a slow response for an old query can't overwrite the results of a newer one.
