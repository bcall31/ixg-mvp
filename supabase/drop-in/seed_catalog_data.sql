-- =============================================================================
-- iXG BioSignals Companion — SEED CATALOG DATA ONLY (generated file)
-- =============================================================================
-- Regenerate: bash supabase/drop-in/build_seed_catalog_data.sh
-- Prerequisites: all migrations applied (empty row data is OK).
-- Safe to re-run: uses ON CONFLICT / IF NOT EXISTS / DO blocks where applicable.
-- Run in Supabase SQL Editor as postgres, or: psql "$DATABASE_URL" -f seed_catalog_data.sql
--
-- Order: public report forms + markers → marker descriptions → unified_inflammation
--   tenant catalog → reference ranges 2026.04 → scoring 2.1.0 → supplementation
--   framework + April 2026 mappings + lens description refresh.
-- ---------------------------------------------------------------------------
-- NOT included: auth.users, panel_results, partners (create via app / admin).
-- NOT included: public.partner_tenant_map (link your partner UUID after a partner exists):
--   insert into public.partner_tenant_map (partner_id, tenant_id)
--   select id, 'tenant_ixg' from public.partners where slug = 'your-slug' limit 1
--   on conflict (partner_id) do update set tenant_id = excluded.tenant_id;
-- =============================================================================

-- --- Public: report forms + LDH ratio marker (from drop-in/_report-forms-and-markers-fixed.sql) ---
-- 3) Seed canonical forms

INSERT INTO report_forms (name, type)
VALUES ('APX', 1), ('TAI', 2), ('WLR', 3)
ON CONFLICT (type) DO UPDATE SET name = EXCLUDED.name, updated_at = now();

-- LDHA:LDHB ratio marker at bottom of each form’s list (additional markers come from _ixg_markers_seed.sql)

INSERT INTO markers (name, description, reference_range)
SELECT 'LDHA : LDHB Ratio', 'Ratio of LDHA to LDHB', '0.1 - 1.2'
WHERE NOT EXISTS (SELECT 1 FROM markers WHERE name = 'LDHA : LDHB Ratio');

INSERT INTO marker_map (report_form_id, marker_id, sort_order)
SELECT rf.id, m.id, sub.next_order
FROM report_forms rf
CROSS JOIN markers m
CROSS JOIN LATERAL (
  SELECT COALESCE(MAX(mm.sort_order), -1) + 1 AS next_order
  FROM marker_map mm WHERE mm.report_form_id = rf.id
) sub
WHERE m.name = 'LDHA : LDHB Ratio'
ON CONFLICT (report_form_id, marker_id) DO NOTHING;

-- --- Public: biomarker rows + marker_map (from _ixg_markers_seed.sql) ---
-- Auto-generated from supabase/scripts/ixg_markers_reference.csv
-- CSP reportable ranges: docs/v2/IXG New CSP Report Format PDF.pdf (p.1) — gene expression fold change 0.0 – 1.4 x;
-- LDHA:LDHB ratio 0.1 – 1.2 (ratio row; aligns with unified_inflammation scoring_config fold_change ratio bands).

-- Insert marker rows (skip names already present)
INSERT INTO markers (name, description, reference_range)
SELECT v.name, v.description, v.reference_range
FROM (
  VALUES
  ('IL6', 'Pro-inflammatory cytokine involved in immune signaling, exercise response, and systemic inflammation.', '0.0 - 1.4'::text),
  ('TNFA', 'Major inflammatory cytokine that regulates immune cells and is associated with systemic inflammation and metabolic dysfunction.', '0.0 - 1.4'::text),
  ('IL1B', 'Potent pro-inflammatory cytokine involved in immune activation, fever generation, and inflammasome signaling.', '0.0 - 1.4'::text),
  ('IL10', 'Anti-inflammatory cytokine that suppresses inflammatory responses and regulates immune balance.', '0.0 - 1.4'::text),
  ('IL18', 'Inflammatory cytokine linked to immune activation, oxidative stress, and metabolic inflammation.', '0.0 - 1.4'::text),
  ('CRP', 'Acute-phase protein produced by the liver and widely used as a clinical biomarker of systemic inflammation.', '0.0 - 1.4'::text),
  ('TIMP1', 'Regulates matrix metalloproteinases and plays a key role in tissue remodeling and extracellular matrix stability.', '0.0 - 1.4'::text),
  ('NLRP3', 'Core component of the inflammasome complex that activates inflammatory cytokines such as IL-1β.', '0.0 - 1.4'::text),
  ('COX2', 'Enzyme responsible for producing prostaglandins that drive inflammation and pain signaling.', '0.0 - 1.4'::text),
  ('NOS2', 'Produces nitric oxide during immune activation and oxidative stress, contributing to inflammatory signaling.', NULL::text),
  ('IL8', 'Chemokine that recruits neutrophils to sites of inflammation and tissue stress.', '0.0 - 1.4'::text),
  ('CD163', 'Macrophage surface receptor associated with anti-inflammatory or tissue-repair immune responses.', '0.0 - 1.4'::text),
  ('TLR4', 'Innate immune receptor that detects microbial components and activates inflammatory pathways.', '0.0 - 1.4'::text),
  ('LDHA', 'Metabolic enzyme that converts pyruvate to lactate and reflects glycolytic energy metabolism.', '0.0 - 1.4'::text),
  ('LDHB', 'Metabolic enzyme that converts lactate back to pyruvate and is associated with oxidative metabolism.', '0.0 - 1.4'::text),
  ('HMOX1', 'Stress-responsive antioxidant enzyme that protects cells from oxidative damage.', '0.0 - 1.4'::text),
  ('TGFB1', 'Multifunctional cytokine involved in tissue repair, fibrosis, immune regulation, and extracellular matrix production.', '0.0 - 1.4'::text),
  ('COL1A1', 'Gene encoding a major structural collagen protein important for connective tissue strength and repair.', NULL::text),
  ('MMP9', 'Enzyme that breaks down extracellular matrix proteins during tissue remodeling and inflammation.', '0.0 - 1.4'::text),
  ('IL1RA', 'Anti-inflammatory molecule that blocks IL-1 signaling to reduce inflammatory responses.', '0.0 - 1.4'::text),
  ('MCP1', 'Chemokine that recruits monocytes and macrophages to sites of tissue injury or inflammation.', '0.0 - 1.4'::text),
  ('IL17', 'Pro-inflammatory cytokine produced by Th17 cells that plays a role in autoimmune and chronic inflammatory diseases.', NULL::text),
  ('IFNG', 'Cytokine critical for innate and adaptive immunity against viral and intracellular pathogens.', '0.0 - 1.4'::text),
  ('CASP1', 'Protease that activates inflammatory cytokines such as IL-1β and IL-18 through inflammasome signaling.', '0.0 - 1.4'::text),
  ('CYCS', 'Mitochondrial protein involved in electron transport and apoptosis signaling during cellular stress.', '0.0 - 1.4'::text)
) AS v(name, description, reference_range)
WHERE NOT EXISTS (SELECT 1 FROM markers m WHERE m.name = v.name);

