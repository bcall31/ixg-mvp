-- 001_unified_inflammation_schema.sql
-- Initial schema for iXG unified inflammation model
-- Targets PostgreSQL / Supabase

begin;

create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'test_status') then
    create type test_status as enum ('draft', 'scoring', 'final', 'failed');
  end if;

  if not exists (select 1 from pg_type where typname = 'range_type_enum') then
    create type range_type_enum as enum ('fold_change', 'ratio_ldha_ldhb');
  end if;

  if not exists (select 1 from pg_type where typname = 'scope_type_enum') then
    create type scope_type_enum as enum ('domain', 'lens', 'cross_lens');
  end if;

  if not exists (select 1 from pg_type where typname = 'pattern_strength_enum') then
    create type pattern_strength_enum as enum ('light', 'medium', 'strong');
  end if;

  if not exists (select 1 from pg_type where typname = 'interpretation_tier_enum') then
    create type interpretation_tier_enum as enum ('education_only');
  end if;
end $$;

create table if not exists tenants (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists providers (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  external_provider_ref text,
  name text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists subjects (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  external_subject_ref text not null,
  provider_id uuid references providers(id) on delete set null,
  demographics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, external_subject_ref)
);

create table if not exists scoring_configs (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  is_active boolean not null default false,
  interpretation_tier interpretation_tier_enum not null default 'education_only',
  config_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, config_version)
);

create unique index if not exists ux_scoring_configs_active
  on scoring_configs (tenant_id)
  where is_active = true;

create table if not exists biomarkers (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  marker_code text not null,
  label text not null,
  range_type range_type_enum not null,
  categories text[] not null default '{}',
  legacy_panels text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, config_version, marker_code)
);

create table if not exists domains (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  domain_code text not null,
  label text not null,
  description_md text,
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, config_version, domain_code)
);

create table if not exists lenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  lens_code text not null,
  label text not null,
  description_md text,
  ui_priority integer not null default 100,
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, config_version, lens_code)
);

create table if not exists intervention_categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  category_code text not null,
  label text not null,
  education_only boolean not null default false,
  requires_disclaimer boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, config_version, category_code)
);

create table if not exists intervention_subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references intervention_categories(id) on delete cascade,
  sub_code text not null,
  label text not null,
  sort_order integer not null default 100,
  unique (category_id, sub_code)
);

create table if not exists signal_patterns (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  pattern_code text not null,
  pattern_name text not null,
  scope_type scope_type_enum not null,
  priority_tier text not null,
  summary_plain text not null,
  what_it_may_reflect text[] not null default '{}',
  common_contexts text[] not null default '{}',
  cta_strength pattern_strength_enum not null,
  retest_window text,
  ui_priority integer not null default 100,
  suppression_rules text[] not null default '{}',
  tags text[] not null default '{}',
  trigger_logic jsonb not null default '{}'::jsonb,
  unique (tenant_id, config_version, pattern_code)
);

create table if not exists domain_modules (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  domain_id uuid not null references domains(id) on delete cascade,
  module_code text not null,
  label text not null,
  range_type range_type_enum not null,
  notes_md text,
  primary_category_codes text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, config_version, module_code)
);

create table if not exists module_biomarkers (
  module_id uuid not null references domain_modules(id) on delete cascade,
  biomarker_id uuid not null references biomarkers(id) on delete cascade,
  sort_order integer not null default 100,
  primary key (module_id, biomarker_id)
);

create table if not exists lens_domains (
  lens_id uuid not null references lenses(id) on delete cascade,
  domain_id uuid not null references domains(id) on delete cascade,
  weight numeric(8,4) not null default 1.0,
  sort_order integer not null default 100,
  primary key (lens_id, domain_id)
);

create table if not exists legacy_panel_views (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  config_version text not null,
  panel_code text not null,
  panel_label text not null,
  metadata jsonb not null default '{}'::jsonb,
  unique (tenant_id, config_version, panel_code)
);

create table if not exists legacy_panel_domains (
  panel_view_id uuid not null references legacy_panel_views(id) on delete cascade,
  domain_id uuid not null references domains(id) on delete cascade,
  sort_order integer not null default 100,
  primary key (panel_view_id, domain_id)
);

