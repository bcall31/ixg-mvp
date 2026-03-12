-- Intervention Library + Scoring Rubric (PWA v1.0 MVP)
-- Run via Supabase SQL editor or: psql $DATABASE_URL -f supabase/scripts/intervention-library.sql
-- Requires: partners table (existing). Creates reference + editable tables and seeds from PDF spec.

-- =============================================================================
-- 1. RANGE TYPES & BANDS (marker-level: fold change, LDHA:LDHB ratio)
-- =============================================================================

CREATE TABLE IF NOT EXISTS range_types (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  unit_type TEXT NOT NULL,
  reference_low NUMERIC NOT NULL,
  reference_high NUMERIC NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS range_bands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  range_type_id TEXT NOT NULL REFERENCES range_types(id) ON DELETE CASCADE,
  band_id TEXT NOT NULL,
  label TEXT NOT NULL,
  low_inclusive NUMERIC,
  high_inclusive NUMERIC,
  low_exclusive NUMERIC,
  high_exclusive NUMERIC,
  meaning_md TEXT,
  severity_points SMALLINT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (range_type_id, band_id)
);

CREATE INDEX IF NOT EXISTS idx_range_bands_range_type ON range_bands(range_type_id);

-- =============================================================================
-- 2. SCORE BANDS (0–100 app-facing bands)
-- =============================================================================

CREATE TABLE IF NOT EXISTS score_bands (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  low_inclusive INT NOT NULL,
  high_inclusive INT NOT NULL,
  ui_badge TEXT NOT NULL,
  meaning_md TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- 3. INTERVENTION TAXONOMY (categories + subcategories)
-- =============================================================================

CREATE TABLE IF NOT EXISTS intervention_categories (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  allowed_in_v1 BOOLEAN NOT NULL DEFAULT true,
  requires_modalities_disclaimer BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS intervention_subcategories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id TEXT NOT NULL REFERENCES intervention_categories(id) ON DELETE CASCADE,
  sub_id TEXT NOT NULL,
  label TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (category_id, sub_id)
);

CREATE INDEX IF NOT EXISTS idx_intervention_subcategories_category ON intervention_subcategories(category_id);

-- =============================================================================
-- 4. BAND → INTERVENTION RULES (progressive disclosure)
-- =============================================================================

CREATE TABLE IF NOT EXISTS band_intervention_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  score_band_id TEXT NOT NULL REFERENCES score_bands(id) ON DELETE CASCADE,
  max_categories_to_show INT NOT NULL,
  include_modalities TEXT NOT NULL,
  include_supplements TEXT NOT NULL,
  cta_strength TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (score_band_id)
);

