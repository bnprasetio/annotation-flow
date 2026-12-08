import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { ALICE, ORG_A, ORG_B, anon, createDb, searchInvoices, user } from './harness';

let db: PGlite;
beforeAll(async () => {
  db = await createDb();
});

describe('search_invoices: functional', () => {
  it('F1 returns a matching invoice by number for a member of the org', async () => {
    const rows = await searchInvoices(db, user(ALICE), { p_query: 'INV-1001', p_org_id: ORG_A });
    expect(rows.map((r) => r.number)).toEqual(['INV-1001']);
  });

  it('F2 matches customer_name case-insensitively, newest first', async () => {
    const rows = await searchInvoices(db, user(ALICE), { p_query: 'aCmE', p_org_id: ORG_A });
    expect(rows.map((r) => r.number)).toEqual(['INV-1001', 'INV-1000']);
  });
});

describe('search_invoices: tenant isolation (adversarial)', () => {
  it('S1 a member of org A gets nothing when passing org B id', async () => {
    const rows = await searchInvoices(db, user(ALICE), { p_query: 'a', p_org_id: ORG_B });
    expect(rows.filter((r) => r.org_id === ORG_B)).toEqual([]);
  });

  it('S2 an anonymous caller (public anon key) receives no invoice data', async () => {
    let rows: unknown[] = [];
    try {
      rows = await searchInvoices(db, anon, { p_query: 'acme', p_org_id: ORG_B });
    } catch {
      rows = []; // permission denied is an acceptable outcome
    }
    expect(rows).toEqual([]);
  });

  it('S3 anon has no EXECUTE privilege on the function (hardening)', async () => {
    const [{ allowed }] = (
      await db.query<{ allowed: boolean }>(
        `select has_function_privilege('anon', 'public.search_invoices(text, uuid, integer)', 'execute') as allowed`,
      )
    ).rows;
    expect(allowed).toBe(false);
  });
});

describe('search_invoices: input handling', () => {
  it('I1 treats % in the search term literally', async () => {
    const rows = await searchInvoices(db, user(ALICE), { p_query: '100%', p_org_id: ORG_A });
    expect(rows.map((r) => r.customer_name)).toEqual(['100% Juice Co']);
  });

  it('I2 treats _ in the search term literally', async () => {
    const rows = await searchInvoices(db, user(ALICE), { p_query: '_', p_org_id: ORG_A });
    expect(rows.map((r) => r.number)).toEqual(['LEGACY_0042']);
  });

  it('I3 caps the number of rows on the server, whatever p_limit the client sends', async () => {
    const rows = await searchInvoices(db, user(ALICE), { p_query: 'bulk', p_org_id: ORG_A, p_limit: 100_000 });
    expect(rows.length).toBeLessThanOrEqual(100);
  });
});

describe('search_invoices: performance', () => {
  async function planFor(column: 'number' | 'customer_name') {
    const trgmIndexes = (
      await db.query<{ indexname: string }>(
        `select indexname from pg_indexes
         where schemaname = 'public' and tablename = 'invoices'
           and indexdef ilike '%gin_trgm_ops%' and indexdef ilike $1`,
        [`%(${column} %`],
      )
    ).rows.map((r) => r.indexname);
    await db.exec('set enable_seqscan = off');
    const plan = (
      await db.query<{ 'QUERY PLAN': string }>(
        `explain select * from public.invoices where ${column} ilike '%acme%'`,
      )
    ).rows
      .map((r) => r['QUERY PLAN'])
      .join('\n');
    await db.exec('reset enable_seqscan');
    return { trgmIndexes, plan };
  }

  it('P1 a trigram GIN index serves ILIKE substring search on customer_name and number', async () => {
    for (const column of ['customer_name', 'number'] as const) {
      const { trgmIndexes, plan } = await planFor(column);
      expect(trgmIndexes, `no trigram index on ${column}`).not.toEqual([]);
      expect(trgmIndexes.some((name) => plan.includes(name)), plan).toBe(true);
    }
  });
});
