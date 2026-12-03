-- ============================================================================
-- AAIT 電腦維修 CRM (Internal Staff Only) - Supabase PostgreSQL + RLS Schema
-- 請於 Supabase Dashboard -> SQL Editor 貼上並執行一次即可
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. 職員白名單與角色表 (對應 auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'tech' check (role in ('admin', 'tech', 'frontdesk')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. 客戶總檔 (CRM 核心)
-- ----------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key,
  name text not null,
  company text not null default '',
  phone text not null,
  email text not null default '',
  messaging_handle text not null default '',
  tier text not null default 'regular' check (tier in ('regular', 'vip', 'corporate', 'caution')),
  tags text[] not null default '{}',
  internal_notes text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_customers_phone on public.customers(phone);
create index if not exists idx_customers_updated_at on public.customers(updated_at);

-- ----------------------------------------------------------------------------
-- 3. 客戶裝置資產庫 (同一客戶可擁有多台設備)
-- ----------------------------------------------------------------------------
create table if not exists public.devices (
  id uuid primary key,
  customer_id uuid not null references public.customers(id) on delete cascade,
  device_type text not null default 'laptop' check (device_type in ('laptop', 'desktop', 'mac', 'aio', 'peripheral', 'other')),
  brand text not null default '',
  model text not null default '',
  serial_number text not null default '',
  spec_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_devices_customer_id on public.devices(customer_id);
create index if not exists idx_devices_updated_at on public.devices(updated_at);

-- ----------------------------------------------------------------------------
-- 4. 維修工單 (含對外欄位與內部 CRM/成本欄位)
-- ----------------------------------------------------------------------------
create table if not exists public.repair_tickets (
  id uuid primary key,
  ticket_no text not null unique,
  customer_id uuid not null references public.customers(id) on delete cascade,
  device_id uuid references public.devices(id) on delete set null,
  assigned_staff_id uuid references auth.users(id),
  assigned_staff_name text not null default '',
  status text not null default 'pending_diag' check (
    status in ('pending_diag', 'awaiting_quote', 'in_repair', 'ready_pickup', 'completed', 'cancelled')
  ),
  priority text not null default 'normal' check (priority in ('normal', 'urgent')),
  symptom text not null,
  intake_condition text not null default '',
  accessories text not null default '',
  device_password_hint text not null default '',
  diagnosis text not null default '',
  quoted_amount numeric(10, 2) not null default 0,
  parts_cost numeric(10, 2) not null default 0,
  final_amount numeric(10, 2) not null default 0,
  internal_notes text not null default '',
  warranty_days integer not null default 30,
  quoted_at timestamptz,
  ready_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_tickets_customer_id on public.repair_tickets(customer_id);
create index if not exists idx_tickets_status on public.repair_tickets(status);
create index if not exists idx_tickets_updated_at on public.repair_tickets(updated_at);

-- ----------------------------------------------------------------------------
-- 5. CRM 溝通與跟進紀錄 (Append-only 減少離線衝突)
-- ----------------------------------------------------------------------------
create table if not exists public.crm_interactions (
  id uuid primary key,
  customer_id uuid not null references public.customers(id) on delete cascade,
  ticket_id uuid references public.repair_tickets(id) on delete set null,
  channel text not null default 'phone' check (channel in ('phone', 'whatsapp_line', 'in_person', 'email', 'aftercare')),
  summary text not null,
  next_follow_up_at timestamptz,
  follow_up_done boolean not null default false,
  staff_id uuid references auth.users(id),
  staff_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_interactions_customer_id on public.crm_interactions(customer_id);
create index if not exists idx_interactions_follow_up on public.crm_interactions(next_follow_up_at) where follow_up_done = false;
create index if not exists idx_interactions_updated_at on public.crm_interactions(updated_at);

-- ----------------------------------------------------------------------------
-- 6. 內部操作稽核日誌
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid not null,
  action text not null,
  changed_by uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. 共用 Trigger: 自動更新 updated_at & 寫入稽核紀錄
-- ----------------------------------------------------------------------------
create or replace function public.set_server_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_staff_updated_at on public.staff_profiles;
create trigger trg_staff_updated_at before update on public.staff_profiles
  for each row execute function public.set_server_updated_at();

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at before update on public.customers
  for each row execute function public.set_server_updated_at();

drop trigger if exists trg_devices_updated_at on public.devices;
create trigger trg_devices_updated_at before update on public.devices
  for each row execute function public.set_server_updated_at();

drop trigger if exists trg_tickets_updated_at on public.repair_tickets;
create trigger trg_tickets_updated_at before update on public.repair_tickets
  for each row execute function public.set_server_updated_at();

drop trigger if exists trg_interactions_updated_at on public.crm_interactions;
create trigger trg_interactions_updated_at before update on public.crm_interactions
  for each row execute function public.set_server_updated_at();

create or replace function public.log_ticket_audit()
returns trigger
language plpgsql
security definer
as $$
begin
  if (tg_op = 'INSERT') then
    insert into public.audit_logs(table_name, record_id, action, changed_by, details)
    values ('repair_tickets', new.id, 'INSERT', auth.uid(), jsonb_build_object('ticket_no', new.ticket_no, 'status', new.status));
    return new;
  elsif (tg_op = 'UPDATE') then
    if (old.status is distinct from new.status or old.quoted_amount is distinct from new.quoted_amount or old.final_amount is distinct from new.final_amount) then
      insert into public.audit_logs(table_name, record_id, action, changed_by, details)
      values (
        'repair_tickets',
        new.id,
        'UPDATE',
        auth.uid(),
        jsonb_build_object(
          'ticket_no', new.ticket_no,
          'old_status', old.status,
          'new_status', new.status,
          'old_quoted', old.quoted_amount,
          'new_quoted', new.quoted_amount,
          'old_final', old.final_amount,
          'new_final', new.final_amount
        )
      );
    end if;
    return new;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_ticket_audit on public.repair_tickets;
create trigger trg_ticket_audit after insert or update on public.repair_tickets
  for each row execute function public.log_ticket_audit();

-- ----------------------------------------------------------------------------
-- 8. Row Level Security (RLS) - 嚴格限制僅限啟用中的內部職員存取
-- ----------------------------------------------------------------------------
create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff_profiles
    where id = auth.uid()
      and is_active = true
  );
$$;

create or replace function public.is_admin_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff_profiles
    where id = auth.uid()
      and is_active = true
      and role = 'admin'
  );
$$;

alter table public.staff_profiles enable row level security;
alter table public.customers enable row level security;
alter table public.devices enable row level security;
alter table public.repair_tickets enable row level security;
alter table public.crm_interactions enable row level security;
alter table public.audit_logs enable row level security;

-- staff_profiles: 職員可讀自己或同店啟用中職員名單，僅 admin 可新增/修改職員狀態
drop policy if exists "staff_select" on public.staff_profiles;
create policy "staff_select" on public.staff_profiles
  for select to authenticated
  using (id = auth.uid() or public.is_active_staff());

drop policy if exists "staff_admin_manage" on public.staff_profiles;
create policy "staff_admin_manage" on public.staff_profiles
  for all to authenticated
  using (public.is_admin_staff())
  with check (public.is_admin_staff());

-- customers
drop policy if exists "customers_staff_all" on public.customers;
create policy "customers_staff_all" on public.customers
  for all to authenticated
  using (public.is_active_staff())
  with check (public.is_active_staff());

-- devices
drop policy if exists "devices_staff_all" on public.devices;
create policy "devices_staff_all" on public.devices
  for all to authenticated
  using (public.is_active_staff())
  with check (public.is_active_staff());

-- repair_tickets
drop policy if exists "tickets_staff_all" on public.repair_tickets;
create policy "tickets_staff_all" on public.repair_tickets
  for all to authenticated
  using (public.is_active_staff())
  with check (public.is_active_staff());

-- crm_interactions
drop policy if exists "interactions_staff_all" on public.crm_interactions;
create policy "interactions_staff_all" on public.crm_interactions
  for all to authenticated
  using (public.is_active_staff())
  with check (public.is_active_staff());

-- audit_logs: 僅 admin 可讀，禁止前端直接竄改
drop policy if exists "audit_admin_read" on public.audit_logs;
create policy "audit_admin_read" on public.audit_logs
  for select to authenticated
  using (public.is_admin_staff());