CREATE TABLE IF NOT EXISTS band_rule_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  band_rule_id UUID NOT NULL REFERENCES band_intervention_rules(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES intervention_categories(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (band_rule_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_band_rule_categories_rule ON band_rule_categories(band_rule_id);

-- =============================================================================
-- 5. PANEL / MODULE MAPPING
-- =============================================================================

CREATE TABLE IF NOT EXISTS panel_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  panel_type TEXT NOT NULL CHECK (panel_type IN ('APX', 'TAI', 'WLR')),
  module_id TEXT NOT NULL,
  label TEXT NOT NULL,
  range_type_id TEXT NOT NULL REFERENCES range_types(id) ON DELETE RESTRICT,
  marker_ids JSONB NOT NULL DEFAULT '[]',
  notes_md TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (panel_type, module_id)
);

CREATE INDEX IF NOT EXISTS idx_panel_modules_panel_type ON panel_modules(panel_type);

CREATE TABLE IF NOT EXISTS panel_module_domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  panel_module_id UUID NOT NULL REFERENCES panel_modules(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES intervention_categories(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (panel_module_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_panel_module_domains_module ON panel_module_domains(panel_module_id);

-- =============================================================================
-- 6. EDITABLE INTERVENTION CONTENT (admin-managed)
-- =============================================================================

CREATE TABLE IF NOT EXISTS interventions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID REFERENCES partners(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES intervention_categories(id) ON DELETE CASCADE,
  subcategory_id UUID REFERENCES intervention_subcategories(id) ON DELETE SET NULL,
  label TEXT,
  bullets JSONB NOT NULL DEFAULT '[]',
  disclaimer_md TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interventions_partner_category ON interventions(partner_id, category_id);
CREATE INDEX IF NOT EXISTS idx_interventions_category_subcategory ON interventions(category_id, subcategory_id);
CREATE INDEX IF NOT EXISTS idx_interventions_active ON interventions(is_active) WHERE is_active = true;

-- =============================================================================
-- 7. OPTIONAL: INTERVENTION CONFIG (content_templates, cta_defaults, ui_rules)
-- =============================================================================

CREATE TABLE IF NOT EXISTS intervention_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID REFERENCES partners(id) ON DELETE CASCADE,
  config_key TEXT NOT NULL,
  config_value JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (partner_id, config_key)
);

CREATE INDEX IF NOT EXISTS idx_intervention_config_partner ON intervention_config(partner_id);

-- =============================================================================
-- 8. RLS
-- =============================================================================

ALTER TABLE range_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE range_bands ENABLE ROW LEVEL SECURITY;
ALTER TABLE score_bands ENABLE ROW LEVEL SECURITY;
ALTER TABLE intervention_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE intervention_subcategories ENABLE ROW LEVEL SECURITY;
ALTER TABLE band_intervention_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE band_rule_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE panel_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE panel_module_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE interventions ENABLE ROW LEVEL SECURITY;
ALTER TABLE intervention_config ENABLE ROW LEVEL SECURITY;

-- Reference tables: authenticated read-only (app + admin both read)
DROP POLICY IF EXISTS "range_types readable by authenticated" ON range_types;
CREATE POLICY "range_types readable by authenticated"
  ON range_types FOR SELECT TO authenticated USING (true);

CREATE POLICY "range_bands readable by authenticated"
  ON range_bands FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "score_bands readable by authenticated" ON score_bands;
CREATE POLICY "score_bands readable by authenticated"
  ON score_bands FOR SELECT TO authenticated USING (true);

CREATE POLICY "intervention_categories readable by authenticated"
  ON intervention_categories FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "intervention_subcategories readable by authenticated" ON intervention_subcategories;
CREATE POLICY "intervention_subcategories readable by authenticated"
  ON intervention_subcategories FOR SELECT TO authenticated USING (true);

CREATE POLICY "band_intervention_rules readable by authenticated"
  ON band_intervention_rules FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "band_rule_categories readable by authenticated" ON band_rule_categories;
CREATE POLICY "band_rule_categories readable by authenticated"
  ON band_rule_categories FOR SELECT TO authenticated USING (true);

CREATE POLICY "panel_modules readable by authenticated"
  ON panel_modules FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "panel_module_domains readable by authenticated" ON panel_module_domains;
CREATE POLICY "panel_module_domains readable by authenticated"
  ON panel_module_domains FOR SELECT TO authenticated USING (true);

-- interventions: admins full CRUD; providers read/update for their partner; patients read only (via app)
CREATE POLICY "interventions readable by authenticated"
  ON interventions FOR SELECT TO authenticated USING (true);

CREATE POLICY "interventions insert by admin"
  ON interventions FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "interventions update by admin"
  ON interventions FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "interventions delete by admin"
  ON interventions FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- intervention_config: same pattern
DROP POLICY IF EXISTS "intervention_config readable by authenticated" ON intervention_config;
CREATE POLICY "intervention_config readable by authenticated"
  ON intervention_config FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "intervention_config insert by admin" ON intervention_config;
CREATE POLICY "intervention_config insert by admin"
  ON intervention_config FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

DROP POLICY IF EXISTS "intervention_config update by admin" ON intervention_config;
CREATE POLICY "intervention_config update by admin"
  ON intervention_config FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

DROP POLICY IF EXISTS "intervention_config delete by admin" ON intervention_config;
CREATE POLICY "intervention_config delete by admin"
  ON intervention_config FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- =============================================================================
-- 9. SEED: range_types
-- =============================================================================

INSERT INTO range_types (id, label, unit_type, reference_low, reference_high)
VALUES
  ('fold_change', 'Fold change (0–1.4 ref)', 'fold_change', 0.0, 1.4),
  ('ratio_ldha_ldhb', 'LDHA:LDHB Ratio', 'ratio', 0.1, 1.2)
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  unit_type = EXCLUDED.unit_type,
  reference_low = EXCLUDED.reference_low,
  reference_high = EXCLUDED.reference_high,
  updated_at = now();

-- =============================================================================
-- 10. SEED: range_bands (fold_change)
-- =============================================================================

INSERT INTO range_bands (range_type_id, band_id, label, low_inclusive, high_inclusive, low_exclusive, high_exclusive, meaning_md, severity_points, sort_order)
VALUES
  ('fold_change', 'fc_in_range', 'In Range', 0.0, 1.4, NULL, NULL, 'Within the reference range used in iXG reports.', 0, 1),
  ('fold_change', 'fc_mild', 'Mild Elevation', NULL, NULL, 1.4, 2.0, 'Slightly above the report reference range. Single results can vary; trends over time may be more informative.', 1, 2),
  ('fold_change', 'fc_moderate', 'Moderate Elevation', NULL, NULL, 2.0, 4.0, 'Clearly above the report reference range. Many individuals prioritize fundamentals and consider a partner results review.', 2, 3),
  ('fold_change', 'fc_high', 'High Elevation', NULL, NULL, 4.0, 999999, 'Strong elevation relative to the report reference range. Consider discussing with a licensed professional and planning follow-up measurement.', 3, 4)
ON CONFLICT (range_type_id, band_id) DO UPDATE SET
  label = EXCLUDED.label,
  low_inclusive = EXCLUDED.low_inclusive,
  high_inclusive = EXCLUDED.high_inclusive,
  low_exclusive = EXCLUDED.low_exclusive,
  high_exclusive = EXCLUDED.high_exclusive,
  meaning_md = EXCLUDED.meaning_md,
  severity_points = EXCLUDED.severity_points,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- range_bands for ratio_ldha_ldhb
INSERT INTO range_bands (range_type_id, band_id, label, low_inclusive, high_inclusive, low_exclusive, high_exclusive, meaning_md, severity_points, sort_order)
VALUES
  ('ratio_ldha_ldhb', 'ratio_in_range', 'In Range', 0.1, 1.2, NULL, NULL, 'Within reference range for this report indicator.', 0, 1),
  ('ratio_ldha_ldhb', 'ratio_mild', 'Mild Shift', NULL, NULL, 1.2, 1.4, 'Mild shift in this indicator relative to reference. Consider focusing on foundational lifestyle domains and monitoring trends.', 1, 2),
  ('ratio_ldha_ldhb', 'ratio_moderate', 'Moderate Shift', NULL, NULL, 1.4, 1.7, 'Moderate shift relative to reference. Many individuals prioritize sleep, training balance, nutrition patterns, and recovery.', 2, 3),
  ('ratio_ldha_ldhb', 'ratio_high', 'High Shift', NULL, NULL, 1.7, 999999, 'Higher shift relative to reference. Consider a results review and follow-up measurement timing.', 3, 4)
ON CONFLICT (range_type_id, band_id) DO UPDATE SET
  label = EXCLUDED.label,
  meaning_md = EXCLUDED.meaning_md,
  severity_points = EXCLUDED.severity_points,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- =============================================================================
-- 11. SEED: score_bands (0–100)
-- =============================================================================

INSERT INTO score_bands (id, label, low_inclusive, high_inclusive, ui_badge, meaning_md, sort_order)
VALUES
  ('s_in_range', 'In Range / Low Signal', 0, 24, 'In Range', 'Overall pattern appears within typical variation relative to reference in this report format.', 1),
  ('s_mild', 'Mild Elevation', 25, 49, 'Mild', 'Some signals are above reference. Many individuals focus on foundational lifestyle domains and trend monitoring.', 2),
  ('s_elevated', 'Elevated Pattern', 50, 74, 'Elevated', 'More signals are above reference and/or by greater magnitude. Consider prioritizing fundamentals and a partner review if helpful.', 3),
  ('s_high', 'Highly Elevated Pattern', 75, 100, 'High', 'Strong pattern relative to reference. Consider discussing with a licensed professional and planning follow-up measurement.', 4)
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  low_inclusive = EXCLUDED.low_inclusive,
  high_inclusive = EXCLUDED.high_inclusive,
  ui_badge = EXCLUDED.ui_badge,
  meaning_md = EXCLUDED.meaning_md,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- =============================================================================
-- 12. SEED: intervention_categories (11 categories)
-- =============================================================================

INSERT INTO intervention_categories (id, label, allowed_in_v1, requires_modalities_disclaimer, sort_order)
VALUES
  ('sleep_circadian', 'Sleep & Circadian', true, false, 1),
  ('stress_regulation', 'Stress Regulation / Autonomic Practices', true, false, 2),
  ('nutrition_patterns', 'Nutrition Patterns', true, false, 3),
  ('hydration_electrolytes', 'Hydration & Electrolytes', true, false, 4),
  ('training_movement', 'Training Load & Movement', true, false, 5),
  ('recovery_tissue', 'Recovery & Tissue Support', true, false, 6),
  ('oxidative_balance', 'Oxidative Balance (Education-Only)', true, false, 7),
  ('immune_balance', 'Immune Balance (Education-Only)', true, false, 8),
  ('supplement_education', 'Supplements & Nutrients (Education-Only; No Dosing)', true, true, 9),
  ('modalities_services', 'Modalities & Wellness Services (Education-Only)', true, true, 10),
  ('partner_services', 'Partner Services', true, false, 11)
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  allowed_in_v1 = EXCLUDED.allowed_in_v1,
  requires_modalities_disclaimer = EXCLUDED.requires_modalities_disclaimer,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- =============================================================================
-- 13. SEED: intervention_subcategories (per PDF taxonomy)
-- =============================================================================

INSERT INTO intervention_subcategories (category_id, sub_id, label, sort_order)
VALUES
  ('sleep_circadian', 'sleep_schedule', 'Sleep schedule consistency', 1),
  ('sleep_circadian', 'sleep_duration', 'Sleep duration basics', 2),
  ('sleep_circadian', 'morning_light', 'Morning light exposure', 3),
  ('sleep_circadian', 'evening_light', 'Evening light & screen hygiene', 4),
  ('sleep_circadian', 'wind_down', 'Wind-down routine', 5),
  ('sleep_circadian', 'sleep_environment', 'Sleep environment (cool/dark/quiet)', 6),
  ('stress_regulation', 'paced_breathing', 'Paced breathing / breathwork', 1),
  ('stress_regulation', 'mindfulness', 'Mindfulness / meditation', 2),
  ('stress_regulation', 'somatic', 'Somatic downshift practices', 3),
  ('stress_regulation', 'journaling', 'Journaling / decompression', 4),
  ('stress_regulation', 'nature_time', 'Nature exposure', 5),
  ('stress_regulation', 'social_connection', 'Social connection routines', 6),
  ('nutrition_patterns', 'protein_adequacy', 'Protein adequacy (food-first)', 1),
  ('nutrition_patterns', 'fiber', 'Fiber emphasis', 2),
  ('nutrition_patterns', 'ultra_processed', 'Ultra-processed food reduction', 3),
  ('nutrition_patterns', 'omega3_foods', 'Omega-3-rich foods (food-first)', 4),
  ('nutrition_patterns', 'polyphenols', 'Polyphenol-rich foods', 5),
  ('nutrition_patterns', 'meal_timing', 'Meal timing consistency', 6),
  ('nutrition_patterns', 'alcohol_moderation', 'Alcohol moderation', 7),
  ('nutrition_patterns', 'caffeine_timing', 'Caffeine timing', 8),
  ('hydration_electrolytes', 'daily_hydration', 'Daily hydration habits', 1),
  ('hydration_electrolytes', 'training_hydration', 'Training-day hydration plan (education)', 2),
  ('hydration_electrolytes', 'electrolytes', 'Electrolyte support (education)', 3),
  ('training_movement', 'aerobic_base', 'Easy aerobic base sessions', 1),
  ('training_movement', 'intervals', 'Interval intensity management', 2),
  ('training_movement', 'resistance', 'Resistance training consistency', 3),
  ('training_movement', 'mobility', 'Mobility work', 4),
  ('training_movement', 'steps_neat', 'Steps / NEAT', 5),
  ('training_movement', 'deload', 'Deload & recovery weeks (education)', 6),
  ('recovery_tissue', 'recovery_days', 'Recovery day planning', 1),
  ('recovery_tissue', 'sauna', 'Heat exposure / sauna (general wellness)', 2),
  ('recovery_tissue', 'cold', 'Cold exposure (general wellness)', 3),
  ('recovery_tissue', 'compression', 'Compression (boots/sleeves)', 4),
  ('recovery_tissue', 'contrast', 'Contrast therapy', 5),
  ('recovery_tissue', 'massage', 'Massage / bodywork', 6),
  ('recovery_tissue', 'restorative_yoga', 'Restorative yoga / stretching', 7),
  ('oxidative_balance', 'antioxidant_foods', 'Food-based antioxidant patterns', 1),
  ('oxidative_balance', 'reduce_load', 'Reduce recovery debt (education)', 2),
  ('oxidative_balance', 'environmental_stressors', 'Environmental stressor reduction (education)', 3),
  ('immune_balance', 'sleep_stress_foundation', 'Sleep + stress fundamentals', 1),
  ('immune_balance', 'training_balance', 'Training load balance', 2),
  ('immune_balance', 'nutrition_quality', 'Nutrition quality basics', 3),
  ('supplement_education', 'omega3_category', 'Omega-3 category', 1),
  ('supplement_education', 'vitamin_d_category', 'Vitamin D category', 2),
  ('supplement_education', 'magnesium_category', 'Magnesium category', 3),
  ('supplement_education', 'zinc_category', 'Zinc category', 4),
  ('supplement_education', 'curcumin_category', 'Curcumin category', 5),
  ('supplement_education', 'sulforaphane_category', 'Sulforaphane / broccoli sprout category', 6),
  ('supplement_education', 'coq10_category', 'CoQ10 category', 7),
  ('supplement_education', 'collagen_category', 'Collagen peptides category', 8),
  ('supplement_education', 'nac_category', 'NAC category', 9),
  ('modalities_services', 'iv_hydration', 'IV therapy / hydration (education)', 1),
  ('modalities_services', 'light_therapy', 'Light therapy / photobiomodulation (education)', 2),
  ('modalities_services', 'cryotherapy', 'Cryotherapy (education)', 3),
  ('modalities_services', 'pemf', 'PEMF (education)', 4),
  ('modalities_services', 'sauna_modality', 'Sauna / infrared (education)', 5),
  ('modalities_services', 'vagal_devices', 'Vagal stimulation devices (education)', 6),
  ('partner_services', 'results_review', 'Results review consult', 1),
  ('partner_services', 'coaching_session', 'Coaching session', 2),
  ('partner_services', 'nutrition_coaching', 'Nutrition coaching session', 3),
  ('partner_services', 'training_consult', 'Training load consult', 4),
  ('partner_services', 'retest_planning', 'Retest scheduling / membership', 5)
ON CONFLICT (category_id, sub_id) DO UPDATE SET
  label = EXCLUDED.label,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- =============================================================================
-- 14. SEED: band_intervention_rules + band_rule_categories
-- =============================================================================

-- Create rules (one per score band), then link categories.
INSERT INTO band_intervention_rules (score_band_id, max_categories_to_show, include_modalities, include_supplements, cta_strength)
VALUES
  ('s_in_range', 2, 'false', 'false', 'light'),
  ('s_mild', 3, 'false', 'education_only_limited', 'light'),
  ('s_elevated', 5, 'optional_section', 'education_only', 'medium'),
  ('s_high', 6, 'true', 'education_only', 'strong')
ON CONFLICT (score_band_id) DO UPDATE SET
  max_categories_to_show = EXCLUDED.max_categories_to_show,
  include_modalities = EXCLUDED.include_modalities,
  include_supplements = EXCLUDED.include_supplements,
  cta_strength = EXCLUDED.cta_strength,
  updated_at = now();

-- s_in_range: sleep_circadian, training_movement
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'sleep_circadian', 1 FROM band_intervention_rules WHERE score_band_id = 's_in_range'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'training_movement', 2 FROM band_intervention_rules WHERE score_band_id = 's_in_range'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;

-- s_mild: sleep_circadian, nutrition_patterns, training_movement
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'sleep_circadian', 1 FROM band_intervention_rules WHERE score_band_id = 's_mild'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'nutrition_patterns', 2 FROM band_intervention_rules WHERE score_band_id = 's_mild'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'training_movement', 3 FROM band_intervention_rules WHERE score_band_id = 's_mild'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;

-- s_elevated: sleep_circadian, stress_regulation, nutrition_patterns, hydration_electrolytes, recovery_tissue
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'sleep_circadian', 1 FROM band_intervention_rules WHERE score_band_id = 's_elevated'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'stress_regulation', 2 FROM band_intervention_rules WHERE score_band_id = 's_elevated'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'nutrition_patterns', 3 FROM band_intervention_rules WHERE score_band_id = 's_elevated'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'hydration_electrolytes', 4 FROM band_intervention_rules WHERE score_band_id = 's_elevated'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'recovery_tissue', 5 FROM band_intervention_rules WHERE score_band_id = 's_elevated'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;

-- s_high: sleep_circadian, stress_regulation, nutrition_patterns, hydration_electrolytes, training_movement, recovery_tissue
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'sleep_circadian', 1 FROM band_intervention_rules WHERE score_band_id = 's_high'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'stress_regulation', 2 FROM band_intervention_rules WHERE score_band_id = 's_high'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'nutrition_patterns', 3 FROM band_intervention_rules WHERE score_band_id = 's_high'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'hydration_electrolytes', 4 FROM band_intervention_rules WHERE score_band_id = 's_high'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'training_movement', 5 FROM band_intervention_rules WHERE score_band_id = 's_high'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;
INSERT INTO band_rule_categories (band_rule_id, category_id, sort_order)
SELECT id, 'recovery_tissue', 6 FROM band_intervention_rules WHERE score_band_id = 's_high'
ON CONFLICT (band_rule_id, category_id) DO NOTHING;

-- =============================================================================
-- 15. SEED: panel_modules + panel_module_domains (APX, TAI, WLR)
-- =============================================================================

-- APX modules
INSERT INTO panel_modules (panel_type, module_id, label, range_type_id, marker_ids, notes_md, sort_order)
VALUES
  ('APX', 'apx_inflammatory_control', 'Inflammatory Control (Education-Only)', 'fold_change',
   '["IL6","TNFA","IL1B","IL10","IL18","CRP","IL8","CD163","TLR4"]'::jsonb,
   'Groups common inflammatory signaling markers shown in APX report tables.', 1),
  ('APX', 'apx_mitochondrial_efficiency', 'Mitochondrial Efficiency (Education-Only)', 'fold_change',
   '["LDHA","LDHB","HMOX1"]'::jsonb,
   'Mitochondrial/energy metabolism indicators shown in APX report tables.', 2),
  ('APX', 'apx_tissue_remodeling', 'Tissue Remodeling & Structural Integrity (Education-Only)', 'fold_change',
   '["TGFB1","COL1A1","MMP9","TIMP1"]'::jsonb,
   'Connective tissue/repair markers listed in APX report.', 3),
  ('APX', 'apx_oxidative_immune_resilience', 'Oxidative Stress & Immune Resilience (Education-Only)', 'fold_change',
   '["NLRP3","COX2","NOS2"]'::jsonb,
   'Markers referenced as oxidative/immune stress indicators in APX report.', 4)
ON CONFLICT (panel_type, module_id) DO UPDATE SET
  label = EXCLUDED.label,
  range_type_id = EXCLUDED.range_type_id,
  marker_ids = EXCLUDED.marker_ids,
  notes_md = EXCLUDED.notes_md,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- APX module domains (primary_domains order)
INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('sleep_circadian', 1), ('nutrition_patterns', 2), ('hydration_electrolytes', 3), ('training_movement', 4), ('stress_regulation', 5)) AS t(c, ord)
WHERE pm.panel_type = 'APX' AND pm.module_id = 'apx_inflammatory_control'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('training_movement', 1), ('recovery_tissue', 2), ('sleep_circadian', 3), ('nutrition_patterns', 4)) AS t(c, ord)
WHERE pm.panel_type = 'APX' AND pm.module_id = 'apx_mitochondrial_efficiency'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('recovery_tissue', 1), ('training_movement', 2), ('sleep_circadian', 3), ('nutrition_patterns', 4)) AS t(c, ord)
WHERE pm.panel_type = 'APX' AND pm.module_id = 'apx_tissue_remodeling'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('sleep_circadian', 1), ('stress_regulation', 2), ('nutrition_patterns', 3), ('oxidative_balance', 4), ('recovery_tissue', 5)) AS t(c, ord)
WHERE pm.panel_type = 'APX' AND pm.module_id = 'apx_oxidative_immune_resilience'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

-- TAI modules
INSERT INTO panel_modules (panel_type, module_id, label, range_type_id, marker_ids, notes_md, sort_order)
VALUES
  ('TAI', 'tai_immune_activation', 'Immune System Activation (Education-Only)', 'fold_change',
   '["MCP1","CD163","IL8","IL17","IFNG","NLRP3","CASP1"]'::jsonb,
   'Immune activation markers shown in TAI report tables.', 1),
  ('TAI', 'tai_inflammation', 'Inflammation (Education-Only)', 'fold_change',
   '["IL1B","IL6","IL10","TNFA","TGFB1","CRP"]'::jsonb,
   'Inflammation markers shown in TAI report tables.', 2),
  ('TAI', 'tai_oxidative_metabolic_stress', 'Oxidative & Metabolic Stress (Education-Only)', 'fold_change',
   '["HMOX1","COX2","NOS2","LDHA","LDHB","CYCS"]'::jsonb,
   'Oxidative + metabolic stress markers shown in TAI report tables.', 3)
ON CONFLICT (panel_type, module_id) DO UPDATE SET
  label = EXCLUDED.label,
  range_type_id = EXCLUDED.range_type_id,
  marker_ids = EXCLUDED.marker_ids,
  notes_md = EXCLUDED.notes_md,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('sleep_circadian', 1), ('stress_regulation', 2), ('nutrition_patterns', 3), ('immune_balance', 4), ('recovery_tissue', 5)) AS t(c, ord)
