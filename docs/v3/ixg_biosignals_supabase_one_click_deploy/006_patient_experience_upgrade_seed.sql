-- 006_patient_experience_upgrade_seed.sql
-- Seeds default provider configurations for existing providers and optional reusable copy blocks.

begin;

insert into provider_configurations (
  provider_id,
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
  'simple',
  'Your results are translated into priorities, simple next steps, and provider-supported optimization options.',
  'Request a Provider Optimization Plan',
  'Ask your provider to create a personalized plan based on your full results, history, and goals.'
from providers p
on conflict (provider_id) do nothing;

-- Optional default patient dashboard copy library stored in scoring config metadata.
update scoring_configs
set config_json = jsonb_set(
  config_json,
  '{patient_experience}',
  '{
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
  }'::jsonb,
  true
)
where tenant_id = 'tenant_ixg'
  and is_active = true;

commit;
