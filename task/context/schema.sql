-- Existing schema for the invoicing app (already deployed).
-- Multi-tenant: every invoice belongs to one organization; users see
-- data only for organizations they are a member of.

create table public.organizations (
  id   uuid primary key default gen_random_uuid(),
  name text not null
);

create table public.memberships (
  org_id  uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null,
  role    text not null check (role in ('owner', 'member', 'viewer')),
  primary key (org_id, user_id)
);

create table public.invoices (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations (id) on delete cascade,
  number        text not null,
  customer_name text not null,
  amount_cents  bigint not null,
  status        text not null default 'open' check (status in ('draft', 'open', 'paid', 'void')),
  created_at    timestamptz not null default now()
);

create index invoices_org_id_created_at_idx on public.invoices (org_id, created_at desc);

-- Helper used by RLS policies. SECURITY DEFINER so policies on
-- memberships do not recurse.
create function public.is_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org_id and m.user_id = auth.uid()
  );
$$;

alter table public.organizations enable row level security;
alter table public.memberships   enable row level security;
alter table public.invoices      enable row level security;

create policy "members read their orgs" on public.organizations
  for select to authenticated using (public.is_member(id));

create policy "users read own memberships" on public.memberships
  for select to authenticated using (user_id = auth.uid());

create policy "members read org invoices" on public.invoices
  for select to authenticated using (public.is_member(org_id));