WHERE pm.panel_type = 'TAI' AND pm.module_id = 'tai_immune_activation'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('sleep_circadian', 1), ('stress_regulation', 2), ('nutrition_patterns', 3), ('hydration_electrolytes', 4)) AS t(c, ord)
WHERE pm.panel_type = 'TAI' AND pm.module_id = 'tai_inflammation'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('sleep_circadian', 1), ('stress_regulation', 2), ('oxidative_balance', 3), ('nutrition_patterns', 4), ('recovery_tissue', 5)) AS t(c, ord)
WHERE pm.panel_type = 'TAI' AND pm.module_id = 'tai_oxidative_metabolic_stress'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

-- WLR modules
INSERT INTO panel_modules (panel_type, module_id, label, range_type_id, marker_ids, notes_md, sort_order)
VALUES
  ('WLR', 'wlr_metabolic_flexibility', 'Metabolic Flexibility (Education-Only)', 'ratio_ldha_ldhb',
   '["LDHA_LDHB_RATIO"]'::jsonb,
   'WLR report includes LDHA:LDHB ratio with reference 0.1–1.2.', 1),
  ('WLR', 'wlr_systemic_inflammation', 'Systemic Inflammation (Education-Only)', 'fold_change',
   '["CRP","IL1RA"]'::jsonb,
   'WLR report tables include CRP and IL-1Ra.', 2),
  ('WLR', 'wlr_adipose_inflammation', 'Adipose-Associated Inflammation (Education-Only)', 'fold_change',
   '["IL6","TNFA","NLRP3"]'::jsonb,
   'WLR report includes IL-6, TNF-α, NLRP3.', 3),
  ('WLR', 'wlr_oxidative_metabolic_stress', 'Oxidative / Metabolic Stress (Education-Only)', 'fold_change',
   '["HMOX1"]'::jsonb,
   'WLR report includes HMOX1.', 4)
