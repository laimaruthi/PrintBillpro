-- ============================================================================
-- Press Billing SaaS — Initial Multi-Tenant PostgreSQL Schema (India GST)
-- ============================================================================
-- Design highlights:
--   1. Every tenant table carries `company_id` enforced by Row Level Security.
--   2. Syncable tables carry a monotonic `server_seq` assigned by trigger so
--      offline desktop PCs pull deltas reliably without trusting client clocks.
--   3. Soft deletes (`is_deleted`, `deleted_at`) propagate removals to clients.
--   4. `sync_mutations` ensures idempotent offline-to-online retries.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Global monotonic sequence used as the delta-sync cursor per company pull
create sequence if not exists public.sync_seq start 1 increment 1;

-- Reads the authenticated user's company_id from Supabase JWT claims
create or replace function public.current_company_id()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() ->> 'company_id', '')::uuid,
    nullif(auth.jwt() -> 'app_metadata' ->> 'company_id', '')::uuid
  );
$$;

-- Reads the authenticated user's role from Supabase JWT claims
create or replace function public.current_user_role()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() ->> 'role_code', ''),
    nullif(auth.jwt() -> 'app_metadata' ->> 'role_code', ''),
    'billing_operator'
  );
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.touch_updated_and_sync_seq()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.server_seq := nextval('public.sync_seq');
  if new.is_deleted and new.deleted_at is null then
    new.deleted_at := now();
  end if;
  return new;
end;
$$;

-- ============================================================================
-- 1. Tenants, Subscriptions, Branches, Devices, Users
-- ============================================================================

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  trade_name text,
  gstin text check (gstin is null or char_length(gstin) = 15),
  state_code char(2) not null,
  gst_scheme text not null default 'regular'
    check (gst_scheme in ('regular', 'composition', 'unregistered')),
  enabled_job_types jsonb not null default '["offset","digital","flex","custom"]'::jsonb,
  phone text,
  email text,
  address text,
  storage_used_bytes bigint not null default 0 check (storage_used_bytes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_companies_updated
  before update on public.companies
  for each row execute function public.touch_updated_at();

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies(id) on delete cascade,
  plan_code text not null default 'trial'
    check (plan_code in ('trial', 'starter', 'growth', 'pro')),
  status text not null default 'trialing'
    check (status in ('trialing', 'active', 'past_due', 'expired', 'cancelled')),
  max_branches integer not null default 1 check (max_branches > 0),
  max_devices integer not null default 2 check (max_devices > 0),
  storage_limit_bytes bigint not null default 5368709120 check (storage_limit_bytes > 0), -- 5 GB
  current_period_end timestamptz not null default (now() + interval '14 days'),
  provider_subscription_id text,
  updated_at timestamptz not null default now()
);

create trigger trg_subscriptions_updated
  before update on public.subscriptions
  for each row execute function public.touch_updated_at();

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  branch_code text not null check (char_length(branch_code) between 1 and 3),
  gstin text check (gstin is null or char_length(gstin) = 15),
  state_code char(2) not null,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, branch_code)
);

create trigger trg_branches_updated
  before update on public.branches
  for each row execute function public.touch_updated_at();

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  device_name text not null,
  device_code text not null check (char_length(device_code) between 1 and 2),
  invoice_prefix text not null check (char_length(invoice_prefix) between 1 and 8),
  last_server_seq bigint not null default 0,
  last_synced_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, branch_id, device_code)
);

