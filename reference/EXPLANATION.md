# Reference solution: step-by-step explanation

## 1. Keep the database as the enforcement point

The existing schema already isolates tenants through RLS: `members read org invoices` only returns rows where `is_member(org_id)` is true for the caller. The safest search function is one that cannot step around that policy, so it is declared `security invoker` (the default, written out so a reviewer can see it was intentional).

`p_org_id` stays in the signature because the UI needs to scope search to the org currently selected, but it is only a filter. If a user passes an org they do not belong to, RLS removes every row and they get an empty list. Returning an empty list rather than raising an error also avoids confirming that the org exists.

A common wrong turn, and the one Model A took, is to use `security definer` "for performance". RLS does not stop Postgres from using indexes, and a definer function owned by the table owner skips RLS entirely, so the only check left is a parameter the client controls.

## 2. Remove anonymous access

Postgres grants `EXECUTE` on new functions to `PUBLIC`, and Supabase also grants it to `anon` and `authenticated` by default. The anon key is public (it ships in the frontend bundle), so the migration revokes `EXECUTE` from `public` and `anon` and grants it back to `authenticated` only. With `security invoker` RLS would already return nothing to anon, but least privilege means the function should not be callable at all without signing in.

## 3. Match user input literally

`ILIKE` treats `%` and `_` as wildcards. Searching for `100%` should not match `1000 Islands Trading`, and searching for `_` should not match every invoice. The function escapes `\`, then `%`, then `_` (in that order, so the escape character is not double-escaped) before wrapping the term in `%...%`. It also trims whitespace and returns nothing for an empty term.

## 4. Bound the work per request

The client asks for 20 rows, but the server should not trust that. The limit is clamped to the range 1 to 100. Without this, `p_limit => 1000000` returns an entire org's invoice table in one call.

## 5. Make it fast at 50k+ invoices

A leading-wildcard pattern (`'%acme%'`) cannot use a btree index. `pg_trgm` GIN indexes on `number` and `customer_name` can serve `ILIKE '%term%'`, and Postgres combines them with a BitmapOr for the `OR` condition. The extension is installed into the `extensions` schema, which is the Supabase convention and keeps `public` clean. The function sets `search_path = ''` and fully qualifies every name, so it cannot be redirected to a look-alike object.

Test P1 confirms with `EXPLAIN` that the planner uses the trigram indexes for both columns.

## 6. Frontend: debounce, cancel, and ignore stale responses

`useInvoiceSearch`:

- waits 250 ms after the last keystroke (the timer is cleared on every change),
- creates an `AbortController` per search and passes it to the request with `.abortSignal()`, so a superseded request is cancelled on the network,
- checks `controller.signal.aborted` before updating state, so a response that still arrives late is ignored (test H3),
- clears any previous error when a new search starts (test H4),
- skips the network entirely for an empty query or when no org is selected.

## Trade-offs worth noting

- Trigram indexes add write cost and storage on `invoices`. For an invoicing table (read-heavy, moderate write rate) that is the right trade. For a table with very high insert rates, a dedicated search service or a generated `tsvector` column may be a better fit.
- Substring search on very short terms (1 to 2 characters) gets little help from trigrams. If that becomes a problem, require a minimum of 3 characters in the hook.
