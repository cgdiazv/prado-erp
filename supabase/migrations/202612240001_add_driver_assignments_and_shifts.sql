-- Add direct driver assignment fields to jobs
alter table public.jobs
  add column if not exists assigned_driver_id uuid references auth.users(id) on delete set null,
  add column if not exists assigned_driver_name text null,
  add column if not exists assigned_driver_email text null;

create index if not exists idx_jobs_assigned_driver_id
  on public.jobs (assigned_driver_id);

-- Track driver shifts (clock-in / clock-out)
create table if not exists public.driver_shifts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  driver_user_id uuid null references auth.users(id) on delete set null,
  driver_email text not null,
  driver_name text not null,
  vehicle_id uuid null references public.trucks(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_driver_shifts_org_status
  on public.driver_shifts (organization_id, status);

create index if not exists idx_driver_shifts_driver_email
  on public.driver_shifts (organization_id, driver_email);

alter table public.driver_shifts enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'driver_shifts'
      and policyname = 'driver_shifts_org_member_access'
  ) then
    create policy "driver_shifts_org_member_access"
      on public.driver_shifts
      for all
      using (
        exists (
          select 1 from public.organizations o
          where o.id = driver_shifts.organization_id and o.owner_id = auth.uid()
        )
        or exists (
          select 1 from public.organization_users ou
          where ou.organization_id = driver_shifts.organization_id and ou.user_id = auth.uid()
        )
      )
      with check (
        exists (
          select 1 from public.organizations o
          where o.id = driver_shifts.organization_id and o.owner_id = auth.uid()
        )
        or exists (
          select 1 from public.organization_users ou
          where ou.organization_id = driver_shifts.organization_id and ou.user_id = auth.uid()
        )
      );
  end if;
end $$;