-- Refresh reference ranges from CSP PDF / catalog (existing rows may pre-date ranges)
UPDATE markers SET reference_range = '0.0 - 1.4'
WHERE name IN (
  'IL6', 'TNFA', 'IL1B', 'IL10', 'IL18', 'CRP', 'TIMP1', 'NLRP3', 'COX2', 'IL8', 'CD163', 'TLR4',
  'LDHA', 'LDHB', 'HMOX1', 'TGFB1', 'MMP9', 'IL1RA', 'MCP1', 'IFNG', 'CASP1', 'CYCS'
);

UPDATE markers SET reference_range = '0.1 - 1.2' WHERE name = 'LDHA : LDHB Ratio';

UPDATE markers SET reference_range = NULL WHERE name IN ('NOS2', 'COL1A1', 'IL17');

DO $$
DECLARE rec record;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('IL6'::text, ARRAY[1,3,2]::int[]),
      ('TNFA'::text, ARRAY[1,3,2]::int[]),
      ('IL1B'::text, ARRAY[1,2]::int[]),
      ('IL10'::text, ARRAY[1,2]::int[]),
      ('IL18'::text, ARRAY[1]::int[]),
      ('CRP'::text, ARRAY[1,3,2]::int[]),
      ('TIMP1'::text, ARRAY[1]::int[]),
      ('NLRP3'::text, ARRAY[1,3,2]::int[]),
      ('COX2'::text, ARRAY[1,2]::int[]),
      ('NOS2'::text, ARRAY[1,2]::int[]),
      ('IL8'::text, ARRAY[1,2]::int[]),
      ('CD163'::text, ARRAY[1,2]::int[]),
      ('TLR4'::text, ARRAY[1]::int[]),
      ('LDHA'::text, ARRAY[1,3,2]::int[]),
      ('LDHB'::text, ARRAY[1,3,2]::int[]),
      ('HMOX1'::text, ARRAY[1,3,2]::int[]),
      ('TGFB1'::text, ARRAY[1,2]::int[]),
      ('COL1A1'::text, ARRAY[1,2]::int[]),
      ('MMP9'::text, ARRAY[1]::int[]),
      ('IL1RA'::text, ARRAY[3]::int[]),
      ('MCP1'::text, ARRAY[2]::int[]),
      ('IL17'::text, ARRAY[2]::int[]),
      ('IFNG'::text, ARRAY[2]::int[]),
      ('CASP1'::text, ARRAY[2]::int[]),
      ('CYCS'::text, ARRAY[2]::int[])
    ) AS t(marker_name, form_types)
  LOOP
    INSERT INTO marker_map (report_form_id, marker_id, sort_order)
    SELECT rf.id, m.id,
      (SELECT COALESCE(MAX(mm.sort_order), -1) + 1 FROM marker_map mm WHERE mm.report_form_id = rf.id)
    FROM markers m
    CROSS JOIN LATERAL unnest(rec.form_types) AS x(t)
    JOIN report_forms rf ON rf.type = x.t
    WHERE m.name = rec.marker_name
    ON CONFLICT (report_form_id, marker_id) DO NOTHING;
  END LOOP;
END $$;

-- --- Public: marker descriptions (migration 007) ---
-- Biomarker descriptions aligned with iXG example report copy (APX, TAI, WLR introductory sections).
-- Run after markers exist; updates are no-ops if names differ from your seed data.

UPDATE markers SET description = 'IL-6 is produced by working muscle and often increases temporarily after training. Short-term elevation may support normal recovery, while consistently higher IL-6 levels may be associated with ongoing inflammatory activity or reduced recovery between sessions.'
WHERE name IN ('IL-6', 'IL6');

UPDATE markers SET description = 'TNF-α commonly rises during periods of acute physical stress. Elevation outside of these short windows may be indicative of increased inflammatory load or higher physiological stress.'
WHERE name IN ('TNF-α', 'TNFA', 'TNF-a');

UPDATE markers SET description = 'IL-1β plays a role in early tissue-repair signaling. Persistently elevated levels may suggest the possibility of accumulated micro-stress or insufficient recovery.'
WHERE name IN ('IL-1β', 'IL1B', 'IL1β');

UPDATE markers SET description = 'IL-10 generally helps moderate inflammatory responses. Reduced IL-10 levels during recovery periods may be associated with slower resolution of inflammatory activity.'
WHERE name IN ('IL-10', 'IL10');

UPDATE markers SET description = 'IL-18 is often linked with cellular and mitochondrial stress. Higher levels outside of intense training blocks may be consistent with increased stress load.'
WHERE name IN ('IL-18', 'IL18');

UPDATE markers SET description = 'CRP reflects overall inflammatory activity. Temporary increases may occur with normal recovery, but sustained elevation can be consistent with continuing systemic stress.'
WHERE name IN ('CRP');

UPDATE markers SET description = 'IL-8 helps recruit immune cells to areas under physical strain. Prolonged elevation may be associated with ongoing tissue stress or delayed recovery.'
WHERE name IN ('IL-8', 'IL8');

UPDATE markers SET description = 'CD163 is expressed on macrophages involved in cleanup and tissue support. Lower values during rest periods may suggest incomplete resolution of inflammatory processes.'
WHERE name IN ('CD163');

UPDATE markers SET description = 'TLR4 responds to stress signals from tissues or the gut. Elevated levels may reflect increased immune alertness or exposure to physiological stressors.'
WHERE name IN ('TLR4');

UPDATE markers SET description = 'LDH-A supports anaerobic energy production. Higher levels may reflect a greater reliance on rapid, less efficient energy pathways or increased metabolic strain.'
WHERE name IN ('LDH-A', 'LDHA');

UPDATE markers SET description = 'LDH-B is involved in recycling lactate for aerobic energy production. Higher LDH-B relative to LDH-A may be consistent with more efficient mitochondrial energy turnover.'
WHERE name IN ('LDH-B', 'LDHB');

UPDATE markers SET description = 'HMOX1 is an antioxidant enzyme activated during oxidative stress. Increased expression may suggest activation of protective pathways, while lower levels may indicate limited antioxidant response relative to stress.'
WHERE name IN ('HMOX1');

UPDATE markers SET description = 'TGF-β1 is involved in collagen formation and tissue remodeling. Higher-than-expected levels may be associated with increased stiffness or over-repair, while balanced levels may support normal structural adaptation.'
WHERE name IN ('TGF-β1', 'TGFB1');

UPDATE markers SET description = 'COL1A1 contributes to collagen production in tendons and ligaments. Elevated levels may reflect active connective-tissue reinforcement, while lower levels during training periods may suggest slower structural adaptation.'
WHERE name IN ('COL1A1');

UPDATE markers SET description = 'MMP9 helps break down tissue so remodeling can occur. Sustained elevation without adequate counterbalance may be indicative of increased tissue turnover or higher soft-tissue strain.'
WHERE name IN ('MMP9');

UPDATE markers SET description = 'TIMP1 moderates MMP9 activity. Higher TIMP1 levels during recovery periods may be supportive of tissue repair, whereas lower values may suggest incomplete stabilization of connective tissues.'
WHERE name IN ('TIMP1');

