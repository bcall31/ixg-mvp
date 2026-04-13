-- Supplementation & IV therapy: structured compounds, marker mappings, per-panel recommendations,
-- display rules, and taxonomy hooks (ixg_supplementation_framework.pdf).
-- Extends public MVP intervention model; compounds are education-only (no dosing in schema).

-- ---------------------------------------------------------------------------
-- 1) Patient / client filter persistence (API merges with defaults when null)
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists intervention_filters jsonb;

comment on column public.profiles.intervention_filters is
  'Optional UI state: { "oral_supplementation": bool, "iv_therapy": bool, "include_emerging": bool }. Null = use partner/global defaults.';

-- ---------------------------------------------------------------------------
-- 2) Compound library (oral + IV master reference rows)
-- ---------------------------------------------------------------------------
create table if not exists public.intervention_compounds (
  compound_code text primary key,
  label text not null,
  modality text not null check (modality in ('oral', 'iv')),
  category_code text not null,
  default_evidence_grade text not null
    check (default_evidence_grade in ('strong', 'moderate', 'emerging', 'weak')),
  mechanism_summary text,
  education_only boolean not null default true,
  requires_disclaimer boolean not null default true,
  no_dosing boolean not null default true,
  discuss_with_provider boolean not null default true,
  display_enabled_by_default boolean not null default true,
  requires_clinician_toggle_for_emerging boolean not null default false,
  reference_codes jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_intervention_compounds_modality
  on public.intervention_compounds (modality);

create index if not exists idx_intervention_compounds_evidence
  on public.intervention_compounds (default_evidence_grade);

-- ---------------------------------------------------------------------------
-- 3) Marker ↔ compound graph (marker_code aligns with public.markers.name)
-- ---------------------------------------------------------------------------
create table if not exists public.compound_marker_mappings (
  id uuid primary key default gen_random_uuid(),
  compound_code text not null references public.intervention_compounds (compound_code) on delete cascade,
  marker_code text not null,
  evidence_grade text not null
    check (evidence_grade in ('strong', 'moderate', 'emerging', 'weak')),
  modality text not null check (modality in ('oral', 'iv')),
  mechanism_clinical_basis text,
  supports_marker_card boolean not null default true,
  supports_top5 boolean not null default true,
  rank_weight int not null default 50,
  aggregation_score_formula text,
  reference_codes jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (compound_code, marker_code, modality)
);

create index if not exists idx_compound_marker_mappings_marker
  on public.compound_marker_mappings (marker_code);

create index if not exists idx_compound_marker_mappings_lookup
  on public.compound_marker_mappings (marker_code, modality, evidence_grade);

-- ---------------------------------------------------------------------------
-- 4) Materialized / computed recommendations per panel result (Top 5 + cards)
-- ---------------------------------------------------------------------------
create table if not exists public.panel_result_compound_recommendations (
  id uuid primary key default gen_random_uuid(),
  panel_result_id uuid not null references public.panel_results (id) on delete cascade,
  compound_code text not null references public.intervention_compounds (compound_code) on delete cascade,
  modality text not null check (modality in ('oral', 'iv')),
  evidence_grade text not null
    check (evidence_grade in ('strong', 'moderate', 'emerging', 'weak')),
  aggregate_score numeric,
  source_marker_codes jsonb not null default '[]'::jsonb,
  display_rank int,
  display_context text not null check (display_context in ('marker_card', 'top5')),
  is_visible_under_current_filter boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (panel_result_id, compound_code, display_context)
);

create index if not exists idx_panel_result_compound_rec_panel
  on public.panel_result_compound_recommendations (panel_result_id);

create index if not exists idx_panel_result_compound_rec_context_rank
  on public.panel_result_compound_recommendations (panel_result_id, display_context, display_rank);

