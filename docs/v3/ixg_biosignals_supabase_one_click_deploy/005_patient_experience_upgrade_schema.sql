-- 005_patient_experience_upgrade_schema.sql
-- Adds patient-facing dashboard layers for BioSignals Companion:
-- Top priorities, immediate action guidance, top interventions, provider configuration,
-- and retest guidance. Preserves existing Optimization Plan workflow.

begin;

create table if not exists provider_configurations (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references providers(id) on delete cascade,
  show_supplements boolean not null default true,
  show_iv_therapy boolean not null default false,
  show_diet boolean not null default true,
  show_exercise boolean not null default true,
  show_wellness boolean not null default true,
  show_emerging_evidence boolean not null default false,
  default_patient_view text not null default 'simple'
    check (default_patient_view in ('simple','provider','advanced')),
  dashboard_message text,
  optimization_plan_cta_label text not null default 'Request a Provider Optimization Plan',
  optimization_plan_cta_help text not null default 'Ask your provider to create a personalized plan based on your full results, history, and goals.',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id)
);

create table if not exists test_priorities (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  priority_rank integer not null check (priority_rank > 0),
  priority_code text not null,
  label text not null,
  description text,
  feels_like text,
  what_to_do_first text[] not null default '{}',
  source_lens_codes text[] not null default '{}',
  source_domain_codes text[] not null default '{}',
  source_pattern_codes text[] not null default '{}',
  source_marker_codes text[] not null default '{}',
  score integer check (score between 0 and 100),
  band_id text,
  created_at timestamptz not null default now(),
  unique (test_id, priority_rank),
  unique (test_id, priority_code)
);

create table if not exists test_action_guidance (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  section text not null check (section in ('start_here','next','discuss_with_provider')),
  action_label text not null,
  action_type text not null check (action_type in ('lifestyle','diet','movement','supplement','iv_therapy','provider_service','monitoring','other')),
  description text,
  evidence_grade text check (evidence_grade in ('A','B','C','strong','moderate','emerging','na')),
  rank integer not null default 100,
  source_priority_code text,
  source_pattern_codes text[] not null default '{}',
  source_marker_codes text[] not null default '{}',
  requires_provider_discussion boolean not null default false,
  education_only boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_test_action_guidance_test_section_rank
  on test_action_guidance (test_id, section, rank);

create table if not exists test_top_interventions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  intervention_code text not null,
  label text not null,
  intervention_type text not null check (intervention_type in ('lifestyle','diet','movement','supplement','iv_therapy','provider_service','monitoring','other')),
  impact_score numeric(10,2) not null default 0,
  marker_count integer not null default 0,
  source_marker_codes text[] not null default '{}',
  source_pattern_codes text[] not null default '{}',
  evidence_grade text check (evidence_grade in ('A','B','C','strong','moderate','emerging','na')),
  rank integer not null default 100,
  display_context text not null default 'patient_dashboard',
  requires_provider_discussion boolean not null default false,
  education_only boolean not null default true,
  created_at timestamptz not null default now(),
  unique (test_id, intervention_code)
);

create table if not exists test_retest_guidance (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references tests(id) on delete cascade,
  recommended_min_weeks integer,
  recommended_max_weeks integer,
  message text not null,
  rationale text,
  cta_label text not null default 'Schedule Retest',
  created_at timestamptz not null default now(),
  unique (test_id)
);

-- Optional: make existing intervention/action tables compatible if they exist.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'intervention_actions'
  ) then
    alter table intervention_actions add column if not exists priority_group text;
    alter table intervention_actions add column if not exists priority_rank integer;
    alter table intervention_actions add column if not exists requires_provider_discussion boolean not null default false;
    alter table intervention_actions add column if not exists education_only boolean not null default true;
  end if;
end $$;

-- Dashboard helper view with one row per test and core patient-facing summaries.
create or replace view v_patient_dashboard_summary as
select
  t.id as test_id,
  t.tenant_id,
  t.subject_id,
  t.provider_id,
  t.config_version,
  t.reference_version,
  t.reported_at,
  t.status,
  coalesce((
    select round(avg(score))::int
    from test_lens_results tlr
    where tlr.test_id = t.id
  ), 0) as overall_score,
  (
    select jsonb_agg(
      jsonb_build_object(
        'rank', tp.priority_rank,
        'code', tp.priority_code,
        'label', tp.label,
        'description', tp.description,
        'feels_like', tp.feels_like,
        'what_to_do_first', tp.what_to_do_first,
        'score', tp.score,
        'band_id', tp.band_id
      )
      order by tp.priority_rank
    )
    from test_priorities tp
    where tp.test_id = t.id
  ) as top_priorities,
  (
    select jsonb_agg(
      jsonb_build_object(
        'section', tag.section,
        'label', tag.action_label,
        'type', tag.action_type,
        'description', tag.description,
        'rank', tag.rank,
        'requires_provider_discussion', tag.requires_provider_discussion
      )
      order by
        case tag.section
          when 'start_here' then 1
          when 'next' then 2
          when 'discuss_with_provider' then 3
          else 4
        end,
        tag.rank
    )
    from test_action_guidance tag
    where tag.test_id = t.id
  ) as action_guidance,
  (
    select jsonb_agg(
      jsonb_build_object(
        'rank', tti.rank,
        'code', tti.intervention_code,
        'label', tti.label,
        'type', tti.intervention_type,
        'impact_score', tti.impact_score,
        'marker_count', tti.marker_count,
        'evidence_grade', tti.evidence_grade,
        'requires_provider_discussion', tti.requires_provider_discussion
      )
      order by tti.rank
    )
    from test_top_interventions tti
    where tti.test_id = t.id
  ) as top_interventions
from tests t;

comment on table test_priorities is
'Patient-facing top biological priorities generated from lens/domain/pattern/marker results. Intended to reduce dashboard complexity.';
comment on table test_action_guidance is
'Patient-facing immediate action guidance organized as Start Here, Next, and Discuss With Provider.';
comment on table test_top_interventions is
'Aggregated, ranked interventions across the patient biology. Used for Top Interventions Across Your Biology.';
comment on table provider_configurations is
'Provider-level action/lens/display toggles controlling what patient users see.';
comment on table test_retest_guidance is
'Patient-facing retest timing guidance generated after results are finalized.';

commit;
