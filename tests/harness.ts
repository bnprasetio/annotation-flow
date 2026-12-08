import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

export const VARIANT = process.env.VARIANT ?? 'reference';
export const VARIANT_DIR = VARIANT === 'reference' ? 'reference' : `responses/${VARIANT}`;

export const ORG_A = 'a0000000-0000-0000-0000-000000000001';
export const ORG_B = 'b0000000-0000-0000-0000-000000000002';
export const ALICE = '11111111-1111-1111-1111-111111111111'; // member of org A
export const BOB = '22222222-2222-2222-2222-222222222222'; // member of org B

export type Caller = { role: 'anon' } | { role: 'authenticated'; userId: string };
export const anon: Caller = { role: 'anon' };
export const user = (userId: string): Caller => ({ role: 'authenticated', userId });

/** Fresh database: Supabase bootstrap, existing schema, seed data, then the variant's migration. */
export async function createDb() {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(read('tests/supabase-bootstrap.sql'));
  await db.exec(read('task/context/schema.sql'));
  await db.exec(read('tests/seed.sql'));
  await db.exec(read(`${VARIANT_DIR}/migration.sql`));
  return db;
}

/** Run a query the way PostgREST would for this caller: switch role and set JWT claims. */
export async function queryAs<T = Record<string, unknown>>(
  db: PGlite,
  caller: Caller,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const sub = caller.role === 'authenticated' ? caller.userId : '';
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [sub]);
  await db.exec(`set role ${caller.role}`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}

/** Equivalent of supabase.rpc('search_invoices', {...}) for a given caller. */
export function searchInvoices(
  db: PGlite,
  caller: Caller,
  args: { p_query: string; p_org_id: string; p_limit?: number },
) {
  return queryAs<{ number: string; customer_name: string; org_id: string; created_at: Date }>(
    db,
    caller,
    'select * from public.search_invoices(p_query => $1, p_org_id => $2, p_limit => $3)',
    [args.p_query, args.p_org_id, args.p_limit ?? 20],
  );
}