-- ---------------------------------------------------------------------------
-- 5) RLS (match existing intervention reference tables)
-- ---------------------------------------------------------------------------
alter table public.intervention_compounds enable row level security;
alter table public.compound_marker_mappings enable row level security;
alter table public.panel_result_compound_recommendations enable row level security;

drop policy if exists "intervention_compounds readable by authenticated" on public.intervention_compounds;
create policy "intervention_compounds readable by authenticated"
  on public.intervention_compounds for select to authenticated using (true);

drop policy if exists "compound_marker_mappings readable by authenticated" on public.compound_marker_mappings;
create policy "compound_marker_mappings readable by authenticated"
  on public.compound_marker_mappings for select to authenticated using (true);

drop policy if exists "panel_result_compound_rec readable patient own panel" on public.panel_result_compound_recommendations;
create policy "panel_result_compound_rec readable patient own panel"
  on public.panel_result_compound_recommendations for select to authenticated
  using (
    exists (
      select 1 from public.panel_results pr
      where pr.id = panel_result_id and pr.user_id = auth.uid()
    )
  );

drop policy if exists "panel_result_compound_rec readable provider partner" on public.panel_result_compound_recommendations;
create policy "panel_result_compound_rec readable provider partner"
  on public.panel_result_compound_recommendations for select to authenticated
  using (
    exists (
      select 1 from public.panel_results pr
      join public.profiles patient on patient.id = pr.user_id and patient.role = 'patient'
      join public.profiles prof on prof.id = auth.uid() and prof.role in ('provider', 'admin')
      where pr.id = panel_result_id
        and prof.partner_id is not null
        and patient.partner_id = prof.partner_id
    )
  );

drop policy if exists "panel_result_compound_rec admin all" on public.panel_result_compound_recommendations;
create policy "panel_result_compound_rec admin all"
  on public.panel_result_compound_recommendations for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "intervention_compounds admin write" on public.intervention_compounds;
create policy "intervention_compounds admin write"
  on public.intervention_compounds for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "compound_marker_mappings admin write" on public.compound_marker_mappings;
create policy "compound_marker_mappings admin write"
  on public.compound_marker_mappings for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- ---------------------------------------------------------------------------
-- 6) Taxonomy: supplementation & IV as first-class category + subareas
--     (Skipped when intervention_library.sql / prior schema has not been applied.)
-- ---------------------------------------------------------------------------
do $taxonomy$
begin
  if to_regclass('public.intervention_categories') is null then
    raise notice '012: skipping intervention_categories - table missing';
  else
    insert into public.intervention_categories (id, label, allowed_in_v1, requires_modalities_disclaimer, sort_order)
    values (
      'supplementation_therapy',
      'Supplementation & IV therapy (education-only)',
      true,
      true,
      12
    )
    on conflict (id) do update set
      label = excluded.label,
      allowed_in_v1 = excluded.allowed_in_v1,
      requires_modalities_disclaimer = excluded.requires_modalities_disclaimer,
      sort_order = excluded.sort_order,
      updated_at = now();

    insert into public.intervention_subcategories (category_id, sub_id, label, sort_order)
    values
      ('supplementation_therapy', 'oral_supplementation', 'Oral supplementation', 1),
      ('supplementation_therapy', 'iv_therapy', 'IV therapy', 2)
    on conflict (category_id, sub_id) do update set
      label = excluded.label,
      sort_order = excluded.sort_order,
      updated_at = now();
  end if;

  if to_regclass('public.band_intervention_rules') is not null
     and to_regclass('public.band_rule_categories') is not null then
    update public.band_intervention_rules
    set max_categories_to_show = 6, updated_at = now()
    where score_band_id = 's_elevated' and max_categories_to_show < 6;

    update public.band_intervention_rules
    set max_categories_to_show = 7, updated_at = now()
    where score_band_id = 's_high' and max_categories_to_show < 7;

    insert into public.band_rule_categories (band_rule_id, category_id, sort_order)
    select r.id, 'supplementation_therapy', 6
    from public.band_intervention_rules r
    where r.score_band_id = 's_elevated'
    on conflict (band_rule_id, category_id) do nothing;

    insert into public.band_rule_categories (band_rule_id, category_id, sort_order)
    select r.id, 'supplementation_therapy', 7
    from public.band_intervention_rules r
    where r.score_band_id = 's_high'
    on conflict (band_rule_id, category_id) do nothing;
  end if;