UPDATE markers SET description = 'NLRP3 is a sensor associated with cellular stress signaling. Elevation outside heavy-training periods may reflect increased physiological load or early signs of systemic fatigue.'
WHERE name IN ('NLRP3');

UPDATE markers SET description = 'COX-2 supports both inflammation and muscle-adaptation signaling. Short-term increases may aid normal recovery, while sustained elevation may be associated with ongoing inflammatory activity.'
WHERE name IN ('COX-2', 'COX2');

UPDATE markers SET description = 'NOS-2 produces nitric oxide during oxidative stress. Moderate levels may support signaling and blood flow, whereas higher levels can be consistent with oxidative burden.'
WHERE name IN ('NOS-2', 'NOS2');

UPDATE markers SET description = 'MCP1 (Monocyte Chemoattractant Protein-1): A molecule that recruits certain immune cells. High levels may indicate continued immune cell movement into tissues.'
WHERE name IN ('MCP1', 'MCP-1');

UPDATE markers SET description = 'IL17 (Interleukin-17): A marker of a specific type of immune response involved in inflammation. Elevated levels may reflect immune imbalance or prolonged inflammatory activity.'
WHERE name IN ('IL17', 'IL-17');

UPDATE markers SET description = 'IFNG (Interferon-γ): An immune signal that helps the body fight infections. When it remains high, it may suggest ongoing immune activation and increased communication between the immune system and the nervous system.'
WHERE name IN ('IFNG', 'IFN-γ', 'IFNG');

UPDATE markers SET description = 'CASP1 (Caspase-1): An enzyme that activates certain inflammatory signals. High levels may reflect engagement of the body’s inflammasome system.'
WHERE name IN ('CASP1');

UPDATE markers SET description = 'CYCS (Cytochrome c): A protein released when mitochondria are under stress. Elevated levels may indicate oxidative or metabolic strain.'
WHERE name IN ('CYCS');

UPDATE markers SET description = 'IL-1Ra (Interleukin 1 receptor antagonist): It reduces during weight loss as a result of resolving inflammatory burden. It is elevated in obesity and insulin resistance.'
WHERE name IN ('IL-1Ra', 'IL1Ra');

UPDATE markers SET description = 'Ratio of LDHA to LDHB reflecting balance between glycolytic and oxidative metabolism; used with panel-specific reference ranges.'
WHERE name = 'LDHA : LDHB Ratio';

-- --- unified_inflammation: tenant_ixg catalog seed (migration 004 excerpt) ---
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

-- --- unified_inflammation: marker reference ranges 2026.04 (migration 015) ---
-- Seed tenant_ixg with April 2026 marker percentile reference rows + aliases.
-- IL1RA matches unified_inflammation.biomarkers marker_code (insufficient_data / suppress scoring).

begin;

set local search_path to unified_inflammation, public;

insert into marker_reference_ranges (
  tenant_id, reference_version, marker_code, display_name, gene_symbol, tier_method,
  tier1_normal_upper_limit, tier2_p90_cutoff, tier3_p97_5_cutoff, max_observed,
  sample_count, reference_source_type, reference_cohort_strength, reference_source_note,
  methodology_note, suppress_from_scoring, is_active
)
values
  ('tenant_ixg','2026.04','MCP1','MCP1 / CCL2','CCL2','fixed_normal_plus_empirical_percentiles',1.40,9.60,27.82,3732.40,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CD163','CD163','CD163','fixed_normal_plus_empirical_percentiles',1.40,6.40,22.89,5175.20,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL8','IL8 / CXCL8','CXCL8','fixed_normal_plus_empirical_percentiles',1.40,7.09,32.01,5308.60,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL17','IL17','IL17','fixed_normal_plus_empirical_percentiles',1.40,34.94,184.18,25639952.60,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IFNG','IFNG','IFNG','fixed_normal_plus_empirical_percentiles',1.40,6.82,22.16,6399.80,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','NLRP3','NLRP3','NLRP3','fixed_normal_plus_empirical_percentiles',1.40,5.09,11.31,3311.70,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CASP1','CASP1','CASP1','fixed_normal_plus_empirical_percentiles',1.40,5.16,13.66,9236.30,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL1B','IL1B','IL1B','fixed_normal_plus_empirical_percentiles',1.40,5.30,20.80,6101.20,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL6','IL6','IL6','fixed_normal_plus_empirical_percentiles',1.40,7.10,21.07,4657.60,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL10','IL10','IL10','fixed_normal_plus_empirical_percentiles',1.40,28.89,201.22,9319.60,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TNFA','TNFA','TNFA','fixed_normal_plus_empirical_percentiles',1.40,11.66,38.45,10277.70,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TGFB1','TGFB1','TGFB1','fixed_normal_plus_empirical_percentiles',1.40,6.88,20.23,14062.80,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CRP','CRP','CRP','fixed_normal_plus_empirical_percentiles',1.40,6.97,21.32,4633.80,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','COL1A1','COL1A1','COL1A1','fixed_normal_plus_empirical_percentiles',1.40,5.49,10.40,2930.10,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','HMOX1','HMOX1','HMOX1','fixed_normal_plus_empirical_percentiles',1.40,14.69,71.89,3691.50,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','COX2','COX2 / PTGS2','PTGS2','fixed_normal_plus_empirical_percentiles',1.40,8.59,22.60,5904.90,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','NOS2','NOS2','NOS2','fixed_normal_plus_empirical_percentiles',1.40,136.31,627.24,36583.40,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CYCS','CYCS','CYCS','fixed_normal_plus_empirical_percentiles',1.40,17.06,55.74,57165.50,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','LDHA','LDHA','LDHA','fixed_normal_plus_empirical_percentiles',1.40,8.49,22.62,9051.70,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','LDHB','LDHB','LDHB','fixed_normal_plus_empirical_percentiles',1.40,4.30,10.15,8560.00,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL18','IL18','IL18','fixed_normal_plus_empirical_percentiles',1.40,3.49,7.85,11.70,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TLR4','TLR4','TLR4','fixed_normal_plus_empirical_percentiles',1.40,5.79,7.83,7.90,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','MMP9','MMP9','MMP9','fixed_normal_plus_empirical_percentiles',1.40,8.73,13.55,14.70,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TIMP1','TIMP1','TIMP1','fixed_normal_plus_empirical_percentiles',1.40,4.06,4.86,5.20,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL1RA','IL1RA','IL1RN','insufficient_data',null,null,null,null,null,'insufficient_data','insufficient','No usable data available in either the legacy or updated dataset. Suppress from scoring until sufficient reference data exists.','Percentile calculations follow CLSI EP28-A3c methodology.',true,true)
on conflict (tenant_id, reference_version, marker_code) do update
set display_name = excluded.display_name,
    gene_symbol = excluded.gene_symbol,
    tier_method = excluded.tier_method,
    tier1_normal_upper_limit = excluded.tier1_normal_upper_limit,
    tier2_p90_cutoff = excluded.tier2_p90_cutoff,
    tier3_p97_5_cutoff = excluded.tier3_p97_5_cutoff,
    max_observed = excluded.max_observed,
    sample_count = excluded.sample_count,
    reference_source_type = excluded.reference_source_type,
    reference_cohort_strength = excluded.reference_cohort_strength,
    reference_source_note = excluded.reference_source_note,
    methodology_note = excluded.methodology_note,
    suppress_from_scoring = excluded.suppress_from_scoring,
    is_active = excluded.is_active;

