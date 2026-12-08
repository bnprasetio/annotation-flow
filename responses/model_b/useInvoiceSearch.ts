// Extracted verbatim from responses/model_b/RESPONSE.md by scripts/extract.mjs. Do not edit.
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