end $taxonomy$;

-- ---------------------------------------------------------------------------
-- 7) Global config JSON (modalities, evidence rules, compound index, marker map)
-- ---------------------------------------------------------------------------
do $cfg$
begin
  if to_regclass('public.intervention_config') is null then
    raise notice '012: skipping intervention_config - table missing';
  else
    delete from public.intervention_config
    where config_key = 'ixg_supplementation_framework' and partner_id is null;

    insert into public.intervention_config (partner_id, config_key, config_value)
    values (
  null,
  'ixg_supplementation_framework',
  jsonb_build_object(
    'intervention_areas', jsonb_build_object(
      'supplementation_therapy', jsonb_build_object(
        'label', 'Supplementation & IV therapy',
        'category_id', 'supplementation_therapy',
        'subareas', jsonb_build_array('oral_supplementation', 'iv_therapy')
      )
    ),
    'supplementation_display_rules', jsonb_build_object(
      'default_visible_evidence_grades', jsonb_build_array('strong', 'moderate'),
      'clinician_optional_evidence_grades', jsonb_build_array('emerging', 'weak'),
      'show_emerging_only_when_enabled', true,
      'max_top_recommendations', 5
    ),
    'intervention_filters_defaults', jsonb_build_object(
      'oral_supplementation', true,
      'iv_therapy', false,
      'include_emerging', false
    ),
    'compound_library', jsonb_build_object(
      'omega3_epa_dha', jsonb_build_object(
        'label', 'Omega-3 fatty acids (EPA/DHA)',
        'modality', 'oral',
        'category', 'anti_inflammatory_core',
        'evidence_grade', 'strong'
      ),
      'curcumin', jsonb_build_object(
        'label', 'Curcumin',
        'modality', 'oral',
        'category', 'anti_inflammatory_core',
        'evidence_grade', 'strong'
      ),
      'zinc', jsonb_build_object(
        'label', 'Zinc',
        'modality', 'oral',
        'category', 'immune_metabolic_support',
        'evidence_grade', 'moderate'
      ),
      'alpha_lipoic_acid', jsonb_build_object(
        'label', 'Alpha-lipoic acid',
        'modality', 'oral',
        'category', 'oxidative_metabolic_support',
        'evidence_grade', 'moderate'
      ),
      'vitamin_d3', jsonb_build_object(
        'label', 'Vitamin D3',
        'modality', 'oral',
        'category', 'immune_metabolic_support',
        'evidence_grade', 'strong'
      ),
      'nac', jsonb_build_object(
        'label', 'N-acetylcysteine (NAC)',
        'modality', 'oral',
        'category', 'oxidative_metabolic_support',
        'evidence_grade', 'moderate'
      ),
      'sulforaphane', jsonb_build_object(
        'label', 'Sulforaphane / broccoli sprout extract',
        'modality', 'oral',
        'category', 'anti_inflammatory_core',
        'evidence_grade', 'emerging'
      ),
      'iv_vitamin_c', jsonb_build_object(
        'label', 'IV vitamin C (high-dose)',
        'modality', 'iv',
        'category', 'iv_therapy',
        'evidence_grade', 'strong'
      ),
      'iv_glutathione', jsonb_build_object(
        'label', 'IV glutathione',
        'modality', 'iv',
        'category', 'iv_therapy',
        'evidence_grade', 'moderate'
      ),
      'iv_nac', jsonb_build_object(
        'label', 'IV NAC',
        'modality', 'iv',
        'category', 'iv_therapy',
        'evidence_grade', 'moderate'
      ),
      'iv_omega3_lipid_emulsion', jsonb_build_object(
        'label', 'IV omega-3 lipid emulsion',
        'modality', 'iv',
        'category', 'iv_therapy',
        'evidence_grade', 'moderate'
      ),
      'iv_b_vitamin_complex', jsonb_build_object(
        'label', 'IV B-vitamin complex',
        'modality', 'iv',
        'category', 'iv_therapy',
        'evidence_grade', 'weak'
      )
    ),
    'marker_to_compounds', jsonb_build_object(
      'IL-6', jsonb_build_array(
        'iv_vitamin_c', 'iv_nac', 'curcumin', 'omega3_epa_dha', 'alpha_lipoic_acid', 'sulforaphane', 'zinc'
      ),
      'CRP', jsonb_build_array(
        'iv_vitamin_c', 'iv_glutathione', 'iv_omega3_lipid_emulsion',
        'omega3_epa_dha', 'curcumin', 'alpha_lipoic_acid', 'vitamin_d3', 'zinc'
      )
    ),
    'aggregation', jsonb_build_object(
      'default_formula', 'marker_severity_points * evidence_weight * modality_match',
      'notes', 'Per-marker severity and evidence weights are applied in app or batch job when writing panel_result_compound_recommendations.'
    )
  )
  );
  end if;
