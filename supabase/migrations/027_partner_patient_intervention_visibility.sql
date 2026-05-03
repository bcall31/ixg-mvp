-- Per-partner control of which primary intervention categories appear in patient app
-- (Areas of Concern + Special Interventions).

alter table public.partners
  add column if not exists patient_visible_intervention_category_ids text[];

comment on column public.partners.patient_visible_intervention_category_ids is
  'Subset of canonical intervention_category ids visible to patients. Migration 028 sets default subset and DEFAULT for new partners.';
