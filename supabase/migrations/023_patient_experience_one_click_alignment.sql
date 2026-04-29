-- Align with docs/v3/ixg_biosignals_supabase_one_click_deploy (005–007):
-- extra columns, section/action enums, v_patient_dashboard_summary, get_patient_dashboard_payload,
-- scoring config patient_experience JSON, seed provider_configurations for existing partners.
-- Notes:
-- * Patient experience tables stay in schema unified_inflammation (not unqualified public).
-- * public.provider_configurations uses partner_id to public.partners (app model); one-click used
--   unified_inflammation.providers; RPC joins config via the patient profile partner_id.

begin;

-- ---------------------------------------------------------------------------
-- 1) Expand test_priorities
-- ---------------------------------------------------------------------------
alter table unified_inflammation.test_priorities
  add column if not exists what_to_do_first text[] not null default '{}',
  add column if not exists source_lens_codes text[] not null default '{}',
  add column if not exists source_domain_codes text[] not null default '{}',
  add column if not exists source_pattern_codes text[] not null default '{}',
  add column if not exists source_marker_codes text[] not null default '{}',
  add column if not exists score integer,
  add column if not exists band_id text;

alter table unified_inflammation.test_priorities drop constraint if exists test_priorities_priority_rank_check;
alter table unified_inflammation.test_priorities
  add constraint test_priorities_priority_rank_check
  check (priority_rank > 0 and priority_rank <= 5);

-- ---------------------------------------------------------------------------
-- 2) test_action_guidance: migrate section labels + widen types + extra columns
-- ---------------------------------------------------------------------------
update unified_inflammation.test_action_guidance
set section = case section
  when 'start' then 'start_here'
  when 'provider' then 'discuss_with_provider'
  else section
end
where section in ('start', 'provider');

update unified_inflammation.test_action_guidance
set action_type = case action_type
  when 'iv' then 'iv_therapy'
  else action_type
end
where action_type = 'iv';

do $drop_action_checks$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'unified_inflammation'
      and t.relname = 'test_action_guidance'
      and c.contype = 'c'
  loop
    execute format('alter table unified_inflammation.test_action_guidance drop constraint %I', r.conname);
  end loop;
end
$drop_action_checks$;

alter table unified_inflammation.test_action_guidance
  add constraint test_action_guidance_section_check
  check (section in ('start_here', 'next', 'discuss_with_provider'));

alter table unified_inflammation.test_action_guidance
  add constraint test_action_guidance_action_type_check
  check (
    action_type in (
      'lifestyle', 'diet', 'movement', 'supplement', 'iv_therapy', 'exercise', 'wellness',
      'provider_service', 'monitoring', 'other'
    )
  );

alter table unified_inflammation.test_action_guidance
  add column if not exists description text,
  add column if not exists evidence_grade text,
  add column if not exists source_priority_code text,
  add column if not exists source_pattern_codes text[] not null default '{}',
  add column if not exists source_marker_codes text[] not null default '{}',
  add column if not exists requires_provider_discussion boolean not null default false,
  add column if not exists education_only boolean not null default true;

-- ---------------------------------------------------------------------------
-- 3) test_top_interventions: one-click columns
-- ---------------------------------------------------------------------------
alter table unified_inflammation.test_top_interventions
  add column if not exists intervention_type text not null default 'other',
  add column if not exists source_marker_codes text[] not null default '{}',
  add column if not exists source_pattern_codes text[] not null default '{}',
  add column if not exists evidence_grade text,
  add column if not exists display_context text not null default 'patient_dashboard',
  add column if not exists requires_provider_discussion boolean not null default false,
  add column if not exists education_only boolean not null default true;

do $drop_top_checks$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'unified_inflammation'
      and t.relname = 'test_top_interventions'
      and c.contype = 'c'
  loop
    execute format('alter table unified_inflammation.test_top_interventions drop constraint %I', r.conname);
  end loop;
end
$drop_top_checks$;

alter table unified_inflammation.test_top_interventions
  add constraint test_top_interventions_intervention_type_check
  check (
    intervention_type in (
      'lifestyle', 'diet', 'movement', 'supplement', 'iv_therapy', 'provider_service', 'monitoring', 'other'
    )
  );

