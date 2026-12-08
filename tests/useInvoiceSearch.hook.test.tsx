// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInvoiceSearch } from '@variant/useInvoiceSearch';

// A controllable stand-in for supabase.rpc(): every call returns a
// PostgREST-like builder whose response the test resolves by hand, in any
// order, to simulate network latency.
const mock = vi.hoisted(() => {
  type Response = { data: unknown; error: { message: string } | null };
  type Call = { fn: string; args: Record<string, unknown>; resolve: (r: Response) => void; signal?: AbortSignal };
  const calls: Call[] = [];
  const rpc = (fn: string, args: Record<string, unknown>) => {
    let resolve!: (r: Response) => void;
    const promise = new Promise<Response>((r) => (resolve = r));
    const call: Call = { fn, args, resolve };
    calls.push(call);
    const builder = {
      abortSignal(signal: AbortSignal) {
        call.signal = signal;
        return builder;
      },
      then: promise.then.bind(promise),
    };
    return builder;
  };
  return { calls, rpc };
});

vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mock.rpc } }));

const ORG = 'a0000000-0000-0000-0000-000000000001';
const inv = (number: string) => ({ id: number, org_id: ORG, number, customer_name: 'Acme', amount_cents: 1, status: 'open', created_at: '2026-01-01' });

beforeEach(() => {
  mock.calls.length = 0;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const render = (q: string) =>
  renderHook(({ q }) => useInvoiceSearch(ORG, q), { initialProps: { q } });
const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
const respond = (i: number, r: { data: unknown; error: { message: string } | null }) =>
  act(async () => { mock.calls[i].resolve(r); });

describe('useInvoiceSearch', () => {
  it('H1 debounces keystrokes into a single request for the latest query', async () => {
    const { rerender } = render('a');
    await wait(100);
    rerender({ q: 'ac' });
    await wait(100);
    rerender({ q: 'acm' });
    await wait(250);
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0].fn).toBe('search_invoices');
    expect(mock.calls[0].args).toMatchObject({ p_query: 'acm', p_org_id: ORG });
  });

  it('H2 reports loading while the request is in flight, then the results', async () => {
    const { result } = render('acme');
    await wait(250);
    expect(result.current.loading).toBe(true);
    await respond(0, { data: [inv('INV-1')], error: null });
    expect(result.current.loading).toBe(false);
    expect(result.current.results.map((r) => r.number)).toEqual(['INV-1']);
  });

  it('H3 never lets a slow response for an old query overwrite newer results', async () => {
    const { result, rerender } = render('ac');
    await wait(250); // request #0 for "ac" is now in flight
    rerender({ q: 'acme' });
    await wait(250); // request #1 for "acme" is now in flight
    expect(mock.calls).toHaveLength(2);

    await respond(1, { data: [inv('NEW')], error: null }); // newer request returns first
    await respond(0, { data: [inv('STALE')], error: null }); // older one arrives late

    expect(result.current.results.map((r) => r.number)).toEqual(['NEW']);
  });

  it('H4 clears a previous error once a later search succeeds', async () => {
    const { result, rerender } = render('acme');
    await wait(250);
    await respond(0, { data: null, error: { message: 'network down' } });
    expect(result.current.error).toBe('network down');

    rerender({ q: 'acme corp' });
    await wait(250);
    await respond(1, { data: [inv('INV-1')], error: null });
    expect(result.current.error).toBeNull();
  });
});
