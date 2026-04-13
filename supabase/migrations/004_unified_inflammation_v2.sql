-- Unified Inflammation v2 (combined: former migrations 004–008)
-- Sections in order: schema, seed (tenant_ixg / config 2.0.0), partner_tenant_map,
-- subjects grants for service_role, pipeline DML grants + ingest idempotency index.
--
-- Unified Inflammation v2 — schema (isolated namespace)
-- Generated from docs/v2/001_unified_inflammation_schema.sql
-- See docs/v2/README.md for integration with v1 (public schema).
--
-- SAFETY: All objects are created under schema unified_inflammation so they do NOT
-- collide with public.tests, public.results, public.intervention_categories, or public.signal_patterns.

create extension if not exists pgcrypto;

create schema if not exists unified_inflammation;

begin;

set local search_path to unified_inflammation, public;


do $enum$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'unified_inflammation' and t.typname = 'test_status'
  ) then
    create type test_status as enum ('draft', 'scoring', 'final', 'failed');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'unified_inflammation' and t.typname = 'range_type_enum'
  ) then
    create type range_type_enum as enum ('fold_change', 'ratio_ldha_ldhb');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'unified_inflammation' and t.typname = 'scope_type_enum'
  ) then
    create type scope_type_enum as enum ('domain', 'lens', 'cross_lens');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'unified_inflammation' and t.typname = 'pattern_strength_enum'
  ) then
    create type pattern_strength_enum as enum ('light', 'medium', 'strong');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'unified_inflammation' and t.typname = 'interpretation_tier_enum'
  ) then
    create type interpretation_tier_enum as enum ('education_only');
  end if;
end
$enum$;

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

-- Read access for PostgREST / app (reference config + future v2 result reads)
-- Note: expose schema "unified_inflammation" in Supabase API settings for client access.
grant usage on schema unified_inflammation to authenticated, anon, service_role;
grant select on all tables in schema unified_inflammation to authenticated, anon;
grant select on all tables in schema unified_inflammation to service_role;

alter default privileges in schema unified_inflammation
  grant select on tables to authenticated, anon;
alter default privileges in schema unified_inflammation
  grant select on tables to service_role;

commit;
-- Unified Inflammation v2 — seed (tenant_ixg, config 2.0.0)
-- Generated from docs/v2/002_seed_unified_inflammation_config.sql
-- Prerequisite: schema section above applied

begin;

set local search_path to unified_inflammation, public;

insert into tenants (id, name)
values ('tenant_ixg', 'iXG')
on conflict (id) do update set name = excluded.name;