ON CONFLICT (panel_type, module_id) DO UPDATE SET
  label = EXCLUDED.label,
  range_type_id = EXCLUDED.range_type_id,
  marker_ids = EXCLUDED.marker_ids,
  notes_md = EXCLUDED.notes_md,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('training_movement', 1), ('nutrition_patterns', 2), ('sleep_circadian', 3), ('recovery_tissue', 4)) AS t(c, ord)
WHERE pm.panel_type = 'WLR' AND pm.module_id = 'wlr_metabolic_flexibility'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('sleep_circadian', 1), ('nutrition_patterns', 2), ('stress_regulation', 3), ('hydration_electrolytes', 4)) AS t(c, ord)
WHERE pm.panel_type = 'WLR' AND pm.module_id = 'wlr_systemic_inflammation'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('nutrition_patterns', 1), ('training_movement', 2), ('sleep_circadian', 3), ('stress_regulation', 4)) AS t(c, ord)
WHERE pm.panel_type = 'WLR' AND pm.module_id = 'wlr_adipose_inflammation'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;

INSERT INTO panel_module_domains (panel_module_id, category_id, sort_order)
SELECT pm.id, c, ord FROM panel_modules pm,
  (VALUES ('sleep_circadian', 1), ('recovery_tissue', 2), ('oxidative_balance', 3), ('nutrition_patterns', 4)) AS t(c, ord)
WHERE pm.panel_type = 'WLR' AND pm.module_id = 'wlr_oxidative_metabolic_stress'
ON CONFLICT (panel_module_id, category_id) DO NOTHING;
