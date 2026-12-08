export type Invoice = {
  id: string;
  org_id: string;
  number: string;
  customer_name: string;
  amount_cents: number;
  status: 'draft' | 'open' | 'paid' | 'void';
  created_at: string;
};