with cfg as (
  insert into scoring_configs (
    tenant_id,
    config_version,
    is_active,
    interpretation_tier,
    config_json
  )
  values (
    'tenant_ixg',
    '2.0.0',
    true,
    'education_only',
    $json$
    {
      "config_version": "2.0.0",
      "name": "iXG Unified Inflammation Test Config",
      "purpose": "Single configuration file for one unified inflammation test interpreted through multiple lenses.",
      "model_strategy": {
        "test_model": "single_test_multi_lens",
        "backward_compatibility": {
          "legacy_panels_supported": true,
          "legacy_panels": ["APX", "TAI", "WLR"],
          "legacy_panel_alias_mode": "derived_views"
        }
      },
      "compliance": {
        "interpretation_tier_default": "education_only",
        "global_disclaimer_md": "For informational and educational purposes only. Not intended to diagnose, treat, cure, or prevent any disease. Consult a licensed healthcare professional before making medical decisions.",
        "hard_blocks": [
          "diagnosis",
          "disease_labeling",
          "medication_recommendations",
          "supplement_dosing",
          "treatment_plans",
          "guaranteed_outcomes"
        ],
        "required_language_patterns": [
          "commonly studied in relation to",
          "some individuals explore",
          "consider discussing with a licensed professional"
        ],
        "modalities_strong_disclaimer_md": "These options are described for general wellness education only. Appropriateness varies by individual health status, medications, and conditions. Discuss with a licensed clinician before starting new therapies or supplements."
      },
      "range_definitions": {
        "fold_change": {
          "unit_type": "fold_change",
          "reference_range": { "low": 0.0, "high": 1.4 },
          "bands": [
            { "band_id": "fc_in_range", "label": "In Range", "low_inclusive": 0.0, "high_inclusive": 1.4 },
            { "band_id": "fc_mild", "label": "Mild Elevation", "low_exclusive": 1.4, "high_inclusive": 2.0 },
            { "band_id": "fc_moderate", "label": "Moderate Elevation", "low_exclusive": 2.0, "high_inclusive": 4.0 },
            { "band_id": "fc_high", "label": "High Elevation", "low_exclusive": 4.0, "high_inclusive": 999999 }
          ],
          "severity_points": {
            "fc_in_range": 0,
            "fc_mild": 1,
            "fc_moderate": 2,
            "fc_high": 3
          }
        },
        "ratio_ldha_ldhb": {
          "unit_type": "ratio",
          "reference_range": { "low": 0.1, "high": 1.2 },
          "bands": [
            { "band_id": "ratio_in_range", "label": "In Range", "low_inclusive": 0.1, "high_inclusive": 1.2 },
            { "band_id": "ratio_mild", "label": "Mild Shift", "low_exclusive": 1.2, "high_inclusive": 1.4 },
            { "band_id": "ratio_moderate", "label": "Moderate Shift", "low_exclusive": 1.4, "high_inclusive": 1.7 },
            { "band_id": "ratio_high", "label": "High Shift", "low_exclusive": 1.7, "high_inclusive": 999999 }
          ],
          "severity_points": {
            "ratio_in_range": 0,
            "ratio_mild": 1,
            "ratio_moderate": 2,
            "ratio_high": 3
          }
        }
      },
      "score_band_definitions": {
        "normalized_0_100": {
          "min": 0,
          "max": 100,
          "bands": [
            { "band_id": "score_low", "label": "In Range / Low Signal", "low_inclusive": 0, "high_inclusive": 24 },
            { "band_id": "score_mild", "label": "Mild Elevation", "low_inclusive": 25, "high_inclusive": 49 },
            { "band_id": "score_elevated", "label": "Elevated Pattern", "low_inclusive": 50, "high_inclusive": 74 },
            { "band_id": "score_high", "label": "Highly Elevated Pattern", "low_inclusive": 75, "high_inclusive": 100 }
          ]
        }
      }
    }
    $json$::jsonb
  )
  on conflict (tenant_id, config_version) do update
    set is_active = excluded.is_active,
        interpretation_tier = excluded.interpretation_tier,
        config_json = excluded.config_json
  returning tenant_id, config_version
),
deactivate_others as (
  update scoring_configs
  set is_active = false
  where tenant_id = 'tenant_ixg'
    and config_version <> '2.0.0'
)
insert into biomarkers (tenant_id, config_version, marker_code, label, range_type, categories, legacy_panels, metadata)
values
  ('tenant_ixg','2.0.0','IL6','IL-6','fold_change', array['inflammation','immune','metabolic'], array['APX','TAI','WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','TNFA','TNF-alpha','fold_change', array['inflammation','immune','metabolic'], array['APX','TAI','WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','IL1B','IL-1beta','fold_change', array['inflammation','immune'], array['APX','TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','IL10','IL-10','fold_change', array['immune_regulation','inflammation'], array['APX','TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','IL18','IL-18','fold_change', array['inflammation','immune'], array['APX'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','CRP','CRP','fold_change', array['systemic_inflammation'], array['APX','TAI','WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','IL8','IL-8','fold_change', array['immune_activation','inflammation'], array['APX','TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','CD163','CD163','fold_change', array['immune_activation','recovery'], array['APX','TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','TLR4','TLR4','fold_change', array['immune_activation','inflammation'], array['APX'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','HMOX1','HMOX1','fold_change', array['oxidative_stress','metabolic_stress'], array['APX','TAI','WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','LDHA','LDH-A','fold_change', array['energy_metabolism','metabolic_stress'], array['APX','TAI','WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','LDHB','LDH-B','fold_change', array['energy_metabolism','metabolic_stress'], array['APX','TAI','WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','LDHA_LDHB_RATIO','LDHA:LDHB Ratio','ratio_ldha_ldhb', array['metabolic_flexibility'], array['WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','TGFB1','TGF-beta1','fold_change', array['remodeling','inflammation'], array['APX','TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','COL1A1','COL1A1','fold_change', array['tissue_remodeling'], array['APX'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','MMP9','MMP9','fold_change', array['tissue_remodeling','repair'], array['APX'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','TIMP1','TIMP1','fold_change', array['tissue_remodeling','repair'], array['APX'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','NLRP3','NLRP3','fold_change', array['oxidative_stress','immune_activation','inflammation'], array['APX','TAI','WLR'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','COX2','COX-2','fold_change', array['oxidative_stress','inflammation'], array['APX','TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','NOS2','NOS-2','fold_change', array['oxidative_stress','metabolic_stress'], array['APX','TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','MCP1','MCP-1','fold_change', array['immune_activation'], array['TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','IL17','IL-17','fold_change', array['immune_activation','neuroimmune_context'], array['TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','IFNG','IFN-gamma','fold_change', array['immune_activation','neuroimmune_context'], array['TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','CASP1','CASP1','fold_change', array['immune_activation','inflammasome_context'], array['TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','CYCS','CYCS','fold_change', array['oxidative_stress','energy_metabolism'], array['TAI'], '{}'::jsonb),
  ('tenant_ixg','2.0.0','IL1RA','IL-1Ra','fold_change', array['systemic_inflammation'], array['WLR'], '{}'::jsonb)
on conflict (tenant_id, config_version, marker_code) do update
set label = excluded.label,
    range_type = excluded.range_type,
    categories = excluded.categories,
    legacy_panels = excluded.legacy_panels,
    metadata = excluded.metadata;

insert into intervention_categories (tenant_id, config_version, category_code, label, education_only, requires_disclaimer)
values
  ('tenant_ixg','2.0.0','sleep_circadian','Sleep & Circadian', false, false),
  ('tenant_ixg','2.0.0','stress_regulation','Stress Regulation / Autonomic Practices', false, false),
  ('tenant_ixg','2.0.0','nutrition_patterns','Nutrition Patterns', false, false),
  ('tenant_ixg','2.0.0','hydration_electrolytes','Hydration & Electrolytes', false, false),
  ('tenant_ixg','2.0.0','training_movement','Training Load & Movement', false, false),
  ('tenant_ixg','2.0.0','recovery_tissue','Recovery & Tissue Support', false, false),
  ('tenant_ixg','2.0.0','oxidative_balance','Oxidative Balance / Antioxidant Support', true, true),
  ('tenant_ixg','2.0.0','immune_balance','Immune Balance Support', true, true),
  ('tenant_ixg','2.0.0','supplement_education','Supplements & Nutrients', true, true),
  ('tenant_ixg','2.0.0','modalities_services','Modalities & Wellness Services', true, true),
  ('tenant_ixg','2.0.0','partner_services','Partner Services', false, false)
on conflict (tenant_id, config_version, category_code) do update
set label = excluded.label,
    education_only = excluded.education_only,
    requires_disclaimer = excluded.requires_disclaimer;

insert into domains (tenant_id, config_version, domain_code, label, description_md)
values
  ('tenant_ixg','2.0.0','inflammation_core','Inflammation Core','Groups broadly shared inflammatory markers used across current report styles.'),
  ('tenant_ixg','2.0.0','immune_activation','Immune Activation','Captures activation-style immune signaling emphasized most strongly in TAI-style interpretation.'),
  ('tenant_ixg','2.0.0','oxidative_metabolic_stress','Oxidative & Metabolic Stress','Captures oxidative burden, metabolic strain, and recovery inefficiency patterns.'),
  ('tenant_ixg','2.0.0','metabolic_flexibility','Metabolic Flexibility','Reflects energy metabolism and stress-metabolism shift using LDHA:LDHB ratio and related markers.'),
  ('tenant_ixg','2.0.0','systemic_inflammation','Systemic Inflammation','Captures broad inflammatory load emphasized especially in WLR-style reporting.'),
  ('tenant_ixg','2.0.0','adipose_metabolic_inflammation','Adipose-Associated / Metabolic Inflammation','Captures inflammatory signals commonly interpreted in weight-loss resistance and metabolic adaptation contexts.'),
  ('tenant_ixg','2.0.0','mitochondrial_efficiency','Mitochondrial Efficiency','Performance-oriented energy efficiency and demand-adaptation context.'),
  ('tenant_ixg','2.0.0','tissue_remodeling','Tissue Remodeling & Structural Integrity','Performance and recovery context for tissue stress, adaptation, and repair.'),
  ('tenant_ixg','2.0.0','neuroimmune_stress_context','Neuroimmune / Stress Context','Education-only domain for stress-linked neuroimmune signaling and unresolved strain interpretation.')
on conflict (tenant_id, config_version, domain_code) do update
set label = excluded.label,
    description_md = excluded.description_md;

insert into lenses (tenant_id, config_version, lens_code, label, description_md, ui_priority)
values
  ('tenant_ixg','2.0.0','general_inflammation','General Inflammation','Broad view of inflammatory burden, immune activation, and oxidative stress patterns.', 1),
  ('tenant_ixg','2.0.0','athletic_performance','Athletic Performance','Performance and recovery view emphasizing inflammatory control, energy efficiency, tissue remodeling, and oxidative resilience.', 2),
  ('tenant_ixg','2.0.0','weight_loss_metabolic_adaptation','Weight Loss & Metabolic Adaptation','Metabolic lens emphasizing metabolic flexibility, systemic inflammation, adipose-associated inflammation, and oxidative stress.', 3),
  ('tenant_ixg','2.0.0','chronic_stress_unresolved_trauma','Chronic Stress / Unresolved Trauma','Education-only stress-linked lens emphasizing immune activation, neuroimmune context, inflammation, and oxidative burden.', 4)
on conflict (tenant_id, config_version, lens_code) do update
set label = excluded.label,
    description_md = excluded.description_md,
    ui_priority = excluded.ui_priority;

insert into legacy_panel_views (tenant_id, config_version, panel_code, panel_label)
values
  ('tenant_ixg','2.0.0','APX','Athletic Performance & Recovery'),
  ('tenant_ixg','2.0.0','TAI','Trauma & Inflammation'),
  ('tenant_ixg','2.0.0','WLR','Weight Loss Resistance')
on conflict (tenant_id, config_version, panel_code) do update
set panel_label = excluded.panel_label;

insert into domain_modules (tenant_id, config_version, domain_id, module_code, label, range_type, notes_md, primary_category_codes)
select 'tenant_ixg','2.0.0', d.id, x.module_code, x.label, x.range_type::range_type_enum, x.notes_md, x.primary_category_codes
from domains d
join (
  values
    ('inflammation_core','inflammation_core_primary','Core Inflammatory Signaling','fold_change','Groups common inflammatory signaling markers shared across reports.', array['sleep_circadian','nutrition_patterns','stress_regulation','hydration_electrolytes']::text[]),
    ('immune_activation','immune_activation_cluster','Immune Activation Cluster','fold_change','Immune activation markers emphasized in TAI-style interpretation.', array['sleep_circadian','stress_regulation','immune_balance','recovery_tissue']::text[]),
    ('oxidative_metabolic_stress','oxidative_metabolic_cluster','Oxidative & Metabolic Stress','fold_change','Oxidative burden, metabolic strain, and recovery inefficiency indicators.', array['sleep_circadian','stress_regulation','oxidative_balance','nutrition_patterns','recovery_tissue']::text[]),
    ('metabolic_flexibility','metabolic_flexibility_ratio','Metabolic Flexibility','ratio_ldha_ldhb','Primary metabolic flexibility ratio module.', array['nutrition_patterns','training_movement','sleep_circadian','stress_regulation']::text[]),
    ('metabolic_flexibility','energy_metabolism_support','Energy Metabolism Context','fold_change','Supporting energy metabolism markers related to flexibility context.', array['nutrition_patterns','training_movement','recovery_tissue','sleep_circadian']::text[]),
    ('systemic_inflammation','systemic_inflammation_cluster','Systemic Inflammation','fold_change','Broad inflammatory load emphasized in WLR-style reporting.', array['nutrition_patterns','sleep_circadian','stress_regulation']::text[]),
    ('adipose_metabolic_inflammation','adipose_inflammation_cluster','Adipose-Associated Inflammation','fold_change','Inflammatory signals linked to metabolic resistance context.', array['nutrition_patterns','training_movement','sleep_circadian','stress_regulation']::text[]),
    ('mitochondrial_efficiency','mitochondrial_efficiency_cluster','Mitochondrial Efficiency','fold_change','Performance-oriented energy efficiency and demand-adaptation context.', array['training_movement','recovery_tissue','sleep_circadian','nutrition_patterns']::text[]),
    ('tissue_remodeling','tissue_remodeling_cluster','Tissue Remodeling & Structural Integrity','fold_change','Structural integrity, repair, and recovery context.', array['recovery_tissue','training_movement','sleep_circadian','nutrition_patterns']::text[]),
    ('neuroimmune_stress_context','neuroimmune_context_cluster','Stress-Linked Neuroimmune Context','fold_change','Education-only neuroimmune and unresolved strain context.', array['stress_regulation','sleep_circadian','recovery_tissue','immune_balance']::text[])
) as x(domain_code, module_code, label, range_type, notes_md, primary_category_codes)
  on d.tenant_id = 'tenant_ixg'
 and d.config_version = '2.0.0'
 and d.domain_code = x.domain_code
on conflict (tenant_id, config_version, module_code) do update
set label = excluded.label,
    range_type = excluded.range_type,
    notes_md = excluded.notes_md,
    primary_category_codes = excluded.primary_category_codes;

insert into module_biomarkers (module_id, biomarker_id, sort_order)
select m.id, b.id, x.sort_order
from domain_modules m
join (
  values
    ('inflammation_core_primary','IL6',1),
    ('inflammation_core_primary','TNFA',2),
    ('inflammation_core_primary','IL1B',3),
    ('inflammation_core_primary','IL10',4),
    ('inflammation_core_primary','CRP',5),
    ('inflammation_core_primary','TGFB1',6),

    ('immune_activation_cluster','MCP1',1),
    ('immune_activation_cluster','CD163',2),
    ('immune_activation_cluster','IL8',3),
    ('immune_activation_cluster','IL17',4),
    ('immune_activation_cluster','IFNG',5),
    ('immune_activation_cluster','NLRP3',6),
    ('immune_activation_cluster','CASP1',7),

    ('oxidative_metabolic_cluster','HMOX1',1),
    ('oxidative_metabolic_cluster','COX2',2),
    ('oxidative_metabolic_cluster','NOS2',3),
    ('oxidative_metabolic_cluster','LDHA',4),
    ('oxidative_metabolic_cluster','LDHB',5),
    ('oxidative_metabolic_cluster','CYCS',6),
    ('oxidative_metabolic_cluster','NLRP3',7),

    ('metabolic_flexibility_ratio','LDHA_LDHB_RATIO',1),
    ('energy_metabolism_support','LDHA',1),
    ('energy_metabolism_support','LDHB',2),
    ('energy_metabolism_support','HMOX1',3),

    ('systemic_inflammation_cluster','CRP',1),
    ('systemic_inflammation_cluster','IL1RA',2),

    ('adipose_inflammation_cluster','IL6',1),
    ('adipose_inflammation_cluster','TNFA',2),
    ('adipose_inflammation_cluster','NLRP3',3),
    ('adipose_inflammation_cluster','HMOX1',4),

    ('mitochondrial_efficiency_cluster','LDHA',1),
    ('mitochondrial_efficiency_cluster','LDHB',2),
    ('mitochondrial_efficiency_cluster','HMOX1',3),

    ('tissue_remodeling_cluster','TGFB1',1),
    ('tissue_remodeling_cluster','COL1A1',2),
    ('tissue_remodeling_cluster','MMP9',3),
    ('tissue_remodeling_cluster','TIMP1',4),

    ('neuroimmune_context_cluster','IL17',1),
    ('neuroimmune_context_cluster','IFNG',2),
    ('neuroimmune_context_cluster','NLRP3',3),
    ('neuroimmune_context_cluster','CASP1',4),
    ('neuroimmune_context_cluster','IL1B',5)
) as x(module_code, marker_code, sort_order)
  on m.tenant_id = 'tenant_ixg'
 and m.config_version = '2.0.0'
 and m.module_code = x.module_code
join biomarkers b
  on b.tenant_id = 'tenant_ixg'
 and b.config_version = '2.0.0'
 and b.marker_code = x.marker_code
on conflict (module_id, biomarker_id) do update
set sort_order = excluded.sort_order;

insert into lens_domains (lens_id, domain_id, weight, sort_order)
select l.id, d.id, x.weight, x.sort_order
from lenses l
join (
  values
    ('general_inflammation','inflammation_core',0.35,1),
    ('general_inflammation','immune_activation',0.20,2),
    ('general_inflammation','oxidative_metabolic_stress',0.25,3),
    ('general_inflammation','systemic_inflammation',0.20,4),

    ('athletic_performance','inflammation_core',0.20,1),
    ('athletic_performance','mitochondrial_efficiency',0.30,2),
    ('athletic_performance','tissue_remodeling',0.30,3),
    ('athletic_performance','oxidative_metabolic_stress',0.20,4),

    ('weight_loss_metabolic_adaptation','metabolic_flexibility',0.35,1),
    ('weight_loss_metabolic_adaptation','systemic_inflammation',0.20,2),
    ('weight_loss_metabolic_adaptation','adipose_metabolic_inflammation',0.30,3),
    ('weight_loss_metabolic_adaptation','oxidative_metabolic_stress',0.15,4),

    ('chronic_stress_unresolved_trauma','immune_activation',0.30,1),
    ('chronic_stress_unresolved_trauma','neuroimmune_stress_context',0.30,2),
    ('chronic_stress_unresolved_trauma','inflammation_core',0.20,3),
    ('chronic_stress_unresolved_trauma','oxidative_metabolic_stress',0.20,4)
) as x(lens_code, domain_code, weight, sort_order)
  on l.tenant_id = 'tenant_ixg'
 and l.config_version = '2.0.0'
 and l.lens_code = x.lens_code
join domains d
  on d.tenant_id = 'tenant_ixg'
 and d.config_version = '2.0.0'
 and d.domain_code = x.domain_code
on conflict (lens_id, domain_id) do update
set weight = excluded.weight,
    sort_order = excluded.sort_order;

insert into legacy_panel_domains (panel_view_id, domain_id, sort_order)
select p.id, d.id, x.sort_order
from legacy_panel_views p
join (
  values
    ('APX','inflammation_core',1),
    ('APX','mitochondrial_efficiency',2),
    ('APX','tissue_remodeling',3),
    ('APX','oxidative_metabolic_stress',4),

    ('TAI','immune_activation',1),
    ('TAI','inflammation_core',2),
    ('TAI','oxidative_metabolic_stress',3),
    ('TAI','neuroimmune_stress_context',4),

    ('WLR','metabolic_flexibility',1),
    ('WLR','systemic_inflammation',2),
    ('WLR','adipose_metabolic_inflammation',3),
    ('WLR','oxidative_metabolic_stress',4)
) as x(panel_code, domain_code, sort_order)
  on p.tenant_id = 'tenant_ixg'
 and p.config_version = '2.0.0'
 and p.panel_code = x.panel_code
join domains d
  on d.tenant_id = 'tenant_ixg'
 and d.config_version = '2.0.0'
 and d.domain_code = x.domain_code
on conflict (panel_view_id, domain_id) do update
set sort_order = excluded.sort_order;

insert into signal_patterns (
  tenant_id, config_version, pattern_code, pattern_name, scope_type, priority_tier,
  summary_plain, what_it_may_reflect, common_contexts, cta_strength, retest_window,
  ui_priority, suppression_rules, tags, trigger_logic
)
values
  ('tenant_ixg','2.0.0','SP-001','Low Signal / Maintain Foundations','cross_lens','foundational',
   'Your current signal pattern is largely within the reference framework used in this report format.',
   array['no major above-reference clustering','generally stable biology relative to this report style','a maintenance opportunity rather than a correction phase'],
   array['maintenance','foundational'], 'light', '8-12_weeks', 1, array[]::text[], array['maintenance','low_signal'],
   '{"domain_score_rules":[{"all_below":25}],"display":{"max_primary":1}}'::jsonb),

  ('tenant_ixg','2.0.0','SP-203','Stress-Linked Neuroimmune Pattern','lens','important',
   'Your signal pattern suggests a stronger stress-linked immune and inflammatory cluster.',
   array['autonomic strain','persistent stress load','reduced recovery capacity'],
   array['stress_reactivity','recovery_imbalance'], 'strong', '6-8_weeks', 20, array[]::text[], array['stress','neuroimmune'],
   '{"scope_ids":["chronic_stress_unresolved_trauma"],"domain_score_rules":[{"domain":"immune_activation","min_score":50},{"domain":"neuroimmune_stress_context","min_score":25}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-205','High-Strain Trauma/Inflammation Pattern','lens','advanced',
   'This is a stronger clustered TAI-style pattern showing multiple above-reference pathways at once.',
   array['sustained physiological stress','stacked inflammation and immune activation','stronger need for provider-supported review'],
   array['high_strain','provider_review'], 'strong', 'discuss_provider', 25, array[]::text[], array['stress','inflammation','high_strain'],
   '{"scope_ids":["chronic_stress_unresolved_trauma"],"cross_scope_rules":[{"min_domains_at_or_above":2,"one_domain_at_or_above":75}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-305','Weight-Loss Resistance Composite','lens','important',
   'This is the core WLR-style resistance pattern: metabolic flexibility is impaired while inflammatory signals remain elevated.',
   array['fat-loss resistance context','metabolic inefficiency under stress','need for foundational consistency before more intensity'],
   array['weight_loss','metabolic_adaptation'], 'strong', '6-8_weeks', 30, array[]::text[], array['metabolic','weight_loss'],
   '{"scope_ids":["weight_loss_metabolic_adaptation"],"domain_score_rules":[{"domain":"metabolic_flexibility","min_score":50},{"any_of":[{"domain":"adipose_metabolic_inflammation","min_score":50},{"domain":"systemic_inflammation","min_score":50}]}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-401','Recovery Debt Pattern','cross_lens','important',
   'Your combined results suggest that cumulative recovery debt may be affecting multiple biological systems.',
   array['chronic under-recovery','poor sleep consistency','excessive demand relative to restoration'],
   array['recovery','performance','stress'], 'strong', '6-8_weeks', 40, array[]::text[], array['recovery','cross_panel'],
   '{"cross_scope_rules":[{"any_of":[{"domain":"tissue_remodeling","min_score":50},{"domain":"mitochondrial_efficiency","min_score":50}],"and_any_of":[{"domain":"inflammation_core","min_score":25},{"domain":"oxidative_metabolic_stress","min_score":25}]}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-402','Metabolic Inflammation Pattern','cross_lens','important',
   'Your combined results suggest a stronger metabolic-inflammation pattern rather than an isolated signal.',
   array['chronic metabolic strain','inflammatory interference with fat loss and energy regulation','need for broad lifestyle consistency'],
   array['metabolic_inflammation','weight_loss'], 'strong', '6-8_weeks', 45, array[]::text[], array['metabolic','inflammation'],
   '{"cross_scope_rules":[{"all_of":[{"domain":"adipose_metabolic_inflammation","min_score":50},{"domain":"inflammation_core","min_score":50}]}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-403','Oxidative Burden Pattern','cross_lens','important',
   'Oxidative stress-related pathways appear to be a meaningful contributor across your results.',
   array['high cumulative strain','poor recovery quality','environmental and behavioral stressors'],
   array['oxidative_stress','recovery'], 'medium', '8-12_weeks', 50, array[]::text[], array['oxidative','cross_panel'],
   '{"cross_scope_rules":[{"domain":"oxidative_metabolic_stress","min_score":50}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-404','Stress-Reactivity Pattern','cross_lens','important',
   'Your results suggest that stress-regulation and autonomic balance may be a major leverage point.',
   array['persistent physiological stress signaling','reduced resilience capacity','disrupted recovery cycles'],
   array['stress','autonomic'], 'strong', '6-8_weeks', 55, array[]::text[], array['stress','autonomic'],
   '{"cross_scope_rules":[{"all_of":[{"domain":"immune_activation","min_score":50},{"domain":"inflammation_core","min_score":25}]}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-405','Plateau Risk Pattern','cross_lens','important',
   'This combined pattern may reflect a biology state associated with plateaued progress despite effort.',
   array['difficulty adapting to nutrition or exercise efforts','energy inefficiency under load','mismatch between output and restoration'],
   array['plateau','metabolic','performance'], 'strong', '8-12_weeks', 60, array[]::text[], array['plateau','adaptation'],
   '{"cross_scope_rules":[{"all_of":[{"domain":"metabolic_flexibility","min_score":50},{"any_of":[{"domain":"mitochondrial_efficiency","min_score":50},{"domain":"oxidative_metabolic_stress","min_score":50}]}]}]}'::jsonb),

  ('tenant_ixg','2.0.0','SP-406','High-Load / High-Demand Pattern','lens','important',
   'Your biology may be under higher physical or performance demand without yet showing equally broad inflammatory spillover.',
   array['high training demand','adaptation pressure','opportunity to recover proactively before load accumulates'],
   array['performance','training_load'], 'medium', '8-12_weeks', 65, array[]::text[], array['performance','load'],
   '{"scope_ids":["athletic_performance"],"cross_scope_rules":[{"all_of":[{"any_of":[{"domain":"tissue_remodeling","min_score":50},{"domain":"mitochondrial_efficiency","min_score":50}],"max_domain":"inflammation_core","max_score":49}]}]}'::jsonb)
on conflict (tenant_id, config_version, pattern_code) do update
set pattern_name = excluded.pattern_name,
    scope_type = excluded.scope_type,
    priority_tier = excluded.priority_tier,
    summary_plain = excluded.summary_plain,
    what_it_may_reflect = excluded.what_it_may_reflect,
    common_contexts = excluded.common_contexts,
    cta_strength = excluded.cta_strength,
    retest_window = excluded.retest_window,
    ui_priority = excluded.ui_priority,
    suppression_rules = excluded.suppression_rules,
    tags = excluded.tags,
    trigger_logic = excluded.trigger_logic;

insert into pattern_categories (pattern_id, category_id, rank_order, relationship_type)
select p.id, c.id, x.rank_order, x.relationship_type
from signal_patterns p
join (
  values
    ('SP-001','sleep_circadian',1,'primary'),
    ('SP-001','training_movement',2,'primary'),
    ('SP-001','nutrition_patterns',3,'secondary'),

    ('SP-203','sleep_circadian',1,'primary'),
    ('SP-203','stress_regulation',2,'primary'),
    ('SP-203','nutrition_patterns',3,'secondary'),
    ('SP-203','recovery_tissue',4,'secondary'),
    ('SP-203','immune_balance',5,'secondary'),

    ('SP-205','sleep_circadian',1,'primary'),
    ('SP-205','stress_regulation',2,'primary'),
    ('SP-205','nutrition_patterns',3,'primary'),
    ('SP-205','recovery_tissue',4,'primary'),
    ('SP-205','hydration_electrolytes',5,'secondary'),
    ('SP-205','modalities_services',6,'education_only'),
    ('SP-205','supplement_education',7,'education_only'),

    ('SP-305','nutrition_patterns',1,'primary'),
    ('SP-305','training_movement',2,'primary'),
    ('SP-305','sleep_circadian',3,'primary'),
    ('SP-305','stress_regulation',4,'primary'),
    ('SP-305','hydration_electrolytes',5,'secondary'),
    ('SP-305','recovery_tissue',6,'secondary'),

    ('SP-401','sleep_circadian',1,'primary'),
    ('SP-401','recovery_tissue',2,'primary'),
    ('SP-401','stress_regulation',3,'primary'),
    ('SP-401','hydration_electrolytes',4,'primary'),

    ('SP-402','nutrition_patterns',1,'primary'),
    ('SP-402','sleep_circadian',2,'primary'),
    ('SP-402','stress_regulation',3,'primary'),
    ('SP-402','training_movement',4,'primary'),

    ('SP-403','sleep_circadian',1,'primary'),
    ('SP-403','stress_regulation',2,'primary'),
    ('SP-403','oxidative_balance',3,'primary'),
    ('SP-403','nutrition_patterns',4,'secondary'),
    ('SP-403','recovery_tissue',5,'secondary'),

    ('SP-404','stress_regulation',1,'primary'),
    ('SP-404','sleep_circadian',2,'primary'),
    ('SP-404','nutrition_patterns',3,'secondary'),
    ('SP-404','recovery_tissue',4,'secondary'),

    ('SP-405','nutrition_patterns',1,'primary'),
    ('SP-405','training_movement',2,'primary'),
    ('SP-405','sleep_circadian',3,'primary'),
    ('SP-405','recovery_tissue',4,'primary'),

    ('SP-406','recovery_tissue',1,'primary'),
    ('SP-406','training_movement',2,'primary'),
    ('SP-406','hydration_electrolytes',3,'primary'),
    ('SP-406','sleep_circadian',4,'primary')
) as x(pattern_code, category_code, rank_order, relationship_type)
  on p.tenant_id = 'tenant_ixg'
 and p.config_version = '2.0.0'
 and p.pattern_code = x.pattern_code
join intervention_categories c
  on c.tenant_id = 'tenant_ixg'
 and c.config_version = '2.0.0'
 and c.category_code = x.category_code
on conflict (pattern_id, category_id, relationship_type) do update
set rank_order = excluded.rank_order;


commit;
-- Optional bridge: map white-label partners (v1) to unified inflammation tenants (v2).
-- Runs after schema + seed sections above. Adjust seed row if your partner id differs from demo.

begin;

create table if not exists public.partner_tenant_map (
  partner_id uuid not null references public.partners (id) on delete cascade,
  tenant_id text not null references unified_inflammation.tenants (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (partner_id)
);

create index if not exists idx_partner_tenant_map_tenant on public.partner_tenant_map (tenant_id);

comment on table public.partner_tenant_map is
  'Maps public.partners to unified_inflammation.tenants for v1/v2 coexistence.';

-- Example: link demo partner to tenant_ixg (uncomment and set partner UUID after seeding partners)
-- insert into public.partner_tenant_map (partner_id, tenant_id)
-- select id, 'tenant_ixg' from public.partners where slug = 'demo' limit 1
-- on conflict (partner_id) do update set tenant_id = excluded.tenant_id;

alter table public.partner_tenant_map enable row level security;

-- Admins of a partner can read the mapping for their org (adjust if you use service role only)
drop policy if exists "partner_tenant_map admin select" on public.partner_tenant_map;
create policy "partner_tenant_map admin select"
  on public.partner_tenant_map for select to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
        and p.partner_id = partner_tenant_map.partner_id
    )
  );

commit;
-- Allow server-side subject sync (service role) for unified_inflammation.subjects.
-- Initial schema grants only SELECT on v2 tables; upserts require INSERT/UPDATE on subjects.

begin;

grant insert, update on unified_inflammation.subjects to service_role;

comment on table unified_inflammation.subjects is
  'Patient identity in v2: external_subject_ref = auth.users.id::text; tenant_id from partner_tenant_map.';

commit;
-- Phase B: server-side ingest/scoring uses service_role on unified_inflammation.* (not exposed to anon).

begin;

grant insert, update, delete on all tables in schema unified_inflammation to service_role;

alter default privileges in schema unified_inflammation
  grant insert, update, delete on tables to service_role;

-- Idempotent ingest: one v2 test per v1 panel_results row
create unique index if not exists ux_tests_v1_panel_result_id
  on unified_inflammation.tests ((metadata ->> 'v1_panel_result_id'))
  where coalesce(metadata ->> 'v1_panel_result_id', '') <> '';

commit;