insert into marker_aliases (tenant_id, reference_version, marker_code, alias, alias_type)
values
  ('tenant_ixg','2026.04','MCP1','MCP1','canonical'),
  ('tenant_ixg','2026.04','MCP1','MCP1 / CCL2','display'),
  ('tenant_ixg','2026.04','MCP1','CCL2','gene_symbol'),
  ('tenant_ixg','2026.04','CD163','CD163','canonical'),
  ('tenant_ixg','2026.04','IL8','IL8','canonical'),
  ('tenant_ixg','2026.04','IL8','IL8 / CXCL8','display'),
  ('tenant_ixg','2026.04','IL8','CXCL8','gene_symbol'),
  ('tenant_ixg','2026.04','IL17','IL17','canonical'),
  ('tenant_ixg','2026.04','IFNG','IFNG','canonical'),
  ('tenant_ixg','2026.04','NLRP3','NLRP3','canonical'),
  ('tenant_ixg','2026.04','CASP1','CASP1','canonical'),
  ('tenant_ixg','2026.04','IL1B','IL1B','canonical'),
  ('tenant_ixg','2026.04','IL6','IL6','canonical'),
  ('tenant_ixg','2026.04','IL10','IL10','canonical'),
  ('tenant_ixg','2026.04','TNFA','TNFA','canonical'),
  ('tenant_ixg','2026.04','TGFB1','TGFB1','canonical'),
  ('tenant_ixg','2026.04','CRP','CRP','canonical'),
  ('tenant_ixg','2026.04','COL1A1','COL1A1','canonical'),
  ('tenant_ixg','2026.04','HMOX1','HMOX1','canonical'),
  ('tenant_ixg','2026.04','COX2','COX2','canonical'),
  ('tenant_ixg','2026.04','COX2','COX2 / PTGS2','display'),
  ('tenant_ixg','2026.04','COX2','PTGS2','gene_symbol'),
  ('tenant_ixg','2026.04','NOS2','NOS2','canonical'),
  ('tenant_ixg','2026.04','CYCS','CYCS','canonical'),
  ('tenant_ixg','2026.04','LDHA','LDHA','canonical'),
  ('tenant_ixg','2026.04','LDHB','LDHB','canonical'),
  ('tenant_ixg','2026.04','IL18','IL18','canonical'),
  ('tenant_ixg','2026.04','TLR4','TLR4','canonical'),
  ('tenant_ixg','2026.04','MMP9','MMP9','canonical'),
  ('tenant_ixg','2026.04','TIMP1','TIMP1','canonical'),
  ('tenant_ixg','2026.04','IL1RA','IL1RA','canonical'),
  ('tenant_ixg','2026.04','IL1RA','IL1RN','legacy_label')
on conflict (tenant_id, reference_version, alias) do update
set marker_code = excluded.marker_code,
    alias_type = excluded.alias_type;

commit;

-- --- unified_inflammation: activate scoring config 2.1.0 (migration 016) ---
-- Activate scoring config 2.1.0: same lens/domain/pattern catalog as 2.0.0, with April 2026 reference distribution (see JSON + TS).
-- App reads reference_distribution_version and loads src/config/marker_reference_ranges_2026_04.json in sync with DB.

begin;

set local search_path to unified_inflammation, public;

update scoring_configs
set is_active = false
where tenant_id = 'tenant_ixg'
  and is_active = true;

insert into scoring_configs (tenant_id, config_version, is_active, interpretation_tier, config_json)
select
  tenant_id,
  '2.1.0',
  true,
  interpretation_tier,
  config_json || jsonb_build_object('reference_distribution_version', '2026.04')
from scoring_configs
where tenant_id = 'tenant_ixg'
  and config_version = '2.0.0'
on conflict (tenant_id, config_version) do update
set
  interpretation_tier = excluded.interpretation_tier,
  config_json = excluded.config_json,
  is_active = excluded.is_active;
commit;