create table if not exists pattern_categories (
  pattern_id uuid not null references signal_patterns(id) on delete cascade,
  category_id uuid not null references intervention_categories(id) on delete cascade,
  rank_order integer not null default 100,
  relationship_type text not null check (relationship_type in ('primary', 'secondary', 'education_only')),
  primary key (pattern_id, category_id, relationship_type)
);

create table if not exists tests (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  provider_id uuid references providers(id) on delete set null,
  config_version text not null,
  source_report_type text not null default 'combined',
  collected_at timestamptz not null,
  reported_at timestamptz not null,
  status test_status not null default 'draft',
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_tests_subject_reported_at
  on tests (subject_id, reported_at desc);

create table if not exists test_marker_values (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  marker_code text not null,
  value numeric(18,6) not null,
  raw_unit text,
  normalized_unit_type range_type_enum not null,
  metadata jsonb not null default '{}'::jsonb,
  unique (test_id, marker_code)
);

create table if not exists test_marker_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  marker_code text not null,
  value numeric(18,6) not null,
  range_type range_type_enum not null,
  range_band_id text not null,
  severity_points integer not null check (severity_points between 0 and 3),
  in_reference_range boolean not null,
  unique (test_id, marker_code)
);

create table if not exists test_module_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  module_code text not null,
  domain_code text not null,
  score integer not null check (score between 0 and 100),
  band_id text not null,
  contributing_marker_codes text[] not null default '{}',
  unique (test_id, module_code)
);

create table if not exists test_domain_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  domain_code text not null,
  score integer not null check (score between 0 and 100),
  band_id text not null,
  label text not null,
  module_codes text[] not null default '{}',
  marker_codes text[] not null default '{}',
  triggered_marker_codes text[] not null default '{}',
  recommended_category_codes text[] not null default '{}',
  unique (test_id, domain_code)
);

create table if not exists test_lens_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  lens_code text not null,
  score integer not null check (score between 0 and 100),
  band_id text not null,
  summary_plain text not null,
  included_domain_codes text[] not null default '{}',
  recommended_category_codes text[] not null default '{}',
  primary_pattern_codes text[] not null default '{}',
  secondary_pattern_codes text[] not null default '{}',
  supporting_pattern_codes text[] not null default '{}',
  unique (test_id, lens_code)
);

create table if not exists test_pattern_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  pattern_code text not null,
  pattern_name text not null,
  scope_type scope_type_enum not null,
  triggered boolean not null default true,
  strength pattern_strength_enum not null,
  summary_plain text not null,
  what_it_may_reflect text[] not null default '{}',
  recommended_category_codes text[] not null default '{}',
  retest_window text,
  unique (test_id, pattern_code)
);

create table if not exists test_intervention_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  category_code text not null,
  relationship_type text not null check (relationship_type in ('primary', 'secondary', 'education_only')),
  priority_rank integer,
  reason text,
  unique (test_id, category_code, relationship_type)
);

create table if not exists test_legacy_panel_results (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  panel_code text not null,
  panel_label text not null,
  score integer not null check (score between 0 and 100),
  band_id text not null,
  unique (test_id, panel_code)
);

create table if not exists test_legacy_panel_module_results (
  id uuid primary key default gen_random_uuid(),
  legacy_panel_result_id uuid not null references test_legacy_panel_results(id) on delete cascade,
  module_code text not null,
  score integer not null check (score between 0 and 100),
  band_id text not null,
  unique (legacy_panel_result_id, module_code)
);

create table if not exists subject_trend_snapshots (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  latest_test_id uuid not null references tests(id) on delete cascade,
  trend_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (subject_id, latest_test_id)
);

create or replace view v_test_result_summary as
select
  t.id as test_id,
  t.tenant_id,
  t.subject_id,
  t.provider_id,
  t.config_version,
  t.source_report_type,
  t.collected_at,
  t.reported_at,
  t.status,
  coalesce((
    select round(avg(score))::int
    from test_lens_results tlr
    where tlr.test_id = t.id
  ), 0) as overall_score
from tests t;

create or replace view v_subject_latest_test as
select distinct on (subject_id)
  subject_id,
  id as test_id,
  reported_at
from tests
order by subject_id, reported_at desc;

commit;
