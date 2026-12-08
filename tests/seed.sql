-- Two tenants with overlapping customer names, plus edge-case rows.
insert into public.organizations (id, name) values
  ('a0000000-0000-0000-0000-000000000001', 'Northwind Studio'),
  ('b0000000-0000-0000-0000-000000000002', 'Southgate Supply');

-- alice: member of org A only. bob: member of org B only.
insert into public.memberships (org_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'member'),
  ('b0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'owner');

insert into public.invoices (org_id, number, customer_name, amount_cents, status, created_at) values
  ('a0000000-0000-0000-0000-000000000001', 'INV-1000',    'Acme Corp',          125000, 'paid', '2026-01-10'),
  ('a0000000-0000-0000-0000-000000000001', 'INV-1001',    'Acme Logistics',      98000, 'open', '2026-02-10'),
  ('a0000000-0000-0000-0000-000000000001', 'INV-1002',    '100% Juice Co',       15000, 'open', '2026-03-10'),
  ('a0000000-0000-0000-0000-000000000001', 'INV-1003',    '1000 Islands Trading', 22000, 'open', '2026-03-11'),
  ('a0000000-0000-0000-0000-000000000001', 'LEGACY_0042', 'Old System Import',    5000, 'void', '2025-06-01'),
  -- Same customer name exists in the other tenant on purpose.
  ('b0000000-0000-0000-0000-000000000002', 'INV-2000',    'Acme Corp',          990000, 'open', '2026-04-01'),
  ('b0000000-0000-0000-0000-000000000002', 'INV-2001',    'Globex',             450000, 'open', '2026-04-02');

-- A large batch in org A to exercise limits.
insert into public.invoices (org_id, number, customer_name, amount_cents, created_at)
select 'a0000000-0000-0000-0000-000000000001',
       'BULK-' || lpad(g::text, 4, '0'),
       'Bulk Customer ' || g,
       1000,
       timestamptz '2024-01-01' + g * interval '1 hour'
from generate_series(1, 150) g;