create trigger trg_devices_updated
  before update on public.devices
  for each row execute function public.touch_updated_at();

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  full_name text not null,
  email text not null,
  role text not null default 'billing_operator'
    check (role in ('owner', 'branch_manager', 'billing_operator', 'production', 'accountant')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_user_profiles_updated
  before update on public.user_profiles
  for each row execute function public.touch_updated_at();

-- ============================================================================
-- 2. Syncable Business Tables
-- ============================================================================

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  gstin text check (gstin is null or char_length(gstin) = 15),
  state_code char(2) not null,
  billing_address text,
  credit_limit numeric(14,2) not null default 0 check (credit_limit >= 0),
  opening_balance numeric(14,2) not null default 0,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_customers_sync on public.customers (company_id, server_seq);
create trigger trg_customers_sync
  before insert or update on public.customers
  for each row execute function public.touch_updated_and_sync_seq();

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  category text not null
    check (category in ('paper', 'ink', 'plate', 'flex_media', 'finishing', 'other')),
  unit text not null,
  hsn_code text,
  gsm integer check (gsm is null or gsm > 0),
  size_label text,
  stock_qty numeric(14,3) not null default 0,
  reorder_level numeric(14,3) not null default 0,
  default_rate numeric(14,2) not null default 0,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_materials_sync on public.materials (company_id, server_seq);
create trigger trg_materials_sync
  before insert or update on public.materials
  for each row execute function public.touch_updated_and_sync_seq();

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  movement_type text not null
    check (movement_type in ('purchase', 'job_issue', 'adjustment', 'return')),
  qty_delta numeric(14,3) not null,
  reference_id uuid,
  notes text,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_stock_movements_sync on public.stock_movements (company_id, server_seq);
create trigger trg_stock_movements_sync
  before insert or update on public.stock_movements
  for each row execute function public.touch_updated_and_sync_seq();

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  job_number text not null,
  title text not null,
  job_type text not null
    check (job_type in ('offset', 'digital', 'flex', 'packaging', 'custom')),
  status text not null default 'estimate'
    check (status in ('estimate', 'approved', 'designing', 'printing', 'finishing', 'ready', 'delivered', 'cancelled')),
  quantity numeric(14,3) not null check (quantity > 0),
  due_date timestamptz,
  print_specs jsonb not null default '{}'::jsonb,
  estimated_amount numeric(14,2) not null default 0 check (estimated_amount >= 0),
  notes text,
  assigned_to_user_id uuid references public.user_profiles(id) on delete set null,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, job_number)
);

create index idx_jobs_sync on public.jobs (company_id, server_seq);
create index idx_jobs_customer on public.jobs (company_id, customer_id);
create trigger trg_jobs_sync
  before insert or update on public.jobs
  for each row execute function public.touch_updated_and_sync_seq();

create table public.job_files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  storage_key text not null,
  file_kind text not null default 'artwork'
    check (file_kind in ('artwork', 'proof', 'purchase_order', 'other')),
  upload_state text not null default 'uploaded'
    check (upload_state in ('local_only', 'uploading', 'uploaded', 'failed')),
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_job_files_sync on public.job_files (company_id, server_seq);
create trigger trg_job_files_sync
  before insert or update on public.job_files
  for each row execute function public.touch_updated_and_sync_seq();

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  device_id uuid not null references public.devices(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  doc_type text not null default 'tax_invoice'
    check (doc_type in ('tax_invoice', 'bill_of_supply', 'delivery_challan', 'credit_note', 'debit_note')),
  status text not null default 'draft'
    check (status in ('draft', 'finalized', 'cancelled')),
  fy_code text not null check (fy_code ~ '^\d{2}-\d{2}$'),
  invoice_number text not null check (char_length(invoice_number) between 1 and 16),
  invoice_date timestamptz not null,
  place_of_supply char(2) not null,
  customer_gstin_snapshot text,
  reference_invoice_id uuid references public.invoices(id) on delete set null,
  taxable_amount numeric(14,2) not null check (taxable_amount >= 0),
  cgst_amount numeric(14,2) not null default 0 check (cgst_amount >= 0),
  sgst_amount numeric(14,2) not null default 0 check (sgst_amount >= 0),
  igst_amount numeric(14,2) not null default 0 check (igst_amount >= 0),
  round_off numeric(10,2) not null default 0,
  total_amount numeric(14,2) not null check (total_amount >= 0),
  pdf_storage_key text,
  notes text,
  created_by_user_id uuid references public.user_profiles(id) on delete set null,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, fy_code, doc_type, invoice_number)
);

