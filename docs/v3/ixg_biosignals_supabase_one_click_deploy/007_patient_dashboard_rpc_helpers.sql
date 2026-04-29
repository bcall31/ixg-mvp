-- 007_patient_dashboard_rpc_helpers.sql
-- RPC helper functions for assembling the redesigned patient dashboard payload.

begin;

create or replace function get_patient_dashboard_payload(p_test_id uuid)
returns jsonb
language sql
stable
as $$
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
      select round(avg(score))::int
      from test_lens_results tlr
      where tlr.test_id = t.id
    ), 0),
    'top_priorities', coalesce((
      select jsonb_agg(
        jsonb_build_object(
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
        )
        order by tp.priority_rank
      )
      from test_priorities tp
      where tp.test_id = t.id
    ), '[]'::jsonb),
    'what_you_can_do_next_30_days', coalesce((
      select jsonb_object_agg(section, actions)
      from (
        select
          section,
          jsonb_agg(
            jsonb_build_object(
              'label', action_label,
              'type', action_type,
              'description', description,
              'evidence_grade', evidence_grade,
              'rank', rank,
              'requires_provider_discussion', requires_provider_discussion,
              'education_only', education_only
            )
            order by rank
          ) as actions
        from test_action_guidance
        where test_id = t.id
        group by section
      ) s
    ), '{}'::jsonb),
    'top_interventions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'rank', rank,
          'code', intervention_code,
          'label', label,
          'type', intervention_type,
          'impact_score', impact_score,
          'marker_count', marker_count,
          'source_marker_codes', source_marker_codes,
          'evidence_grade', evidence_grade,
          'requires_provider_discussion', requires_provider_discussion,
          'education_only', education_only
        )
        order by rank
      )
      from test_top_interventions
      where test_id = t.id
    ), '[]'::jsonb),
    'retest_guidance', (
      select jsonb_build_object(
        'recommended_min_weeks', recommended_min_weeks,
        'recommended_max_weeks', recommended_max_weeks,
        'message', message,
        'rationale', rationale,
        'cta_label', cta_label
      )
      from test_retest_guidance trg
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
      from provider_configurations pc
      where pc.provider_id = t.provider_id
    )
  )
  from tests t
  where t.id = p_test_id;
$$;

comment on function get_patient_dashboard_payload(uuid) is
'Returns the redesigned patient dashboard payload: score, top priorities, immediate 30-day guidance, top interventions, retest guidance, and provider config.';

commit;
