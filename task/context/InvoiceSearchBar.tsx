// Existing component (current behaviour). Loads every invoice for the
// active org, then filters in the browser. Too slow for large orgs.
'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Invoice } from '@/lib/types';

export function InvoiceSearchBar({ orgId }: { orgId: string }) {
  const [all, setAll] = useState<Invoice[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    supabase
      .from('invoices')
      .select('*')
      .eq('org_id', orgId)
      .order('created_at', { ascending: false })
      .then(({ data }) => setAll(data ?? []));
  }, [orgId]);

  const results = useMemo(() => {
    const q = query.toLowerCase();
    return all
      .filter((i) => i.number.toLowerCase().includes(q) || i.customer_name.toLowerCase().includes(q))
      .slice(0, 20);
  }, [all, query]);

  return (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search invoices" />
      <ul>
        {results.map((i) => (
          <li key={i.id}>
            {i.number} · {i.customer_name}
          </li>
        ))}
      </ul>
    </div>
  );
}