alter table unified_inflammation.test_top_interventions drop constraint if exists test_top_interventions_test_id_rank_key;
alter table unified_inflammation.test_top_interventions
  add constraint test_top_interventions_test_id_rank_key unique (test_id, rank);

-- ---------------------------------------------------------------------------
-- 4) test_retest_guidance: min/max weeks + CTA (keep recommended_weeks for app compat)
-- ---------------------------------------------------------------------------
alter table unified_inflammation.test_retest_guidance
  add column if not exists recommended_min_weeks integer,
  add column if not exists recommended_max_weeks integer,
  add column if not exists rationale text,
  add column if not exists cta_label text not null default 'Schedule retest';

update unified_inflammation.test_retest_guidance
set
  recommended_min_weeks = coalesce(recommended_min_weeks, 6),
  recommended_max_weeks = coalesce(recommended_max_weeks, 8)
where recommended_min_weeks is null or recommended_max_weeks is null;

-- ---------------------------------------------------------------------------
-- 5) public.provider_configurations — one-click fields (still keyed by partner_id)
-- ---------------------------------------------------------------------------
alter table public.provider_configurations
  add column if not exists show_emerging_evidence boolean not null default false,
  add column if not exists default_patient_view text not null default 'simple'
    check (default_patient_view in ('simple', 'provider', 'advanced')),
  add column if not exists dashboard_message text,
  add column if not exists optimization_plan_cta_label text not null default 'Request a Provider Optimization Plan',
  add column if not exists optimization_plan_cta_help text not null default
    'Ask your provider to create a personalized plan based on your full results, history, and goals.',
  add column if not exists metadata jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- 6) Optional intervention_actions columns (public MVP)
-- ---------------------------------------------------------------------------
do $ia$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'intervention_actions'
  ) then
    alter table public.intervention_actions add column if not exists priority_group text;
    alter table public.intervention_actions add column if not exists priority_rank integer;
    alter table public.intervention_actions add column if not exists requires_provider_discussion boolean not null default false;
    alter table public.intervention_actions add column if not exists education_only boolean not null default true;
  end if;
end
$ia$;

-- ---------------------------------------------------------------------------
-- 7) View: v_patient_dashboard_summary
-- ---------------------------------------------------------------------------
create or replace view unified_inflammation.v_patient_dashboard_summary as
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
    select round(avg(tlr.score))::int
    from unified_inflammation.test_lens_results tlr
    where tlr.test_id = t.id
  ), 0) as overall_score,
  (
    select jsonb_agg(elem)
    from (
      select jsonb_build_object(
        'rank', tp.priority_rank,
        'code', tp.priority_code,
        'label', tp.label,
        'description', tp.description,
        'feels_like', tp.feels_like,
        'what_to_do_first', tp.what_to_do_first,
        'score', tp.score,
        'band_id', tp.band_id
      ) as elem
      from unified_inflammation.test_priorities tp
      where tp.test_id = t.id
      order by tp.priority_rank
    ) priority_rows
  ) as top_priorities,
  (
    select jsonb_agg(elem)
    from (
      select jsonb_build_object(
        'section', tag.section,
        'label', tag.action_label,
        'type', tag.action_type,
        'description', tag.description,
        'rank', tag.rank,
        'requires_provider_discussion', tag.requires_provider_discussion
      ) as elem
      from unified_inflammation.test_action_guidance tag
      where tag.test_id = t.id
      order by
        case tag.section
          when 'start_here' then 1
          when 'next' then 2
          when 'discuss_with_provider' then 3
          else 4
        end,
        tag.rank
    ) guidance_rows
  ) as action_guidance,
  (
    select jsonb_agg(elem)
    from (
      select jsonb_build_object(
        'rank', tti.rank,
        'code', tti.intervention_code,
        'label', tti.label,
        'type', tti.intervention_type,
        'impact_score', tti.impact_score,
        'marker_count', tti.marker_count,
        'evidence_grade', tti.evidence_grade,
        'requires_provider_discussion', tti.requires_provider_discussion
      ) as elem
      from unified_inflammation.test_top_interventions tti
      where tti.test_id = t.id
      order by tti.rank
    ) intervention_rows
  ) as top_interventions