end $cfg$;

-- ---------------------------------------------------------------------------
-- 8) Seed compound rows + mappings (starter set; expand via admin tooling)
-- ---------------------------------------------------------------------------
insert into public.intervention_compounds (
  compound_code, label, modality, category_code, default_evidence_grade,
  mechanism_summary, education_only, reference_codes
) values
  (
    'omega3_epa_dha',
    'Omega-3 fatty acids (EPA/DHA)',
    'oral',
    'anti_inflammatory_core',
    'strong',
    'Competes with arachidonic acid for COX-2, reduces prostaglandin E2, inhibits NLRP3 activation, shifts macrophage polarization.',
    true,
    '["3","16","17","A4","A18"]'::jsonb
  ),
  (
    'curcumin',
    'Curcumin',
    'oral',
    'anti_inflammatory_core',
    'strong',
    'NF-κB and COX-2–linked inflammatory signaling modulation (education-only overview).',
    true,
    '["3","16"]'::jsonb
  ),
  (
    'zinc',
    'Zinc',
    'oral',
    'immune_metabolic_support',
    'moderate',
    'Immune signaling and redox cofactor roles; food-first context in educational materials.',
    true,
    '[]'::jsonb
  ),
  (
    'alpha_lipoic_acid',
    'Alpha-lipoic acid',
    'oral',
    'oxidative_metabolic_support',
    'moderate',
    'Mitochondrial redox cycling and oxidative stress education context.',
    true,
    '[]'::jsonb
  ),
  (
    'vitamin_d3',
    'Vitamin D3',
    'oral',
    'immune_metabolic_support',
    'strong',
    'Immune regulation and musculoskeletal context; discuss dosing with a clinician.',
    true,
    '[]'::jsonb
  ),
  (
    'nac',
    'N-acetylcysteine (NAC)',
    'oral',
    'oxidative_metabolic_support',
    'moderate',
    'Glutathione precursor; educational framing only.',
    true,
    '[]'::jsonb
  ),
  (
    'sulforaphane',
    'Sulforaphane / broccoli sprout extract',
    'oral',
    'anti_inflammatory_core',
    'emerging',
    'Nrf2-linked cytoprotective pathways; emerging evidence tier.',
    true,
    '[]'::jsonb
  ),
  (
    'iv_vitamin_c',
    'IV vitamin C (high-dose)',
    'iv',
    'iv_therapy',
    'strong',
    'High-dose IV ascorbate is a clinical modality; education-only in this app.',
    true,
    '[]'::jsonb
  ),
  (
    'iv_glutathione',
    'IV glutathione',
    'iv',
    'iv_therapy',
    'moderate',
    'Clinical IV modality; not a substitute for medical advice.',
    true,
    '[]'::jsonb
  ),
  (
    'iv_nac',
    'IV NAC',
    'iv',
    'iv_therapy',
    'moderate',
    'Clinical IV modality; requires licensed administration.',
    true,
    '[]'::jsonb
  ),
  (
    'iv_omega3_lipid_emulsion',
    'IV omega-3 lipid emulsion',
    'iv',
    'iv_therapy',
    'moderate',
    'Parenteral lipid formulations; clinician-directed only.',
    true,
    '[]'::jsonb
  ),
  (
    'iv_b_vitamin_complex',
    'IV B-vitamin complex',
    'iv',
    'iv_therapy',
    'weak',
    'Supportive IV nutrient protocols vary by evidence base; weakest default visibility.',
    true,
    '[]'::jsonb
  )
