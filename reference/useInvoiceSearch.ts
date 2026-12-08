import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Invoice } from '@/lib/types';

export type InvoiceSearchState = {
  results: Invoice[];
  loading: boolean;
  error: string | null;
};

const IDLE: InvoiceSearchState = { results: [], loading: false, error: null };

/**
 * Debounced server-side invoice search.
 *
 * - Waits `delayMs` after the last keystroke before calling the API.
 * - Aborts the in-flight request when the query or org changes, and
 *   ignores any response that arrives after that, so an old, slow
 *   response can never replace newer results.
 * - Clears a previous error as soon as a new search starts.
 * - Does not hit the API for an empty query or before an org is selected.
 */
export function useInvoiceSearch(
  orgId: string | null,
  query: string,
  delayMs = 250,
): InvoiceSearchState {
  const [state, setState] = useState<InvoiceSearchState>(IDLE);

  useEffect(() => {
    const term = query.trim();
    if (!orgId || term === '') {
      setState(IDLE);
      return;
    }

    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));

    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .rpc('search_invoices', { p_query: term, p_org_id: orgId, p_limit: 20 })
        .abortSignal(controller.signal);

      if (controller.signal.aborted) return; // superseded by a newer search

      setState(
        error
          ? { results: [], loading: false, error: error.message }
          : { results: (data as Invoice[] | null) ?? [], loading: false, error: null },
      );
    }, delayMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [orgId, query, delayMs]);

  return state;
}