-- --- Public: supplementation tables + config + starter compounds (migration 012) ---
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
      'IL6', jsonb_build_array(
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
    'omega3_epa_dha', 'IL6', 'strong', 'oral',
    'Umbrella meta-analyses commonly report IL-6 reductions across varied populations (education-only summary).',
    true, true, 90, 'marker_severity_points * evidence_weight * modality_match',
    '["3","16","17"]'::jsonb
  ),
  (
    'iv_vitamin_c', 'IL6', 'strong', 'iv',
    'IV ascorbate discussed in advanced inflammatory contexts; clinician-directed only.',
    true, true, 88, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'iv_nac', 'IL6', 'moderate', 'iv',
    'IV thiol donors used in select protocols; educational cross-reference only.',
    true, true, 72, 'marker_severity_points * evidence_weight * modality_match',
    '[]'::jsonb
  ),
  (
    'curcumin', 'IL6', 'strong', 'oral',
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

-- --- Public: IL6 key alignment (migration 017) ---
-- Align supplementation mapping keys with canonical_marker_code from reference ranges (IL6, not IL-6).
-- App lookup: canonicalMarkerCodeFromV1Label() → compound_marker_mappings.marker_code

update public.compound_marker_mappings
set marker_code = 'IL6'
where marker_code = 'IL-6';

do $cfg$
begin
  if to_regclass('public.intervention_config') is null then
    raise notice '017: intervention_config missing, skipping JSON key fix';
  elsif exists (
    select 1 from public.intervention_config
    where partner_id is null
      and config_key = 'ixg_supplementation_framework'
      and config_value #> '{marker_to_compounds,IL-6}' is not null
  ) then
    update public.intervention_config
    set config_value = jsonb_set(
      config_value #- '{marker_to_compounds,IL-6}',
      '{marker_to_compounds,IL6}',
      coalesce(config_value #> '{marker_to_compounds,IL-6}', '[]'::jsonb)
    )
    where partner_id is null
      and config_key = 'ixg_supplementation_framework';
  end if;
end $cfg$;

-- --- Public: April 2026 supplementation mappings (migration 019) ---
-- April 2026 supplementation framework: full marker ↔ compound graph from ixg_supplementation_framework.pdf (developer reference).
-- Canonical marker_code values match unified inflammation / marker_reference_ranges (IL6, TNFA, IL1B, …).

-- ---------------------------------------------------------------------------
-- New compounds (oral + IV) + refresh summaries / evidence defaults where PDF updates intent
-- ---------------------------------------------------------------------------
insert into public.intervention_compounds (
  compound_code, label, modality, category_code, default_evidence_grade,
  mechanism_summary, education_only, reference_codes
) values
  (
    'resveratrol',
    'Resveratrol',
    'oral',
    'anti_inflammatory_core',
    'moderate',
    'Sirt1 / NF-κB–linked anti-inflammatory signaling; polyphenol education context (see framework reference list).',
    true,
    '["6"]'::jsonb
  ),
  (
    'probiotics_gut_microbiome',
    'Probiotics / gut microbiome support',
    'oral',
    'gut_immune_axis',
    'moderate',
    'Gut barrier and LPS / TLR4–linked inflammation education; not a substitute for clinical care.',
    true,
    '["RA6"]'::jsonb
  ),
  (
    'green_tea_egcg',
    'Green tea catechins (EGCG)',
    'oral',
    'polyphenol',
    'moderate',
    'EGCG–COX-2 / NF-κB–linked anti-inflammatory effects (systematic review context in framework).',
    true,
    '["A13"]'::jsonb
  ),
  (
    'magnesium_glycinate',
    'Magnesium (glycinate or threonate)',
    'oral',
    'micronutrient',
    'moderate',
    'RCT meta-analysis context for inflammatory markers; discuss form and dosing with a clinician.',
    true,
    '["A43"]'::jsonb
  ),
  (
    'nad_precursor_nr_nmn',
    'NAD+ precursor (NR or NMN)',
    'oral',
    'mitochondrial_support',
    'emerging',
    'Emerging pilot data for mitochondrial stress / inflammasome education; not a treatment claim.',
    true,
    '["A47"]'::jsonb
  ),
  (
    'coq10',
    'Coenzyme Q10 (CoQ10)',
    'oral',
    'oxidative_metabolic_support',
    'moderate',
    'Mitochondrial electron transport support; educational context for LDH / metabolic markers.',
    true,
    '["R33"]'::jsonb
  ),
  (
    'curcumin_quercetin_polyphenol',
    'Curcumin / quercetin (polyphenol blend)',
    'oral',
    'polyphenol',
    'moderate',
    'Polyphenol blend discussed for LDH / exercise recovery contexts in framework references.',
    true,
    '["R28"]'::jsonb
  )
on conflict (compound_code) do update set
  label = excluded.label,
  modality = excluded.modality,
  category_code = excluded.category_code,
  default_evidence_grade = excluded.default_evidence_grade,
  mechanism_summary = excluded.mechanism_summary,
  reference_codes = excluded.reference_codes,
  updated_at = now();

-- Align defaults with April 2026 PDF where stronger human evidence is cited for the master compound
update public.intervention_compounds
set
  default_evidence_grade = 'strong',
  mechanism_summary = 'Potent dietary Nrf2 activator inducing HMOX1 (HO-1); framework cites strong mechanistic + clinical Nrf2 pathway context.',
  reference_codes = '["23"]'::jsonb,
  updated_at = now()
where compound_code = 'sulforaphane';

update public.intervention_compounds
set
  default_evidence_grade = 'moderate',
  mechanism_summary = 'Thiamine-containing B-vitamin IV support for LDH / aerobic metabolism education (framework).',
  reference_codes = '["R35"]'::jsonb,
  updated_at = now()
where compound_code = 'iv_b_vitamin_complex';

-- ---------------------------------------------------------------------------
-- compound_marker_mappings: full replace-style upsert (per compound, marker, modality)
-- ---------------------------------------------------------------------------
insert into public.compound_marker_mappings (
  compound_code, marker_code, evidence_grade, modality, mechanism_clinical_basis,
  supports_marker_card, supports_top5, rank_weight, aggregation_score_formula, reference_codes
) values
  -- IL6
  ('iv_vitamin_c', 'IL6', 'strong', 'iv', 'High-dose IV ascorbate: clinical series and meta-analyses report reduced IL-6 among inflammatory markers.', true, true, 92, 'marker_severity_points * evidence_weight * modality_match', '["A21","A27"]'::jsonb),
  ('iv_nac', 'IL6', 'moderate', 'iv', 'NAC meta-analysis: IL-6 reduction (WMD −0.43 pg/mL) and NF-κB–linked pathways; IV improves systemic delivery.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('curcumin', 'IL6', 'strong', 'oral', 'Umbrella meta-analysis of RCTs: significant IL-6 reductions across populations.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["1"]'::jsonb),
  ('omega3_epa_dha', 'IL6', 'strong', 'oral', 'Umbrella meta-analysis (73 trials): consistent IL-6 reduction (EPA/DHA).', true, true, 91, 'marker_severity_points * evidence_weight * modality_match', '["3","16","17"]'::jsonb),
  ('alpha_lipoic_acid', 'IL6', 'strong', 'oral', 'Meta-analysis: significant IL-6 reduction (WMD −3.02 pg/mL) via NF-κB pathway suppression.', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('resveratrol', 'IL6', 'moderate', 'oral', 'Sirt1 / NF-κB pathways; IL-6 reductions in clinical and preclinical research contexts.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),
  ('zinc', 'IL6', 'strong', 'oral', 'Meta-analysis: zinc lowered IL-6 (SMD −0.76) with consistent anti-inflammatory signals.', true, true, 86, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('magnesium_glycinate', 'IL6', 'moderate', 'oral', 'RCT meta-analysis: magnesium lowers inflammatory markers (indirect IL-6 context per framework).', true, true, 58, 'marker_severity_points * evidence_weight * modality_match', '["A43"]'::jsonb),

  -- TNFA
  ('iv_vitamin_c', 'TNFA', 'strong', 'iv', 'High-dose IV vitamin C reduced TNF-α alongside other cytokines in clinical research series.', true, true, 91, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_nac', 'TNFA', 'moderate', 'iv', 'NAC meta-analysis: TNF-α attenuation via NF-κB inhibition; IV delivery improves availability.', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('resveratrol', 'TNFA', 'strong', 'oral', 'Sirt1 activation: significant TNF-α reductions in RCTs and meta-analyses.', true, true, 87, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),
  ('curcumin', 'TNFA', 'strong', 'oral', 'Umbrella meta-analysis: significant TNF-α reduction across contexts.', true, true, 89, 'marker_severity_points * evidence_weight * modality_match', '["A34"]'::jsonb),
  ('omega3_epa_dha', 'TNFA', 'strong', 'oral', 'Omega-3 umbrella meta-analysis (68 RCTs): TNF-α reduction via arachidonic acid pathway competition.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["3","16"]'::jsonb),
  ('alpha_lipoic_acid', 'TNFA', 'strong', 'oral', 'Meta-analysis: ALA reduces TNF-α (WMD −1.71 pg/mL) and IL-6 via NF-κB suppression.', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('zinc', 'TNFA', 'strong', 'oral', 'Zinc meta-analysis: significant TNF-α reductions alongside CRP (NF-κB/A20 pathway).', true, true, 85, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('magnesium_glycinate', 'TNFA', 'moderate', 'oral', 'Magnesium RCT meta-analysis: lower inflammatory markers (framework indirect TNF-α context).', true, true, 56, 'marker_severity_points * evidence_weight * modality_match', '["A43"]'::jsonb),

  -- IL1B
  ('iv_vitamin_c', 'IL1B', 'moderate', 'iv', 'Inhibits NF-κB pathway, attenuating IL-1β production in clinical and preclinical studies.', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_nac', 'IL1B', 'moderate', 'iv', 'Reduces oxidative stress and NF-κB activation driving IL-1β; meta-analysis CRP/IL-6 context.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('curcumin', 'IL1B', 'strong', 'oral', 'Polyphenol inhibits IL-1β–induced NF-κB inflammation (human chondrocyte and broader RCT context).', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('resveratrol', 'IL1B', 'strong', 'oral', 'Combined polyphenol evidence with curcumin for IL-1β / NF-κB (framework).', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('omega3_epa_dha', 'IL1B', 'moderate', 'oral', 'EPA/DHA: NLRP3 inflammasome / cytokine education (GPR120/GPR40 context).', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),
  ('vitamin_d3', 'IL1B', 'moderate', 'oral', 'VDR-mediated NF-κB suppression; RCT context in severe infection / inflammation education.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),
  ('zinc', 'IL1B', 'strong', 'oral', 'Placebo-controlled RCT: reduced IL-1β via NLRP3 / caspase-1 downregulation.', true, true, 87, 'marker_severity_points * evidence_weight * modality_match', '["A5","A11"]'::jsonb),

  -- IL8
  ('iv_vitamin_c', 'IL8', 'strong', 'iv', 'Clinical research series: reduced IL-8 (CXCL8) alongside other pro-inflammatory cytokines.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_omega3_lipid_emulsion', 'IL8', 'moderate', 'iv', 'Parenteral omega-3 emulsions reduce IL-8 via COX/LOX competition.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A4"]'::jsonb),
  ('omega3_epa_dha', 'IL8', 'strong', 'oral', 'EPA/DHA reduces IL-8 through arachidonic acid–derived eicosanoid pathways.', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["RA31","3"]'::jsonb),
  ('curcumin', 'IL8', 'moderate', 'oral', 'Inhibits NF-κB–driven IL-8 transcription (emerging clinical context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('zinc', 'IL8', 'moderate', 'oral', 'NF-κB/A20 pathway modulation; reduced IL-8 chemokine production in placebo-controlled work.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["A5","A11"]'::jsonb),

  -- IL10
  ('iv_vitamin_c', 'IL10', 'moderate', 'iv', 'High-dose vitamin C modulates oxidative and inflammatory pathways; cytokine balance education.', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["A27"]'::jsonb),
  ('omega3_epa_dha', 'IL10', 'moderate', 'oral', 'May enhance IL-10 via M2 macrophage polarization (marine omega-3 context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["16","A4"]'::jsonb),
  ('probiotics_gut_microbiome', 'IL10', 'moderate', 'oral', 'Gut microbiome modulation supports IL-10 and reduces endotoxin-driven inflammation.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["RA6"]'::jsonb),

  -- IL17
  ('vitamin_d3', 'IL17', 'moderate', 'oral', 'VDR signaling modulates Th17/Treg balance; immune-modulatory education.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),
  ('omega3_epa_dha', 'IL17', 'moderate', 'oral', 'EPA/DHA shifts immune balance away from Th17 (IL-17 transcription context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),
  ('curcumin', 'IL17', 'moderate', 'oral', 'STAT3/RORγt pathway suppression in preclinical studies (education-only).', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),

  -- IL18
  ('nad_precursor_nr_nmn', 'IL18', 'emerging', 'oral', 'Pilot data: potential IL-18 reduction; mitochondrial / inflammasome education; emerging tier.', true, true, 45, 'marker_severity_points * evidence_weight * modality_match', '["A47"]'::jsonb),
  ('omega3_epa_dha', 'IL18', 'moderate', 'oral', 'EPA/DHA abolish NLRP3 inflammasome activation (GPR120/GPR40) reducing IL-18 processing.', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),
  ('alpha_lipoic_acid', 'IL18', 'moderate', 'oral', 'Mitochondrial antioxidant; attenuates NLRP3-driven IL-18 release in education context.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('curcumin', 'IL18', 'moderate', 'oral', 'Inhibits NLRP3 inflammasome assembly and IL-18 maturation in cell models.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),

  -- CRP
  ('iv_vitamin_c', 'CRP', 'strong', 'iv', 'High-dose IV vitamin C reduced CRP in clinical series; meta-analysis confirms inflammatory markers.', true, true, 92, 'marker_severity_points * evidence_weight * modality_match', '["A21","A27"]'::jsonb),
  ('iv_glutathione', 'CRP', 'strong', 'iv', 'Placebo-controlled RCT: blunted hsCRP and TNF-α (NOX2-mediated inflammatory response).', true, true, 88, 'marker_severity_points * evidence_weight * modality_match', '["A2"]'::jsonb),
  ('iv_omega3_lipid_emulsion', 'CRP', 'strong', 'iv', 'Parenteral omega-3 reduces pro-inflammatory eicosanoid and cytokine production.', true, true, 86, 'marker_severity_points * evidence_weight * modality_match', '["A4"]'::jsonb),
  ('omega3_epa_dha', 'CRP', 'strong', 'oral', 'Multiple meta-analyses: omega-3 lowers CRP across populations.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["R11","3","16"]'::jsonb),
  ('curcumin', 'CRP', 'strong', 'oral', 'Umbrella meta-analysis: large effect size for CRP reduction.', true, true, 89, 'marker_severity_points * evidence_weight * modality_match', '["A34"]'::jsonb),
  ('alpha_lipoic_acid', 'CRP', 'strong', 'oral', 'Meta-analysis: significant CRP reduction (WMD −0.29 mg/L) with IL-6/TNF-α context.', true, true, 86, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('vitamin_d3', 'CRP', 'strong', 'oral', 'RCT evidence: consistent CRP effects in clinical settings.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),
  ('zinc', 'CRP', 'moderate', 'oral', 'Meta-analysis: CRP and TNF-α reductions via NF-κB/A20 pathway.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('magnesium_glycinate', 'CRP', 'moderate', 'oral', 'RCT meta-analysis: magnesium lowers inflammatory parameters (indirect CRP context).', true, true, 58, 'marker_severity_points * evidence_weight * modality_match', '["A43"]'::jsonb),
  ('probiotics_gut_microbiome', 'CRP', 'moderate', 'oral', 'Gut microbiome modulation lowers LPS load and CRP (gut–immune axis education).', true, true, 62, 'marker_severity_points * evidence_weight * modality_match', '["RA6"]'::jsonb),

  -- IFNG
  ('curcumin', 'IFNG', 'moderate', 'oral', 'Modulates IFN-γ signaling via STAT1/JAK/NF-κB suppression (education context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["RA33"]'::jsonb),
  ('omega3_epa_dha', 'IFNG', 'moderate', 'oral', 'EPA/DHA shifts Th1/Th2 balance, reducing IFN-γ in human trials.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),
  ('vitamin_d3', 'IFNG', 'moderate', 'oral', 'VDR activation suppresses Th1/IFN-γ axis in inflammatory education.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A24"]'::jsonb),

  -- MCP1
  ('omega3_epa_dha', 'MCP1', 'moderate', 'oral', 'Reduces MCP-1 (CCL2) in adipose tissue and circulation.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["16","A4"]'::jsonb),
  ('curcumin', 'MCP1', 'moderate', 'oral', 'Reduces MCP-1 transcription via NF-κB inhibition in metabolic syndrome studies.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'MCP1', 'moderate', 'oral', 'Sirt1-mediated NF-κB inhibition; MCP-1 suppression in endothelial/adipose models.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),

  -- TLR4
  ('zinc', 'TLR4', 'moderate', 'oral', 'Zinc modulates NF-κB/A20 and TLR4 downstream signaling in immune cells.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["RA37","A11"]'::jsonb),
  ('curcumin', 'TLR4', 'moderate', 'oral', 'Inhibits TLR4-mediated NF-κB activation.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('omega3_epa_dha', 'TLR4', 'moderate', 'oral', 'DHA/EPA compete with LPS at TLR4 and modulate downstream signaling.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),
  ('probiotics_gut_microbiome', 'TLR4', 'moderate', 'oral', 'Reduces gut-derived LPS and TLR4 activation via barrier integrity.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["RA6"]'::jsonb),

  -- NOS2
  ('iv_vitamin_c', 'NOS2', 'moderate', 'iv', 'Inhibits NF-κB; reduces iNOS/COX-2 transcription (IκB-α stabilization).', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A19","A21"]'::jsonb),
  ('iv_glutathione', 'NOS2', 'moderate', 'iv', 'Reduces NOX2 oxidative stress driving iNOS upregulation.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A2"]'::jsonb),
  ('alpha_lipoic_acid', 'NOS2', 'moderate', 'oral', 'Suppresses NF-κB; meta-analyses show lower pro-inflammatory mediators.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),
  ('curcumin', 'NOS2', 'moderate', 'oral', 'HO-1 induction and NF-κB suppression; iNOS inhibition in macrophage models.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'NOS2', 'moderate', 'oral', 'Sirt1–NF-κB signaling reduces iNOS in endothelial and immune cells.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),

  -- COX2
  ('iv_vitamin_c', 'COX2', 'moderate', 'iv', 'Inhibits NF-κB; reduces COX-2 transcription (ascorbate–COX pathway education).', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A19","RA32"]'::jsonb),
  ('omega3_epa_dha', 'COX2', 'strong', 'oral', 'EPA/DHA compete for COX-2; lowers PGE2 — consistent human evidence.', true, true, 90, 'marker_severity_points * evidence_weight * modality_match', '["R11","16","17"]'::jsonb),
  ('curcumin', 'COX2', 'moderate', 'oral', 'Inhibits COX-2 expression via NF-κB suppression.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'COX2', 'moderate', 'oral', 'Inhibits COX-2 via AP-1 and NF-κB suppression.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),
  ('green_tea_egcg', 'COX2', 'moderate', 'oral', 'EGCG inhibits COX-2 and NF-κB (systematic review context).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A13"]'::jsonb),

  -- NLRP3
  ('iv_nac', 'NLRP3', 'moderate', 'iv', 'NAC replenishes glutathione; reduces ROS priming NLRP3 inflammasome.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('iv_vitamin_c', 'NLRP3', 'moderate', 'iv', 'Nrf2 / oxidative stress support; attenuates ROS-driven NLRP3 priming.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A27"]'::jsonb),
  ('curcumin', 'NLRP3', 'strong', 'oral', 'Polyphenols inhibit NLRP3 inflammasome assembly and IL-1β/IL-18 release.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('resveratrol', 'NLRP3', 'strong', 'oral', 'Polyphenol inhibits NLRP3 inflammasome (paired with curcumin in framework).', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('omega3_epa_dha', 'NLRP3', 'moderate', 'oral', 'EPA/DHA abolish NLRP3 activation via GPR120/β-arrestin-2 signaling.', true, true, 82, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),
  ('zinc', 'NLRP3', 'moderate', 'oral', 'RCT: decreased NLRP3 and caspase-1 expression.', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('alpha_lipoic_acid', 'NLRP3', 'moderate', 'oral', 'Reduces mitochondrial ROS priming NLRP3 inflammasome.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A12"]'::jsonb),

  -- CASP1
  ('iv_nac', 'CASP1', 'moderate', 'iv', 'Reduces oxidative stress driving NLRP3→CASP1 cascade.', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('zinc', 'CASP1', 'strong', 'oral', 'Placebo-controlled RCT: decreased caspase-1 expression with NLRP3 downregulation.', true, true, 87, 'marker_severity_points * evidence_weight * modality_match', '["A5"]'::jsonb),
  ('curcumin', 'CASP1', 'moderate', 'oral', 'Inhibits NLRP3→caspase-1→IL-1β cascade (NF-κB / inflammasome education).', true, true, 80, 'marker_severity_points * evidence_weight * modality_match', '["37","A23"]'::jsonb),
  ('resveratrol', 'CASP1', 'strong', 'oral', 'Polyphenol pair with curcumin: strong NLRP3 inflammasome inhibition in models.', true, true, 84, 'marker_severity_points * evidence_weight * modality_match', '["37"]'::jsonb),
  ('omega3_epa_dha', 'CASP1', 'moderate', 'oral', 'GPR120 signaling abolishes NLRP3 priming and caspase-1 activation.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A18"]'::jsonb),

  -- HMOX1
  ('iv_vitamin_c', 'HMOX1', 'moderate', 'iv', 'Activates Nrf2 response; HO-1 upregulation as cytoprotective response.', true, true, 78, 'marker_severity_points * evidence_weight * modality_match', '["A21"]'::jsonb),
  ('iv_nac', 'HMOX1', 'moderate', 'iv', 'Thiol replenishment supports Nrf2/HMOX1 cytoprotective axis.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A3"]'::jsonb),
  ('iv_glutathione', 'HMOX1', 'moderate', 'iv', 'Glutathione replenishment supports Nrf2/HMOX1 antioxidant axis.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["A2"]'::jsonb),
  ('sulforaphane', 'HMOX1', 'strong', 'oral', 'Potent dietary Nrf2 activator inducing HMOX1 (phase II enzyme).', true, true, 92, 'marker_severity_points * evidence_weight * modality_match', '["23"]'::jsonb),
  ('curcumin', 'HMOX1', 'moderate', 'oral', 'Nrf2/HO-1 activation (oral bioavailability limits human HMOX1 specificity).', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["A23"]'::jsonb),
  ('resveratrol', 'HMOX1', 'moderate', 'oral', 'Induces HMOX1 via Nrf2 and Sirt1 activation.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["6"]'::jsonb),

  -- LDHA
  ('iv_b_vitamin_complex', 'LDHA', 'moderate', 'iv', 'Thiamine deficiency elevates LDH-A; B-vit supports PDH and aerobic metabolism.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["R35"]'::jsonb),
  ('curcumin_quercetin_polyphenol', 'LDHA', 'moderate', 'oral', 'Polyphenol blend reduces LDHA activity and lactate in exercise recovery contexts.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["R28"]'::jsonb),
  ('coq10', 'LDHA', 'moderate', 'oral', 'Supports mitochondrial aerobic metabolism; reduces reliance on LDH-driven glycolysis.', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["R33"]'::jsonb),

  -- LDHB
  ('iv_b_vitamin_complex', 'LDHB', 'moderate', 'iv', 'B-vitamins support pyruvate dehydrogenase and LDH-B lactate recycling.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["R35"]'::jsonb),
  ('coq10', 'LDHB', 'moderate', 'oral', 'Supports electron transport and aerobic metabolism with LDH-B function.', true, true, 68, 'marker_severity_points * evidence_weight * modality_match', '["R33"]'::jsonb),

  -- MMP9
  ('curcumin', 'MMP9', 'moderate', 'oral', 'Inhibits NF-κB–driven MMP-9 transcription (PBMC / IκB-α protection).', true, true, 76, 'marker_severity_points * evidence_weight * modality_match', '["RA17"]'::jsonb),
  ('resveratrol', 'MMP9', 'moderate', 'oral', 'Suppresses MMP-9 via NF-κB and AP-1 inhibition.', true, true, 74, 'marker_severity_points * evidence_weight * modality_match', '["RA20"]'::jsonb),
  ('omega3_epa_dha', 'MMP9', 'moderate', 'oral', 'Reduces MMP-9 in inflammatory contexts via prostaglandin/NF-κB modulation.', true, true, 72, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb),

  -- CD163
  ('omega3_epa_dha', 'CD163', 'moderate', 'oral', 'Promotes M2 macrophage polarization; CD163 as resolution-phase marker.', true, true, 70, 'marker_severity_points * evidence_weight * modality_match', '["16"]'::jsonb)
on conflict (compound_code, marker_code, modality) do update set
  evidence_grade = excluded.evidence_grade,
  mechanism_clinical_basis = excluded.mechanism_clinical_basis,
  supports_marker_card = excluded.supports_marker_card,
  supports_top5 = excluded.supports_top5,
  rank_weight = excluded.rank_weight,
  aggregation_score_formula = excluded.aggregation_score_formula,
  reference_codes = excluded.reference_codes,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- intervention_config: marker_to_compounds index (documentation / admin mirror)
-- ---------------------------------------------------------------------------
do $cfg$
begin
  if to_regclass('public.intervention_config') is null then
    raise notice '019: intervention_config missing';
  elsif exists (
    select 1 from public.intervention_config
    where partner_id is null and config_key = 'ixg_supplementation_framework'
  ) then
    update public.intervention_config
    set config_value = jsonb_set(
      config_value,
      '{marker_to_compounds}',
      jsonb_build_object(
        'IL6', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'curcumin', 'omega3_epa_dha', 'alpha_lipoic_acid', 'resveratrol', 'zinc', 'magnesium_glycinate'
        ),
        'TNFA', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'resveratrol', 'curcumin', 'omega3_epa_dha', 'alpha_lipoic_acid', 'zinc', 'magnesium_glycinate'
        ),
        'IL1B', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'curcumin', 'resveratrol', 'omega3_epa_dha', 'vitamin_d3', 'zinc'
        ),
        'IL8', jsonb_build_array(
          'iv_vitamin_c', 'iv_omega3_lipid_emulsion', 'omega3_epa_dha', 'curcumin', 'zinc'
        ),
        'IL10', jsonb_build_array(
          'iv_vitamin_c', 'omega3_epa_dha', 'probiotics_gut_microbiome'
        ),
        'IL17', jsonb_build_array(
          'vitamin_d3', 'omega3_epa_dha', 'curcumin'
        ),
        'IL18', jsonb_build_array(
          'nad_precursor_nr_nmn', 'omega3_epa_dha', 'alpha_lipoic_acid', 'curcumin'
        ),
        'CRP', jsonb_build_array(
          'iv_vitamin_c', 'iv_glutathione', 'iv_omega3_lipid_emulsion', 'omega3_epa_dha', 'curcumin', 'alpha_lipoic_acid', 'vitamin_d3', 'zinc', 'magnesium_glycinate', 'probiotics_gut_microbiome'
        ),
        'IFNG', jsonb_build_array(
          'curcumin', 'omega3_epa_dha', 'vitamin_d3'
        ),
        'MCP1', jsonb_build_array(
          'omega3_epa_dha', 'curcumin', 'resveratrol'
        ),
        'TLR4', jsonb_build_array(
          'zinc', 'curcumin', 'omega3_epa_dha', 'probiotics_gut_microbiome'
        ),
        'NOS2', jsonb_build_array(
          'iv_vitamin_c', 'iv_glutathione', 'alpha_lipoic_acid', 'curcumin', 'resveratrol'
        ),
        'COX2', jsonb_build_array(
          'iv_vitamin_c', 'omega3_epa_dha', 'curcumin', 'resveratrol', 'green_tea_egcg'
        ),
        'NLRP3', jsonb_build_array(
          'iv_nac', 'iv_vitamin_c', 'curcumin', 'resveratrol', 'omega3_epa_dha', 'zinc', 'alpha_lipoic_acid'
        ),
        'CASP1', jsonb_build_array(
          'iv_nac', 'zinc', 'curcumin', 'resveratrol', 'omega3_epa_dha'
        ),
        'HMOX1', jsonb_build_array(
          'iv_vitamin_c', 'iv_nac', 'iv_glutathione', 'sulforaphane', 'curcumin', 'resveratrol'
        ),
        'LDHA', jsonb_build_array(
          'iv_b_vitamin_complex', 'curcumin_quercetin_polyphenol', 'coq10'
        ),
        'LDHB', jsonb_build_array(
          'iv_b_vitamin_complex', 'coq10'
        ),
        'MMP9', jsonb_build_array(
          'curcumin', 'resveratrol', 'omega3_epa_dha'
        ),
        'CD163', jsonb_build_array(
          'omega3_epa_dha'
        )
      )
    )
    where partner_id is null
      and config_key = 'ixg_supplementation_framework';
  end if;
end $cfg$;

-- --- unified_inflammation: lens copy refresh (migration 020) ---
-- Patient-facing lens copy aligned with docs/v2 Metabolic Adaptation Lens reference + athletic framing.
-- Catalog snapshots use unified_inflammation config_version = 2.0.0 (linked from 2.1.0 tests via unifiedConfigCatalog).

begin;

set local search_path to unified_inflammation, public;

update lenses
set description_md = $_$
**Metabolic Adaptation lens** synthesizes two questions from the same CoreSignals biomarkers:

1. **Fuel preference:** Is metabolism leaning oxidative / flexible vs glycolytic — represented by the LDHA/LDHB ratio context.

2. **Inflammatory load:** Is systemic inflammation elevated in patterns associated with metabolic strain, adipose-associated signaling, or weight-management difficulty — summarized in the inflammatory score.

IL-10 is interpreted as a **contextual modifier**: it can reflect active counter-regulation when raised with other inflammatory signals, or a distinct immune-blunting picture when elevated without those drivers. Educational interpretation only.
$_$
where tenant_id = 'tenant_ixg'
  and config_version = '2.0.0'
  and lens_code = 'weight_loss_metabolic_adaptation';

update lenses
set description_md = $_$
**Athletic performance & recovery** framing for training load and adaptation: emphasizes inflammatory balance, oxidative resilience, mitochondrial efficiency (including lactate-enzyme context), tissue remodeling, and readiness between sessions. Interpretation is educational and complements workload monitoring literature — not a substitute for clinical or coaching evaluation.
$_$
where tenant_id = 'tenant_ixg'
  and config_version = '2.0.0'
  and lens_code = 'athletic_performance';

commit;