from unified_inflammation.tests t;

comment on view unified_inflammation.v_patient_dashboard_summary is
  'One row per test with JSON aggregates for patient dashboard (one-click deploy parity). Prefer get_patient_dashboard_payload or service role over broad authenticated SELECT.';

-- ---------------------------------------------------------------------------
-- 8) RPC: get_patient_dashboard_payload — SECURITY INVOKER + ownership check
-- ---------------------------------------------------------------------------
create or replace function unified_inflammation.get_patient_dashboard_payload(p_test_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = unified_inflammation, public
as $fn$
declare
  v_partner_id uuid;
  v_payload jsonb;
begin
  if auth.uid() is null then
    return null;
  end if;

  if not exists (
    select 1
    from unified_inflammation.tests t
    join unified_inflammation.subjects s on s.id = t.subject_id
    where t.id = p_test_id
      and s.external_subject_ref = (auth.uid())::text
      and s.tenant_id = public.unified_inflammation_tenant_id()
  ) then
    return null;
  end if;

  select p.partner_id into v_partner_id
  from public.profiles p
  where p.id = auth.uid();

  select jsonb_build_object(
    'test_id', t.id,
    'tenant_id', t.tenant_id,
    'subject_id', t.subject_id,
    'provider_id', t.provider_id,
    'config_version', t.config_version,
    'reference_version', t.reference_version,
    'reported_at', t.reported_at,
    'status', t.status,
    'overall_score', coalesce((
      select round(avg(tlr.score))::int
      from unified_inflammation.test_lens_results tlr
      where tlr.test_id = t.id
    ), 0),
    'top_priorities', coalesce((
      select jsonb_agg(elem)
      from (
        select jsonb_build_object(
          'rank', tp.priority_rank,
          'code', tp.priority_code,
          'label', tp.label,
          'description', tp.description,
          'feels_like', tp.feels_like,
          'what_to_do_first', tp.what_to_do_first,
          'score', tp.score,
          'band_id', tp.band_id,
          'source_lens_codes', tp.source_lens_codes,
          'source_pattern_codes', tp.source_pattern_codes,
          'source_marker_codes', tp.source_marker_codes
        ) as elem
        from unified_inflammation.test_priorities tp
        where tp.test_id = t.id
        order by tp.priority_rank
      ) priority_rows
    ), '[]'::jsonb),
    'what_you_can_do_next_30_days', coalesce((
      select jsonb_object_agg(section, actions)
      from (
        select
          sec.section,
          coalesce((
            select jsonb_agg(elem)
            from (
              select jsonb_build_object(
                'label', tag.action_label,
                'type', tag.action_type,
                'description', tag.description,
                'evidence_grade', tag.evidence_grade,
                'rank', tag.rank,
                'requires_provider_discussion', tag.requires_provider_discussion,
                'education_only', tag.education_only
              ) as elem
              from unified_inflammation.test_action_guidance tag
              where tag.test_id = t.id
                and tag.section = sec.section
              order by tag.rank
            ) action_rows
          ), '[]'::jsonb) as actions
        from (
          select distinct section
          from unified_inflammation.test_action_guidance
          where test_id = t.id
        ) sec
      ) s
    ), '{}'::jsonb),
    'top_interventions', coalesce((
      select jsonb_agg(elem)
      from (
        select jsonb_build_object(
          'rank', tti.rank,
          'code', tti.intervention_code,
          'label', tti.label,
          'type', tti.intervention_type,
          'impact_score', tti.impact_score,
          'marker_count', tti.marker_count,
          'source_marker_codes', tti.source_marker_codes,
          'evidence_grade', tti.evidence_grade,
          'requires_provider_discussion', tti.requires_provider_discussion,
          'education_only', tti.education_only
        ) as elem
        from unified_inflammation.test_top_interventions tti
        where tti.test_id = t.id
        order by tti.rank
      ) intervention_rows
    ), '[]'::jsonb),
    'retest_guidance', (
      select jsonb_build_object(
        'recommended_weeks', trg.recommended_weeks,
        'recommended_min_weeks', trg.recommended_min_weeks,
        'recommended_max_weeks', trg.recommended_max_weeks,
        'message', trg.message,
        'rationale', trg.rationale,
        'cta_label', trg.cta_label
      )
      from unified_inflammation.test_retest_guidance trg
      where trg.test_id = t.id
    ),
    'provider_configuration', (
      select jsonb_build_object(
        'show_supplements', pc.show_supplements,
        'show_iv_therapy', pc.show_iv_therapy,
        'show_diet', pc.show_diet,
        'show_exercise', pc.show_exercise,
        'show_wellness', pc.show_wellness,
        'show_emerging_evidence', pc.show_emerging_evidence,
        'default_patient_view', pc.default_patient_view,
        'dashboard_message', pc.dashboard_message,
        'optimization_plan_cta_label', pc.optimization_plan_cta_label,
        'optimization_plan_cta_help', pc.optimization_plan_cta_help
      )
      from public.provider_configurations pc
      where v_partner_id is not null
        and pc.partner_id = v_partner_id
    )
  )
  into v_payload
  from unified_inflammation.tests t
  where t.id = p_test_id;

  return v_payload;
end;
$fn$;

comment on function unified_inflammation.get_patient_dashboard_payload(uuid) is
  'Patient dashboard JSON for one test; caller must own the test (subject.external_subject_ref = auth.uid()). '
  'Provider config comes from public.provider_configurations via the caller profile partner_id.';

grant execute on function unified_inflammation.get_patient_dashboard_payload(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) scoring_configs: patient_experience metadata (006 parity)
-- ---------------------------------------------------------------------------
update unified_inflammation.scoring_configs sc
set config_json = jsonb_set(
  coalesce(sc.config_json, '{}'::jsonb),
  '{patient_experience}',
  $patient_experience_cfg${
    "dashboard_order": [
      "inflammation_score",
      "top_priorities",
      "what_you_can_do_next_30_days",
      "top_interventions",
      "provider_optimization_plan_cta",
      "trends",
      "detailed_biology"
    ],
    "section_labels": {
      "top_priorities": "Your Top Biological Priorities",
      "action_guidance": "What You Can Do in the Next 30 Days",
      "top_interventions": "Most Impactful Actions Across Your Biology",
      "optimization_plan_cta": "Request a Provider Optimization Plan",
      "detailed_biology": "Detailed Biology"
    },
    "section_help": {
      "action_guidance": "These are simple, education-only steps based on your results. They do not replace a provider-created plan.",
      "optimization_plan_cta": "Your provider can personalize these findings using your history, goals, symptoms, and care context."
    },
    "priority_defaults": {
      "max_priorities": 3,
      "hide_marker_jargon_by_default": true,
      "show_marker_detail_in_advanced_view": true
    },
    "action_defaults": {
      "max_start_here": 3,
      "max_next": 3,
      "max_discuss_with_provider": 3,
      "no_dosing_language": true,
      "education_only": true
    }
  }$patient_experience_cfg$::jsonb,
  true
)
where sc.tenant_id = 'tenant_ixg'
  and sc.is_active = true;

-- ---------------------------------------------------------------------------
-- 10) Seed provider_configurations for existing partners (006 adapted)
-- ---------------------------------------------------------------------------
insert into public.provider_configurations (
  partner_id,
  show_supplements,
  show_iv_therapy,
  show_diet,
  show_exercise,
  show_wellness,
  show_emerging_evidence,
  default_patient_view,
  dashboard_message,
  optimization_plan_cta_label,
  optimization_plan_cta_help
)
select
  p.id,
  true,
  false,
  true,
  true,
  true,
  false,
  $pcfg_default_view$simple$pcfg_default_view$,
  $pcfg_dash_msg$Your results are translated into clear focus areas, simple next steps, and provider-supported optimization options.$pcfg_dash_msg$,
  $pcfg_cta_lbl$Request a Provider Optimization Plan$pcfg_cta_lbl$,
  $pcfg_cta_help$Ask your provider to create a personalized plan based on your full results, history, and goals.$pcfg_cta_help$
from public.partners p
on conflict (partner_id) do nothing;

-- View: tenant-scoped read (same pattern as other unified views)
commit;
