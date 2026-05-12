-- Custom Intervention Information (partner-scoped overlay)
-- See docs/v3/Custom Intervention Information Developer Outline.pdf (Phase 2+)

-- 1) One profile row per partner
create table if not exists public.partner_intervention_profiles (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  provider_type_key text references public.provider_types(key),
  summary_md text,
  allow_custom_intervention_context boolean not null default true,
  require_provider_approval boolean not null default true,
  patient_display_mode text not null default 'provider_aligned_options',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(partner_id)
);

-- 2) Provider modalities (enabled offerings domains)
create table if not exists public.provider_modalities (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  modality_key text not null,
  label text not null,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(partner_id, modality_key)
);

-- 3) Provider offerings (services/products/programs)
create table if not exists public.provider_offerings (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  modality_key text not null,
  name text not null,
  internal_description_md text,
  patient_description_md text,
  eligibility_notes_md text,
  safety_notes_md text,
  visibility text not null default 'draft_context',
  requires_provider_approval boolean not null default true,
  status text not null default 'draft',
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4) Ingredients/components
create table if not exists public.provider_ingredients (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  name text not null,
  ingredient_type text,
  aliases text[] not null default '{}',
  educational_description_md text,
  internal_notes_md text,
  safety_notes_md text,
  patient_visible boolean not null default false,
  do_not_show_patient boolean not null default false,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.provider_offering_ingredients (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  offering_id uuid not null references public.provider_offerings(id) on delete cascade,
  ingredient_id uuid not null references public.provider_ingredients(id) on delete cascade,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique(offering_id, ingredient_id)
);

-- 5) Mapping to BioSignals taxonomy (do not duplicate intervention taxonomy)
create table if not exists public.provider_offering_category_mappings (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  offering_id uuid not null references public.provider_offerings(id) on delete cascade,
  category_id text not null references public.intervention_categories(id) on delete cascade,
  -- subcategory is optional; intervention_subcategories is keyed by (category_id, sub_id) so we store UUID id here
  subcategory_id uuid references public.intervention_subcategories(id) on delete set null,
  relevance text not null default 'related',
  notes_md text,
  created_at timestamptz not null default now(),
  unique(offering_id, category_id, subcategory_id)
);

-- 6) Upload metadata (storage objects are referenced by bucket/path)
create table if not exists public.provider_intervention_uploads (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  uploaded_by uuid references public.profiles(id),
  storage_bucket text not null,
  storage_path text not null,
  file_name text not null,
  mime_type text,
  document_type text not null default 'other',
  visibility text not null default 'provider_only',
  use_for_ai_context boolean not null default false,
  patient_visible boolean not null default false,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.provider_upload_mappings (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  upload_id uuid not null references public.provider_intervention_uploads(id) on delete cascade,
  offering_id uuid references public.provider_offerings(id) on delete cascade,
  ingredient_id uuid references public.provider_ingredients(id) on delete cascade,
  category_id text references public.intervention_categories(id) on delete cascade,
  subcategory_id uuid references public.intervention_subcategories(id) on delete set null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- RLS
-- Providers can CRUD rows for their own partner_id. Admins can CRUD all.
-- -----------------------------------------------------------------------------
alter table public.partner_intervention_profiles enable row level security;
alter table public.provider_modalities enable row level security;
alter table public.provider_offerings enable row level security;
alter table public.provider_ingredients enable row level security;
alter table public.provider_offering_ingredients enable row level security;
alter table public.provider_offering_category_mappings enable row level security;
alter table public.provider_intervention_uploads enable row level security;
alter table public.provider_upload_mappings enable row level security;

-- Helper predicate: current authenticated user's partner_id
-- (matches patterns elsewhere: providers have profiles.partner_id set).

drop policy if exists "partner_intervention_profiles provider own org" on public.partner_intervention_profiles;
create policy "partner_intervention_profiles provider own org"
  on public.partner_intervention_profiles
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

drop policy if exists "provider_modalities provider own org" on public.provider_modalities;
create policy "provider_modalities provider own org"
  on public.provider_modalities
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

drop policy if exists "provider_offerings provider own org" on public.provider_offerings;
create policy "provider_offerings provider own org"
  on public.provider_offerings
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

drop policy if exists "provider_ingredients provider own org" on public.provider_ingredients;
create policy "provider_ingredients provider own org"
  on public.provider_ingredients
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

drop policy if exists "provider_offering_ingredients provider own org" on public.provider_offering_ingredients;
create policy "provider_offering_ingredients provider own org"
  on public.provider_offering_ingredients
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

drop policy if exists "provider_offering_category_mappings provider own org" on public.provider_offering_category_mappings;
create policy "provider_offering_category_mappings provider own org"
  on public.provider_offering_category_mappings
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

drop policy if exists "provider_intervention_uploads provider own org" on public.provider_intervention_uploads;
create policy "provider_intervention_uploads provider own org"
  on public.provider_intervention_uploads
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

drop policy if exists "provider_upload_mappings provider own org" on public.provider_upload_mappings;
create policy "provider_upload_mappings provider own org"
  on public.provider_upload_mappings
  for all
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role in ('provider','admin')
        and p.partner_id = partner_id
    )
  );

-- Ensure every existing partner has a profile row.
insert into public.partner_intervention_profiles (partner_id, provider_type_key)
select p.id, p.provider_type_key
from public.partners p
left join public.partner_intervention_profiles pip on pip.partner_id = p.id
where pip.partner_id is null;

