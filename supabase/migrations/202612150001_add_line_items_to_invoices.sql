-- Store structured multi-service line items on invoices
-- so Invoice emails and PDFs display every service row with quantity and unit price.

alter table public.invoices
  add column if not exists line_items jsonb default null;
