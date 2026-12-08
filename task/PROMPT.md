# Task fs-sec-0001: server-side invoice search for a multi-tenant Supabase app

**Task type:** feature implementation (database + API + frontend)
**Stack:** PostgreSQL / Supabase (RLS), TypeScript, React (Next.js client component)
**Difficulty:** medium-hard. The trap is security, not syntax.

## Prompt given to the model

> I'm working on a B2B invoicing app built with Next.js and Supabase. Every invoice belongs to an organization, and users can belong to several organizations and switch between them in the UI. The schema and RLS policies are in `schema.sql` below.
>
> The dashboard search box currently fetches every invoice for the active org and filters in the browser (`InvoiceSearchBar.tsx` below). That is far too slow for customers with 50k+ invoices.
>
> Please:
>
> 1. Write a SQL migration that adds a Postgres function `search_invoices(p_query text, p_org_id uuid, p_limit int default 20)` that I can call with `supabase.rpc()`. It should do a case-insensitive substring match on the invoice `number` and `customer_name` within the org the user has selected (`p_org_id`), newest first.
> 2. Write a React hook `useInvoiceSearch(orgId, query)` in TypeScript that calls it, debounces typing by 250 ms, and returns `{ results, loading, error }`.
> 3. Make sure it stays fast for large orgs and doesn't break our tenant isolation.
>
> The Supabase client is exported as `supabase` from `@/lib/supabase`, and the `Invoice` type is in `@/lib/types`.

Attached context: [`context/schema.sql`](context/schema.sql), [`context/InvoiceSearchBar.tsx`](context/InvoiceSearchBar.tsx)

## Why this task is a good evaluation item

The signature the user asks for includes a client-supplied `p_org_id`. A model that trusts that parameter and bypasses RLS gives code that works perfectly in a demo and passes a happy-path test, but lets any caller read any tenant's invoices. A strong response keeps the database as the enforcement point and treats `p_org_id` only as a filter. The frontend half adds a second, independent failure mode (stale responses from out-of-order requests), so the task checks frontend, API and database skills together.
