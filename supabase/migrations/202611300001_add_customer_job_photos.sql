-- Customer Job Photo Folders and Photos
-- Organizes uploaded job images per customer into custom job folders.

create table if not exists public.customer_photo_folders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  name text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_photos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  folder_id uuid references public.customer_photo_folders(id) on delete set null,
  storage_path text not null,
  public_url text not null,
  file_name text not null,
  caption text,
  file_size_bytes bigint,
  mime_type text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_customer_photo_folders_org_customer
  on public.customer_photo_folders (organization_id, customer_id, created_at desc);

create index if not exists idx_customer_photos_org_customer
  on public.customer_photos (organization_id, customer_id, created_at desc);

create index if not exists idx_customer_photos_folder
  on public.customer_photos (customer_id, folder_id);

alter table public.customer_photo_folders enable row level security;
alter table public.customer_photos enable row level security;

drop policy if exists "Org members can view customer photo folders" on public.customer_photo_folders;
create policy "Org members can view customer photo folders"
  on public.customer_photo_folders
  for select
  using (
    exists (
      select 1
      from public.organizations o
      where o.id = customer_photo_folders.organization_id
        and (
          o.owner_id = auth.uid()
          or exists (
            select 1
            from public.organization_members om
            where om.organization_id = o.id
              and om.user_id = auth.uid()
          )
        )
    )
  );

drop policy if exists "Org members can manage customer photo folders" on public.customer_photo_folders;
create policy "Org members can manage customer photo folders"
  on public.customer_photo_folders
  for all
  using (
    exists (
      select 1
      from public.organizations o
      where o.id = customer_photo_folders.organization_id
        and (
          o.owner_id = auth.uid()
          or exists (
            select 1
            from public.organization_members om
            where om.organization_id = o.id
              and om.user_id = auth.uid()
          )
        )
    )
  )
  with check (
    exists (
      select 1
      from public.organizations o
      where o.id = customer_photo_folders.organization_id
        and (
          o.owner_id = auth.uid()
          or exists (
            select 1
            from public.organization_members om
            where om.organization_id = o.id
              and om.user_id = auth.uid()
          )
        )
    )
  );

drop policy if exists "Org members can view customer photos" on public.customer_photos;
create policy "Org members can view customer photos"
  on public.customer_photos
  for select
  using (
    exists (
      select 1
      from public.organizations o
      where o.id = customer_photos.organization_id
        and (
          o.owner_id = auth.uid()
          or exists (
            select 1
            from public.organization_members om
            where om.organization_id = o.id
              and om.user_id = auth.uid()
          )
        )
    )
  );

drop policy if exists "Org members can manage customer photos" on public.customer_photos;
create policy "Org members can manage customer photos"
  on public.customer_photos
  for all
  using (
    exists (
      select 1
      from public.organizations o
      where o.id = customer_photos.organization_id
        and (
          o.owner_id = auth.uid()
          or exists (
            select 1
            from public.organization_members om
            where om.organization_id = o.id
              and om.user_id = auth.uid()
          )
        )
    )
  )
  with check (
    exists (
      select 1
      from public.organizations o
      where o.id = customer_photos.organization_id
        and (
          o.owner_id = auth.uid()
          or exists (
            select 1
            from public.organization_members om
            where om.organization_id = o.id
              and om.user_id = auth.uid()
          )
        )
    )
  );
