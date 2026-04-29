-- Patient experience layer (docs/v3 Make the App Better for Patients)
-- Priorities, 30-day guidance, top interventions, retest messaging + per-partner modality toggles.

-- ---------------------------------------------------------------------------
-- unified_inflammation: derived rows per finalized test
-- ---------------------------------------------------------------------------

create table if not exists unified_inflammation.test_priorities (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references unified_inflammation.tests (id) on delete cascade,
  priority_rank int not null check (priority_rank >= 1 and priority_rank <= 3),
  priority_code text not null,
  label text not null,
  description text,
  feels_like text,
  created_at timestamptz not null default now(),
  unique (test_id, priority_rank),
  unique (test_id, priority_code)
);

create index if not exists idx_test_priorities_test on unified_inflammation.test_priorities (test_id);

create table if not exists unified_inflammation.test_action_guidance (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references unified_inflammation.tests (id) on delete cascade,
  section text not null check (section in ('start', 'next', 'provider')),
  action_label text not null,
  action_type text not null check (action_type in ('lifestyle', 'diet', 'supplement', 'iv', 'exercise', 'wellness')),
  rank int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_test_action_guidance_test on unified_inflammation.test_action_guidance (test_id);

create table if not exists unified_inflammation.test_top_interventions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references unified_inflammation.tests (id) on delete cascade,
  intervention_code text not null,
  label text not null,
  impact_score numeric,
  marker_count int not null default 0,
  rank int not null,
  created_at timestamptz not null default now(),
  unique (test_id, rank),
  unique (test_id, intervention_code)
);

create index if not exists idx_test_top_interventions_test on unified_inflammation.test_top_interventions (test_id);

create table if not exists unified_inflammation.test_retest_guidance (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references unified_inflammation.tests (id) on delete cascade,
  recommended_weeks int not null default 7,
  message text not null,
  created_at timestamptz not null default now(),
  unique (test_id)
);

-- ---------------------------------------------------------------------------
-- public: provider-facing modality filters (education layer)
-- ---------------------------------------------------------------------------

create table if not exists public.provider_configurations (
  partner_id uuid primary key references public.partners (id) on delete cascade,
  show_supplements boolean not null default true,
  show_iv_therapy boolean not null default false,
  show_diet boolean not null default true,
  show_exercise boolean not null default true,
  show_wellness boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.provider_configurations is
  'Per-partner toggles for patient-facing education (supplements, IV, diet, etc.). Missing row = all defaults in app.';

-- ---------------------------------------------------------------------------
-- RLS: unified_inflammation child tables (same pattern as test_domain_results)
-- ---------------------------------------------------------------------------

alter table unified_inflammation.test_priorities enable row level security;
alter table unified_inflammation.test_action_guidance enable row level security;
alter table unified_inflammation.test_top_interventions enable row level security;
alter table unified_inflammation.test_retest_guidance enable row level security;

drop policy if exists "ui_test_priorities_select_own" on unified_inflammation.test_priorities;
create policy "ui_test_priorities_select_own"
  on unified_inflammation.test_priorities for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_action_guidance_select_own" on unified_inflammation.test_action_guidance;
create policy "ui_test_action_guidance_select_own"
  on unified_inflammation.test_action_guidance for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_action_guidance.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_top_interventions_select_own" on unified_inflammation.test_top_interventions;
create policy "ui_test_top_interventions_select_own"
  on unified_inflammation.test_top_interventions for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_top_interventions.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_retest_guidance_select_own" on unified_inflammation.test_retest_guidance;
create policy "ui_test_retest_guidance_select_own"
  on unified_inflammation.test_retest_guidance for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_retest_guidance.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

alter table public.provider_configurations enable row level security;

drop policy if exists "provider_config_select_partner_members" on public.provider_configurations;
create policy "provider_config_select_partner_members"
  on public.provider_configurations for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.partner_id is not null
        and p.partner_id = provider_configurations.partner_id
    )
  );

drop policy if exists "provider_config_admin_all" on public.provider_configurations;
create policy "provider_config_admin_all"
  on public.provider_configurations for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

grant select on public.provider_configurations to authenticated;