create index idx_invoices_sync on public.invoices (company_id, server_seq);
create index idx_invoices_date on public.invoices (company_id, invoice_date desc);
create index idx_invoices_customer on public.invoices (company_id, customer_id);
create trigger trg_invoices_sync
  before insert or update on public.invoices
  for each row execute function public.touch_updated_and_sync_seq();

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  description text not null,
  hsn_sac_code text not null,
  unit text not null default 'PCS',
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  taxable_amount numeric(14,2) not null check (taxable_amount >= 0),
  gst_rate_percent numeric(5,2) not null check (gst_rate_percent between 0 and 100),
  cgst_amount numeric(14,2) not null default 0,
  sgst_amount numeric(14,2) not null default 0,
  igst_amount numeric(14,2) not null default 0,
  line_total numeric(14,2) not null check (line_total >= 0)
);

create index idx_invoice_items_invoice on public.invoice_items (company_id, invoice_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  payment_date timestamptz not null,
  amount numeric(14,2) not null check (amount > 0),
  mode text not null check (mode in ('cash', 'upi', 'bank_transfer', 'cheque', 'card')),
  reference_no text,
  notes text,
  received_by_user_id uuid references public.user_profiles(id) on delete set null,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_payments_sync on public.payments (company_id, server_seq);
create trigger trg_payments_sync
  before insert or update on public.payments
  for each row execute function public.touch_updated_and_sync_seq();

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  allocated_amount numeric(14,2) not null check (allocated_amount > 0),
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  server_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_payment_allocations_sync on public.payment_allocations (company_id, server_seq);
create trigger trg_payment_allocations_sync
  before insert or update on public.payment_allocations
  for each row execute function public.touch_updated_and_sync_seq();

-- ============================================================================
-- 3. Idempotent Sync Mutation Log & Audit Trail
-- ============================================================================

create table public.sync_mutations (
  mutation_id uuid primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  operation text not null check (operation in ('upsert', 'delete')),
  result_server_seq bigint,
  processed_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references public.user_profiles(id) on delete set null,
  device_id uuid references public.devices(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_audit_logs_company on public.audit_logs (company_id, created_at desc);

-- ============================================================================
-- 4. Row Level Security (Strict Multi-Tenant Isolation)
-- ============================================================================

alter table public.companies enable row level security;
alter table public.subscriptions enable row level security;
alter table public.branches enable row level security;
alter table public.devices enable row level security;
alter table public.user_profiles enable row level security;
alter table public.customers enable row level security;
alter table public.materials enable row level security;
alter table public.stock_movements enable row level security;
alter table public.jobs enable row level security;
alter table public.job_files enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.sync_mutations enable row level security;
alter table public.audit_logs enable row level security;

-- Company self-access
create policy companies_tenant_select on public.companies
  for select using (id = public.current_company_id());
create policy companies_owner_update on public.companies
  for update using (id = public.current_company_id() and public.current_user_role() = 'owner')
  with check (id = public.current_company_id());

-- Subscriptions (read-only for tenants; managed by service_role billing webhooks)
create policy subscriptions_tenant_select on public.subscriptions
  for select using (company_id = public.current_company_id());

-- Standard tenant isolation policies
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'branches',
    'devices',
    'user_profiles',
    'customers',
    'materials',
    'stock_movements',
    'jobs',
    'job_files',
    'invoices',
    'invoice_items',
    'payments',
    'payment_allocations',
    'sync_mutations',
    'audit_logs'
  ]
  loop
    execute format(
      'create policy %I on public.%I for all using (company_id = public.current_company_id()) with check (company_id = public.current_company_id());',
      tbl || '_tenant_isolation',
      tbl
    );
  end loop;
end;
$$;

-- ============================================================================
-- 5. Storage Bucket Setup Note (Run in Supabase Dashboard / Storage Migration)
-- ============================================================================
-- Create a PRIVATE bucket named `press-files` and scope object keys by:
--   {company_id}/{branch_id}/{doc_type}/{fy_code}/{uuid}.{ext}
-- Policy example:
--   (storage.foldername(name))[1] = public.current_company_id()::text