on conflict (compound_code) do update set
  label = excluded.label,
  modality = excluded.modality,
  category_code = excluded.category_code,
  default_evidence_grade = excluded.default_evidence_grade,
  mechanism_summary = excluded.mechanism_summary,
  updated_at = now();

insert into public.compound_marker_mappings (
  compound_code, marker_code, evidence_grade, modality, mechanism_clinical_basis,
  supports_marker_card, supports_top5, rank_weight, aggregation_score_formula, reference_codes
) values
  (
    'omega3_epa_dha', 'IL-6', 'strong', 'oral',
    'Umbrella meta-analyses commonly report IL-6 reductions across varied populations (education-only summary).',
    true, true, 90, 'marker_severity_points * evidence_weight * modality_match',
    '["3","16","17"]'::jsonb
  ),
  (
    'iv_vitamin_c', 'IL-6', 'strong', 'iv',
    'IV ascorbate discussed in advanced inflammatory contexts; clinician-directed only.',
    true, true, 88, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'iv_nac', 'IL-6', 'moderate', 'iv',
    'IV thiol donors used in select protocols; educational cross-reference only.',
    true, true, 72, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'curcumin', 'IL-6', 'strong', 'oral',
    'Curcuminoids studied for NF-κB–linked cytokine patterns.',
    true, true, 78, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'iv_vitamin_c', 'CRP', 'strong', 'iv',
    'High-dose IV vitamin C discussed in inflammatory stress contexts (literature heterogeneous).',
    true, true, 86, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'iv_glutathione', 'CRP', 'moderate', 'iv',
    'Thiol / redox support modalities referenced in oxidative-inflammatory bundles.',
    true, true, 70, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'iv_omega3_lipid_emulsion', 'CRP', 'moderate', 'iv',
    'Parenteral omega-3 emulsions studied in acute inflammatory nutrition contexts.',
    true, true, 68, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'omega3_epa_dha', 'CRP', 'strong', 'oral',
    'Marine omega-3 trials often report CRP endpoints (population-dependent).',
    true, true, 85, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'vitamin_d3', 'CRP', 'moderate', 'oral',
    'Vitamin D status linked to inflammatory indices in observational work.',
    true, true, 60, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'zinc', 'CRP', 'moderate', 'oral',
    'Zinc adequacy associated with immune-inflammatory balance in educational materials.',
    true, true, 55, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  )
on conflict (compound_code, marker_code, modality) do update set
  evidence_grade = excluded.evidence_grade,
  mechanism_clinical_basis = excluded.mechanism_clinical_basis,
  supports_marker_card = excluded.supports_marker_card,
  supports_top5 = excluded.supports_top5,
  rank_weight = excluded.rank_weight,
  aggregation_score_formula = excluded.aggregation_score_formula,
  reference_codes = excluded.reference_codes,
  updated_at = now();
