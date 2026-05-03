-- Persist default visible intervention categories so DB matches product defaults:
-- ON: sleep_circadian … supplement_education
-- OFF: oxidative_balance, immune_balance, modalities_services, partner_services
-- Existing NULL rows (from 027) become explicit arrays; empty array stays "none".

update public.partners
set patient_visible_intervention_category_ids = array[
  'sleep_circadian',
  'stress_regulation',
  'nutrition_patterns',
  'hydration_electrolytes',
  'training_movement',
  'recovery_tissue',
  'supplement_education'
]::text[]
where patient_visible_intervention_category_ids is null;

alter table public.partners
  alter column patient_visible_intervention_category_ids set default array[
    'sleep_circadian',
    'stress_regulation',
    'nutrition_patterns',
    'hydration_electrolytes',
    'training_movement',
    'recovery_tissue',
    'supplement_education'
  ]::text[];

comment on column public.partners.patient_visible_intervention_category_ids is
  'Subset of canonical intervention category ids visible to patients. Default is seven core topics; oxidative, immune, modalities, and partner_services are omitted until enabled. Explicit empty array disables all listed categories UI.';
