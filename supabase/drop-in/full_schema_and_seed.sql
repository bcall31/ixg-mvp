-- =============================================================================
-- iXG BioSignals Companion — FULL SCHEMA + SEEDS (drop-in)
-- =============================================================================
-- Source: concatenation of supabase/migrations/001–007 + scripts (see README).
-- Run against an EMPTY Postgres database (or new Supabase project) as a superuser
-- or via SQL Editor. Does NOT migrate auth.users, Storage files, or Edge Functions.
--
-- After run: create Storage bucket provider-assets if using logos; optionally
-- uncomment sections at end of this file for demo partner / PostgREST schema exposure.
-- =============================================================================

-- iXG PWA: profiles (extends auth.users), partners, tests, results, consents
-- Run with: supabase db push (or apply via Supabase dashboard SQL editor)

-- Custom types
CREATE TYPE app_role AS ENUM ('patient', 'provider', 'admin');

-- Partners (white-label config)
CREATE TABLE partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  logo_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#ffffff',
  accent_color TEXT,
  cta_consult_url TEXT,
  cta_retest_url TEXT,
  enabled_modules TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Profiles: one per auth user; links to partner and role
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL DEFAULT 'patient',
  partner_id UUID REFERENCES partners(id) ON DELETE SET NULL,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tests: one per panel draw / order
CREATE TABLE tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  panel_type TEXT NOT NULL CHECK (panel_type IN ('WLR', 'APX', 'TAI')),
  collection_date DATE NOT NULL,
  report_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  source TEXT CHECK (source IN ('lims', 'pdf')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tests_user_id ON tests(user_id);
CREATE INDEX idx_tests_partner_id ON tests(partner_id);
CREATE INDEX idx_tests_collection_date ON tests(collection_date DESC);

-- Results: canonical JSON per test (one row per test when ready)
CREATE TABLE results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES tests(id) ON DELETE CASCADE UNIQUE,
  canonical_result JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_results_test_id ON results(test_id);

-- Consents: track acceptance per user/partner
CREATE TABLE consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, partner_id)
);

-- RLS
ALTER TABLE partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE results ENABLE ROW LEVEL SECURITY;
ALTER TABLE consents ENABLE ROW LEVEL SECURITY;

-- Partners: readable by authenticated users (for nav/branding)
CREATE POLICY "Partners are viewable by authenticated users"
  ON partners FOR SELECT TO authenticated USING (true);

-- Profiles: users can read/update own profile
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
-- Insert profile on signup (handled by trigger or app)
CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- Tests: patients see own; providers see tests for users in same partner; admins see partner's tests
CREATE POLICY "Patients see own tests"
  ON tests FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'patient')
  );
CREATE POLICY "Providers see tests for same partner"
  ON tests FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = tests.partner_id
    )
  );
CREATE POLICY "Admins see partner tests"
  ON tests FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin' AND p.partner_id = tests.partner_id
    )
  );

-- Results: same as tests (via test_id)
CREATE POLICY "Patients see own results"
  ON results FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM tests t
      WHERE t.id = results.test_id AND t.user_id = auth.uid()
    )
  );
CREATE POLICY "Providers see results for same partner"
  ON results FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM tests t
      JOIN profiles p ON p.partner_id = t.partner_id AND p.id = auth.uid() AND p.role = 'provider'
      WHERE t.id = results.test_id
    )
  );
CREATE POLICY "Admins see partner results"
  ON results FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM tests t
      JOIN profiles p ON p.partner_id = t.partner_id AND p.id = auth.uid() AND p.role = 'admin'
      WHERE t.id = results.test_id
    )
  );

-- Consents: users see own
CREATE POLICY "Users can view own consents"
  ON consents FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users can insert own consent"
  ON consents FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- Trigger: create profile on signup (optional; or create in app)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE((NEW.raw_user_meta_data->>'role')::app_role, 'patient')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Run this only if you want auto profile creation (Supabase Auth sends raw_user_meta_data)
-- DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
-- CREATE TRIGGER on_auth_user_created
--   AFTER INSERT ON auth.users
--   FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Providers can update their own partner (branding, logo, CTAs, etc.)
CREATE POLICY "Providers can update own partner"
  ON partners FOR UPDATE TO authenticated
  USING (
    id = (SELECT partner_id FROM profiles WHERE id = auth.uid() AND role = 'provider')
  )
  WITH CHECK (
    id = (SELECT partner_id FROM profiles WHERE id = auth.uid() AND role = 'provider')
  );

-- Report forms + markers (fixed idempotent policy drops; replaces broken DO block in scripts/report-forms-and-markers.sql)

-- 1) Tables

CREATE TABLE IF NOT EXISTS report_forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type SMALLINT NOT NULL CHECK (type IN (1, 2, 3)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT report_forms_type_unique UNIQUE (type)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'markers'
  ) THEN
    CREATE TABLE markers (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      description TEXT,
      reference_range TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'markers' AND column_name = 'report_form_id'
  ) THEN
    ALTER TABLE markers DROP COLUMN report_form_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'markers' AND column_name = 'reference_range'
  ) THEN
    ALTER TABLE markers ADD COLUMN reference_range TEXT;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS panel_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  accession_number TEXT,
  dob DATE,
  sex TEXT,
  accession_date DATE,
  report_date DATE,
  sample_type TEXT,
  test_performed TEXT,
  methodology TEXT,
  provider_name TEXT,
  report_published_by TEXT,
  comments TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'panel_results' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE panel_results ADD COLUMN user_id UUID REFERENCES profiles(id) ON DELETE SET NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'panel_results' AND column_name = 'patient_name'
  ) THEN
    ALTER TABLE panel_results DROP COLUMN patient_name;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'panel_results' AND column_name = 'email'
  ) THEN
    ALTER TABLE panel_results ADD COLUMN email TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'panel_results' AND column_name = 'results_email_sent_at'
  ) THEN
    ALTER TABLE panel_results ADD COLUMN results_email_sent_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'panel_results' AND column_name = 'distribution_mode'
  ) THEN
    ALTER TABLE panel_results ADD COLUMN distribution_mode TEXT;
  END IF;
  UPDATE panel_results
    SET distribution_mode = 'individual_plus_provider'
    WHERE distribution_mode IS NULL;
  ALTER TABLE panel_results
    ALTER COLUMN distribution_mode SET NOT NULL,
    ALTER COLUMN distribution_mode SET DEFAULT 'individual_plus_provider';
END
$$;

ALTER TABLE panel_results
  DROP CONSTRAINT IF EXISTS panel_results_distribution_mode_check;
ALTER TABLE panel_results
  ADD CONSTRAINT panel_results_distribution_mode_check
  CHECK (distribution_mode IN ('provider_only','individual_plus_provider','individual_only'));

COMMENT ON COLUMN public.panel_results.distribution_mode IS
  'Who the report is distributed to: provider_only, individual_plus_provider, individual_only.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'discuss_with_provider_locked'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN discuss_with_provider_locked BOOLEAN NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'discuss_with_provider_locked_for_panel_id'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN discuss_with_provider_locked_for_panel_id UUID REFERENCES public.panel_results(id) ON DELETE SET NULL;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS panel_result_markers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  panel_result_id UUID NOT NULL REFERENCES panel_results(id) ON DELETE CASCADE,
  report_form_id UUID NOT NULL REFERENCES report_forms(id) ON DELETE CASCADE,
  marker_id UUID NOT NULL REFERENCES markers(id) ON DELETE CASCADE,
  fold_value NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS marker_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_form_id UUID NOT NULL REFERENCES report_forms(id) ON DELETE CASCADE,
  marker_id UUID NOT NULL REFERENCES markers(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT marker_map_unique_form_marker UNIQUE (report_form_id, marker_id)
);

-- 2) RLS + policies (idempotent)

ALTER TABLE report_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE markers ENABLE ROW LEVEL SECURITY;
ALTER TABLE marker_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE panel_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE panel_result_markers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "report_forms readable" ON report_forms;
DROP POLICY IF EXISTS "markers readable" ON markers;
DROP POLICY IF EXISTS "marker_map readable" ON marker_map;
DROP POLICY IF EXISTS "panel_results readable" ON panel_results;
DROP POLICY IF EXISTS "panel_result_markers readable" ON panel_result_markers;
DROP POLICY IF EXISTS "Admins manage report_forms" ON report_forms;
DROP POLICY IF EXISTS "Admins manage markers" ON markers;
DROP POLICY IF EXISTS "Admins manage marker_map" ON marker_map;
DROP POLICY IF EXISTS "Admins manage panel_results" ON panel_results;
DROP POLICY IF EXISTS "Admins manage panel_result_markers" ON panel_result_markers;

CREATE POLICY "report_forms readable"
  ON report_forms FOR SELECT TO authenticated USING (true);

CREATE POLICY "markers readable"
  ON markers FOR SELECT TO authenticated USING (true);

CREATE POLICY "marker_map readable"
  ON marker_map FOR SELECT TO authenticated USING (true);

CREATE POLICY "panel_results readable"
  ON panel_results FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

CREATE POLICY "panel_result_markers readable"
  ON panel_result_markers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM panel_results pr
      WHERE pr.id = panel_result_markers.panel_result_id
        AND (pr.user_id = auth.uid() OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
    )
  );

CREATE POLICY "Admins manage report_forms"
  ON report_forms FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Admins manage markers"
  ON markers FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Admins manage marker_map"
  ON marker_map FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Admins manage panel_results"
  ON panel_results FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Admins manage panel_result_markers"
  ON panel_result_markers FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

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

-- Auto-generated from supabase/scripts/ixg_markers_reference.csv

-- Insert marker rows (skip names already present)
INSERT INTO markers (name, description)
SELECT v.name, v.description FROM (VALUES
  ('IL6', 'Pro-inflammatory cytokine involved in immune signaling, exercise response, and systemic inflammation.'),
  ('TNFA', 'Major inflammatory cytokine that regulates immune cells and is associated with systemic inflammation and metabolic dysfunction.'),
  ('IL1B', 'Potent pro-inflammatory cytokine involved in immune activation, fever generation, and inflammasome signaling.'),
  ('IL10', 'Anti-inflammatory cytokine that suppresses inflammatory responses and regulates immune balance.'),
  ('IL18', 'Inflammatory cytokine linked to immune activation, oxidative stress, and metabolic inflammation.'),
  ('CRP', 'Acute-phase protein produced by the liver and widely used as a clinical biomarker of systemic inflammation.'),
  ('TIMP1', 'Regulates matrix metalloproteinases and plays a key role in tissue remodeling and extracellular matrix stability.'),
  ('NLRP3', 'Core component of the inflammasome complex that activates inflammatory cytokines such as IL-1β.'),
  ('COX2', 'Enzyme responsible for producing prostaglandins that drive inflammation and pain signaling.'),
  ('NOS2', 'Produces nitric oxide during immune activation and oxidative stress, contributing to inflammatory signaling.'),
  ('IL8', 'Chemokine that recruits neutrophils to sites of inflammation and tissue stress.'),
  ('CD163', 'Macrophage surface receptor associated with anti-inflammatory or tissue-repair immune responses.'),
  ('TLR4', 'Innate immune receptor that detects microbial components and activates inflammatory pathways.'),
  ('LDHA', 'Metabolic enzyme that converts pyruvate to lactate and reflects glycolytic energy metabolism.'),
  ('LDHB', 'Metabolic enzyme that converts lactate back to pyruvate and is associated with oxidative metabolism.'),
  ('HMOX1', 'Stress-responsive antioxidant enzyme that protects cells from oxidative damage.'),
  ('TGFB1', 'Multifunctional cytokine involved in tissue repair, fibrosis, immune regulation, and extracellular matrix production.'),
  ('COL1A1', 'Gene encoding a major structural collagen protein important for connective tissue strength and repair.'),
  ('MMP9', 'Enzyme that breaks down extracellular matrix proteins during tissue remodeling and inflammation.'),
  ('IL1RA', 'Anti-inflammatory molecule that blocks IL-1 signaling to reduce inflammatory responses.'),
  ('MCP1', 'Chemokine that recruits monocytes and macrophages to sites of tissue injury or inflammation.'),
  ('IL17', 'Pro-inflammatory cytokine produced by Th17 cells that plays a role in autoimmune and chronic inflammatory diseases.'),
  ('IFNG', 'Cytokine critical for innate and adaptive immunity against viral and intracellular pathogens.'),
  ('CASP1', 'Protease that activates inflammatory cytokines such as IL-1β and IL-18 through inflammasome signaling.'),
  ('CYCS', 'Mitochondrial protein involved in electron transport and apoptosis signaling during cellular stress.')
) AS v(name, description)
WHERE NOT EXISTS (SELECT 1 FROM markers m WHERE m.name = v.name);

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

-- Notifications feature: per-user inbox for providers and individuals.
-- Each notification belongs to a single recipient (profiles.id) and is readable only by them.

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references profiles(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  kind text not null default 'retest_scheduled',
  title text,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table notifications enable row level security;

-- Recipients can read their own notifications
create policy "notifications readable"
  on notifications
  for select
  to authenticated
  using (recipient_id = auth.uid());

-- Any authenticated user can insert a notification where they are the actor.
-- (In practice you may further constrain this from API routes.)
create policy "notifications insertable by actor"
  on notifications
  for insert
  to authenticated
  with check (actor_id = auth.uid());

-- Example seed: schedule a retest notification from an individual to their provider
-- Replace {provider_profile_id} and {individual_profile_id} with real profile IDs.
-- insert into notifications (recipient_id, actor_id, kind, title, body)
-- values (
--   '{provider_profile_id}'::uuid,
--   '{individual_profile_id}'::uuid,
--   'retest_scheduled',
--   'Retest scheduled',
--   'Name has scheduled a retest.'
-- );


-- Provider guidance per panel result (optimization plan model).
-- See docs/Draft - Optimization Plan Model.txt
--
-- Prerequisite: run supabase/scripts/intervention-library.sql first (intervention_categories,
-- intervention_subcategories).

CREATE TABLE optimization_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  panel_result_id UUID NOT NULL REFERENCES panel_results(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider_user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  title TEXT,
  disclaimer_md TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX optimization_plans_one_active_per_panel_result
  ON optimization_plans (panel_result_id)
  WHERE status = 'active';

CREATE INDEX idx_optimization_plans_user ON optimization_plans(user_id);
CREATE INDEX idx_optimization_plans_panel_result ON optimization_plans(panel_result_id);
CREATE INDEX idx_optimization_plans_partner ON optimization_plans(partner_id);

CREATE TABLE optimization_plan_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  optimization_plan_id UUID NOT NULL REFERENCES optimization_plans(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES intervention_categories(id) ON DELETE CASCADE,
  subcategory_id UUID REFERENCES intervention_subcategories(id) ON DELETE SET NULL,
  content_md TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_optimization_plan_items_plan ON optimization_plan_items(optimization_plan_id);

ALTER TABLE optimization_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE optimization_plan_items ENABLE ROW LEVEL SECURITY;

-- Patients: read own active (and archived) plans
CREATE POLICY "Patients read own optimization plans"
  ON optimization_plans FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Patients read own optimization plan items"
  ON optimization_plan_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM optimization_plans op
      WHERE op.id = optimization_plan_items.optimization_plan_id
        AND op.user_id = auth.uid()
    )
  );

-- Admins: full CRUD for plans in their partner
CREATE POLICY "Admins manage optimization plans"
  ON optimization_plans FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin' AND p.partner_id = optimization_plans.partner_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin' AND p.partner_id = optimization_plans.partner_id
    )
  );

CREATE POLICY "Admins manage optimization plan items"
  ON optimization_plan_items FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM optimization_plans op
      JOIN profiles p ON p.id = auth.uid() AND p.role = 'admin' AND p.partner_id = op.partner_id
      WHERE op.id = optimization_plan_items.optimization_plan_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM optimization_plans op
      JOIN profiles p ON p.id = auth.uid() AND p.role = 'admin' AND p.partner_id = op.partner_id
      WHERE op.id = optimization_plan_items.optimization_plan_id
    )
  );

-- Signal Pattern Library (v1.0) - tables + RLS
-- Run via Supabase SQL editor or:
--   psql "$DATABASE_URL" -f supabase/scripts/signal-pattern-library.sql
--
-- Depends on: partners, profiles (already in app), and the intervention-library tables:
--   panel_modules, range_types, range_bands, score_bands, etc.

CREATE TABLE IF NOT EXISTS signal_pattern_library_config (
  library_version TEXT PRIMARY KEY,
  headline_patterns_max INT NOT NULL DEFAULT 1,
  secondary_patterns_max INT NOT NULL DEFAULT 2,
  supporting_patterns_max INT NOT NULL DEFAULT 2,
  suppress_weaker_overlaps BOOLEAN NOT NULL DEFAULT true,
  fallback_pattern_if_none TEXT NOT NULL DEFAULT 'SP-001',
  headline_priority_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS signal_patterns (
  pattern_id TEXT PRIMARY KEY,
  pattern_name TEXT NOT NULL,
  panel_scope JSONB NOT NULL, -- ["APX","TAI","WLR","cross_panel",...]
  priority_tier TEXT NOT NULL,
  trigger_logic JSONB NOT NULL,
  summary_plain TEXT,
  what_it_may_reflect JSONB DEFAULT '[]'::jsonb,
  common_contexts JSONB DEFAULT '[]'::jsonb,
  primary_domains JSONB DEFAULT '[]'::jsonb,
  secondary_domains JSONB DEFAULT '[]'::jsonb,
  education_only_categories JSONB DEFAULT '[]'::jsonb,
  cta_strength TEXT,
  retest_window TEXT,
  ui_priority INT NOT NULL DEFAULT 0,
  suppression_rules JSONB DEFAULT '[]'::jsonb,
  tags JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_signal_patterns_ui_priority ON signal_patterns(ui_priority);

ALTER TABLE signal_pattern_library_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE signal_patterns ENABLE ROW LEVEL SECURITY;

-- Library config readable by authenticated
DROP POLICY IF EXISTS "signal_pattern_library_config readable by authenticated" ON signal_pattern_library_config;
CREATE POLICY "signal_pattern_library_config readable by authenticated"
  ON signal_pattern_library_config FOR SELECT TO authenticated USING (true);

-- Patterns readable by authenticated
DROP POLICY IF EXISTS "signal_patterns readable by authenticated" ON signal_patterns;
CREATE POLICY "signal_patterns readable by authenticated"
  ON signal_patterns FOR SELECT TO authenticated USING (true);

-- Only admins can CRUD patterns
DROP POLICY IF EXISTS "signal_patterns insert by admin" ON signal_patterns;
CREATE POLICY "signal_patterns insert by admin"
  ON signal_patterns FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "signal_patterns update by admin" ON signal_patterns;
CREATE POLICY "signal_patterns update by admin"
  ON signal_patterns FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "signal_patterns delete by admin" ON signal_patterns;
CREATE POLICY "signal_patterns delete by admin"
  ON signal_patterns FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );


-- Seed: Signal Pattern Library (v1.0)
INSERT INTO signal_pattern_library_config (library_version, headline_patterns_max, secondary_patterns_max, supporting_patterns_max, suppress_weaker_overlaps, fallback_pattern_if_none, headline_priority_order) VALUES ('1.0.0', 1, 2, 2, true, 'SP-001', '["SP-003","SP-205","SP-305","SP-402","SP-401","SP-101","SP-201","SP-202","SP-204","SP-303","SP-405"]'::jsonb) ON CONFLICT (library_version) DO UPDATE SET headline_patterns_max = EXCLUDED.headline_patterns_max, secondary_patterns_max = EXCLUDED.secondary_patterns_max, supporting_patterns_max = EXCLUDED.supporting_patterns_max, suppress_weaker_overlaps = EXCLUDED.suppress_weaker_overlaps, fallback_pattern_if_none = EXCLUDED.fallback_pattern_if_none, headline_priority_order = EXCLUDED.headline_priority_order;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-001', 'Low Signal / Maintain Foundations', '["cross_panel"]'::jsonb, 'foundational', '{"module_score_rules":[{"all_modules_max_band":"s_in_range"}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Your current signal pattern is largely within the reference framework used in this report format.', '["no major above-reference clustering","generally stable biology relative to this report style","a maintenance opportunity rather than a correction phase"]'::jsonb, '["routine monitoring","post-improvement maintenance"]'::jsonb, '["sleep_circadian","training_movement"]'::jsonb, '["nutrition_patterns"]'::jsonb, '[]'::jsonb, 'light', '8-12_weeks', 100, '[]'::jsonb, '["maintenance","baseline"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-002', 'Mild Multi-Domain Drift', '["cross_panel"]'::jsonb, 'foundational', '{"module_score_rules":[{"min_modules_at_or_above_band":{"band_id":"s_mild","count":2}},{"max_modules_at_or_above_band":{"band_id":"s_high","count":0}}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Your results show mild above-reference signals across more than one area, suggesting a broad but still relatively early pattern.', '["accumulated lifestyle strain","inconsistent recovery habits","sleep, stress, and nutrition mismatch"]'::jsonb, '["busy periods","recent routine drift"]'::jsonb, '["sleep_circadian","stress_regulation","nutrition_patterns"]'::jsonb, '["training_movement"]'::jsonb, '[]'::jsonb, 'light', '8-12_weeks', 95, '[]'::jsonb, '["multi-domain","early-shift"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-003', 'Elevated Multi-System Stress Pattern', '["cross_panel"]'::jsonb, 'foundational', '{"module_score_rules":[{"min_modules_at_or_above_band":{"band_id":"s_elevated","count":2}},{"or":[{"min_modules_at_or_above_band":{"band_id":"s_high","count":1}},{"min_modules_at_or_above_band":{"band_id":"s_mild","count":3}}]}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Your biology shows a broader pattern of above-reference activity across multiple systems.', '["stacked recovery debt","metabolic and inflammatory strain occurring together","a stronger need to prioritize fundamentals consistently"]'::jsonb, '["sustained strain","high-load periods"]'::jsonb, '["sleep_circadian","stress_regulation","nutrition_patterns","recovery_tissue"]'::jsonb, '["hydration_electrolytes","training_movement"]'::jsonb, '["modalities_services","supplement_education"]'::jsonb, 'strong', '6-8_weeks', 10, '["SP-002"]'::jsonb, '["multi-system","broad-strain"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-101', 'Recovery Load Accumulation', '["APX"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"apx_inflammatory_control","min_band":"s_elevated"},{"module_id":"apx_oxidative_immune_resilience","min_band":"s_mild"}],"marker_rules":[{"any_marker_ids":["IL6","TNFA","IL1B","CRP","TLR4","NLRP3","COX2","NOS2"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'This pattern suggests accumulated recovery load with inflammatory and oxidative signaling occurring together.', '["insufficient recovery between demanding periods","under-recovered training or life stress","dehydration, poor sleep, or excess intensity"]'::jsonb, '["hard training blocks","travel","compressed schedules"]'::jsonb, '["sleep_circadian","hydration_electrolytes","training_movement","recovery_tissue"]'::jsonb, '["stress_regulation","nutrition_patterns"]'::jsonb, '["oxidative_balance","supplement_education","modalities_services"]'::jsonb, 'medium', '6-8_weeks', 20, '["SP-104"]'::jsonb, '["apx","recovery","oxidative"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-102', 'Mitochondrial Efficiency Strain', '["APX"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"apx_mitochondrial_efficiency","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["LDHA","LDHB","HMOX1"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'Your energy-production-related markers suggest a pattern consistent with higher biological strain around recovery and metabolic demand.', '["energy inefficiency under load","inadequate recovery relative to output","sleep/nutrition mismatch around activity"]'::jsonb, '["performance blocks","fatigue","plateaued adaptation"]'::jsonb, '["training_movement","recovery_tissue","sleep_circadian","nutrition_patterns"]'::jsonb, '["hydration_electrolytes"]'::jsonb, '[]'::jsonb, 'medium', '8-12_weeks', 50, '[]'::jsonb, '["apx","mitochondrial","energy"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-103', 'Tissue Remodeling Pressure', '["APX"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"apx_tissue_remodeling","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["TGFB1","COL1A1","MMP9","TIMP1"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'This pattern suggests the body may be allocating greater signaling activity toward tissue remodeling and repair processes.', '["higher physical loading","incomplete tissue recovery","structural adaptation stress"]'::jsonb, '["heavy loading","re-entry to training"]'::jsonb, '["recovery_tissue","training_movement","sleep_circadian"]'::jsonb, '["nutrition_patterns","hydration_electrolytes"]'::jsonb, '["modalities_services"]'::jsonb, 'medium', '6-8_weeks', 55, '[]'::jsonb, '["apx","tissue","repair"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-104', 'Oxidative Recovery Burden', '["APX"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"apx_oxidative_immune_resilience","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["NLRP3","COX2","NOS2","HMOX1"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'This pattern highlights oxidative and recovery-related stress signals more than broad inflammatory clustering.', '["training load mismatch","poor sleep consistency","environmental or behavioral stress load"]'::jsonb, '["recovery imbalance","high life stress"]'::jsonb, '["sleep_circadian","stress_regulation","oxidative_balance","recovery_tissue"]'::jsonb, '["nutrition_patterns"]'::jsonb, '["supplement_education"]'::jsonb, 'medium', '8-12_weeks', 60, '[]'::jsonb, '["apx","oxidative","recovery"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-105', 'Athletic Stress with Preserved Inflammatory Control', '["APX"]'::jsonb, 'advanced', '{"module_score_rules":[{"any_of":[{"module_id":"apx_mitochondrial_efficiency","min_band":"s_mild"},{"module_id":"apx_tissue_remodeling","min_band":"s_mild"}]},{"module_id":"apx_inflammatory_control","max_band":"s_mild"}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Some performance/recovery markers are above reference without a strong broader inflammatory pattern.', '["normal adaptation pressure","performance block stress","manageable load if recovery is supported"]'::jsonb, '["structured training","athletic adaptation"]'::jsonb, '["recovery_tissue","training_movement","hydration_electrolytes"]'::jsonb, '["sleep_circadian"]'::jsonb, '[]'::jsonb, 'light', '8-12_weeks', 80, '[]'::jsonb, '["apx","athletic","adaptation"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-201', 'Immune Activation Pattern', '["TAI"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"tai_immune_activation","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["MCP1","CD163","IL8","IL17","IFNG","NLRP3","CASP1"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'Your results suggest a more activated immune-signaling pattern relative to reference in this report format.', '["persistent inflammatory triggers","recovery imbalance","ongoing physiological stress"]'::jsonb, '["stress accumulation","recovery disruption"]'::jsonb, '["sleep_circadian","stress_regulation","nutrition_patterns","immune_balance"]'::jsonb, '["recovery_tissue"]'::jsonb, '["supplement_education"]'::jsonb, 'medium', '6-8_weeks', 25, '[]'::jsonb, '["tai","immune"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-202', 'Broad Inflammatory Activation', '["TAI"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"tai_inflammation","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["IL1B","IL6","IL10","TNFA","TGFB1","CRP"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'This pattern indicates broader above-reference inflammatory signaling.', '["chronic lifestyle strain","sleep/stress burden","ongoing metabolic pressure"]'::jsonb, '["poor recovery","longer-running imbalance"]'::jsonb, '["sleep_circadian","stress_regulation","nutrition_patterns","hydration_electrolytes"]'::jsonb, '[]'::jsonb, '["modalities_services"]'::jsonb, 'medium', '6-8_weeks', 26, '[]'::jsonb, '["tai","inflammation"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-203', 'Stress-Linked Neuroimmune Pattern', '["TAI"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"tai_immune_activation","min_band":"s_elevated"},{"module_id":"tai_inflammation","min_band":"s_mild"}],"marker_rules":[{"any_marker_ids":["IL17","IFNG","NLRP3","CASP1"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'Your signal pattern suggests a stronger stress-linked immune and inflammatory cluster.', '["autonomic strain","persistent stress load","reduced recovery capacity"]'::jsonb, '["burnout-like periods","stress reactivity"]'::jsonb, '["sleep_circadian","stress_regulation"]'::jsonb, '["nutrition_patterns","recovery_tissue","immune_balance"]'::jsonb, '["modalities_services"]'::jsonb, 'strong', '6-8_weeks', 30, '[]'::jsonb, '["tai","stress","neuroimmune"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-204', 'Oxidative and Metabolic Stress Pattern', '["TAI"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"tai_oxidative_metabolic_stress","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["HMOX1","COX2","NOS2","LDHA","LDHB","CYCS"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'Your results point to a stronger oxidative and metabolic stress signal pattern.', '["poor recovery quality","stress-linked metabolic inefficiency","mismatch between demand and restoration"]'::jsonb, '["high-strain periods","reduced resilience"]'::jsonb, '["sleep_circadian","stress_regulation","oxidative_balance","nutrition_patterns"]'::jsonb, '["recovery_tissue"]'::jsonb, '["supplement_education"]'::jsonb, 'medium', '8-12_weeks', 27, '[]'::jsonb, '["tai","oxidative","metabolic"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-205', 'High-Strain Trauma/Inflammation Pattern', '["TAI"]'::jsonb, 'foundational', '{"module_score_rules":[{"min_modules_at_or_above_band":{"panel_scope":"TAI","band_id":"s_elevated","count":2}},{"min_modules_at_or_above_band":{"panel_scope":"TAI","band_id":"s_high","count":1}}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'This is a stronger clustered TAI pattern showing multiple above-reference pathways at once.', '["sustained physiological stress","stacked inflammation and immune activation","stronger need for provider-supported review"]'::jsonb, '["high strain","multiple triggers"]'::jsonb, '["sleep_circadian","stress_regulation","nutrition_patterns","recovery_tissue"]'::jsonb, '["hydration_electrolytes","immune_balance"]'::jsonb, '["modalities_services","supplement_education"]'::jsonb, 'strong', 'discuss_provider', 11, '["SP-201","SP-202","SP-204"]'::jsonb, '["tai","high-strain","clustered"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-301', 'Metabolic Flexibility Drift', '["WLR"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"wlr_metabolic_flexibility","min_band":"s_mild"}],"marker_rules":[{"marker_id":"LDHA_LDHB_RATIO","min_band":"ratio_mild"}],"cross_module_rules":[]}'::jsonb, 'Your metabolic flexibility indicator is shifted relative to reference, suggesting the body may be under greater metabolic stress.', '["inconsistent fueling patterns","low movement consistency","poor recovery or sleep disruption"]'::jsonb, '["early metabolic drift","weight-management context"]'::jsonb, '["nutrition_patterns","training_movement","sleep_circadian"]'::jsonb, '["recovery_tissue","stress_regulation"]'::jsonb, '[]'::jsonb, 'medium', '8-12_weeks', 40, '[]'::jsonb, '["wlr","metabolic-flexibility"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-302', 'Systemic Inflammation in Weight-Loss Context', '["WLR"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"wlr_systemic_inflammation","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["CRP","IL1RA"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'Your results suggest a stronger whole-body inflammatory signal pattern within the WLR framework.', '["lifestyle strain","excess recovery burden","adiposity-linked inflammation or metabolic pressure"]'::jsonb, '["weight-loss support","metabolic resilience work"]'::jsonb, '["sleep_circadian","nutrition_patterns","stress_regulation","hydration_electrolytes"]'::jsonb, '[]'::jsonb, '["supplement_education"]'::jsonb, 'medium', '6-8_weeks', 41, '[]'::jsonb, '["wlr","systemic-inflammation"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-303', 'Adipose-Associated Inflammation Pattern', '["WLR"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"wlr_adipose_inflammation","min_band":"s_elevated"}],"marker_rules":[{"any_marker_ids":["IL6","TNFA","NLRP3"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'This pattern suggests above-reference inflammatory signaling often associated with metabolic and adipose-related stress.', '["weight-loss resistance context","low metabolic resilience","systemic stress linked to body composition pressures"]'::jsonb, '["plateau risk","weight-loss programs"]'::jsonb, '["nutrition_patterns","training_movement","sleep_circadian","stress_regulation"]'::jsonb, '[]'::jsonb, '["supplement_education"]'::jsonb, 'medium', '8-12_weeks', 28, '[]'::jsonb, '["wlr","adipose","inflammation"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-304', 'Oxidative Weight-Loss Resistance Pattern', '["WLR"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"wlr_oxidative_metabolic_stress","min_band":"s_elevated"},{"module_id":"wlr_metabolic_flexibility","min_band":"s_mild"}],"marker_rules":[{"any_marker_ids":["HMOX1","LDHA_LDHB_RATIO"],"min_band_any":"fc_moderate","min_count":1}],"cross_module_rules":[]}'::jsonb, 'Your results suggest that oxidative and metabolic stress may be contributing to difficulty improving metabolic resilience.', '["plateau risk","inconsistent recovery","accumulated strain interfering with progress"]'::jsonb, '["plateau","weight-loss resistance"]'::jsonb, '["sleep_circadian","nutrition_patterns","recovery_tissue","oxidative_balance"]'::jsonb, '["training_movement"]'::jsonb, '["supplement_education"]'::jsonb, 'medium', '8-12_weeks', 42, '[]'::jsonb, '["wlr","oxidative","plateau"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-305', 'Weight-Loss Resistance Composite', '["WLR","cross_panel"]'::jsonb, 'foundational', '{"module_score_rules":[{"module_id":"wlr_metabolic_flexibility","min_band":"s_elevated"},{"any_of":[{"module_id":"wlr_adipose_inflammation","min_band":"s_elevated"},{"module_id":"wlr_systemic_inflammation","min_band":"s_elevated"}]}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'This is the core WLR resistance pattern: metabolic flexibility is impaired while inflammatory signals remain elevated.', '["fat-loss resistance context","metabolic inefficiency under stress","need for foundational consistency before more intensity"]'::jsonb, '["stalled progress","metabolic health coaching"]'::jsonb, '["nutrition_patterns","training_movement","sleep_circadian","stress_regulation"]'::jsonb, '["hydration_electrolytes","recovery_tissue"]'::jsonb, '["supplement_education"]'::jsonb, 'strong', '6-8_weeks', 12, '["SP-301","SP-302","SP-303","SP-304"]'::jsonb, '["wlr","weight-loss","metabolic-inflammation"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-401', 'Recovery Debt Pattern', '["cross_panel"]'::jsonb, 'foundational', '{"module_score_rules":[{"any_of":[{"module_id":"apx_inflammatory_control","min_band":"s_elevated"},{"module_id":"apx_oxidative_immune_resilience","min_band":"s_elevated"},{"module_id":"apx_mitochondrial_efficiency","min_band":"s_elevated"}]},{"or":[{"module_id":"tai_inflammation","min_band":"s_mild"},{"module_id":"tai_oxidative_metabolic_stress","min_band":"s_mild"},{"module_id":"wlr_systemic_inflammation","min_band":"s_mild"},{"module_id":"wlr_oxidative_metabolic_stress","min_band":"s_mild"}]}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Your combined results suggest that cumulative recovery debt may be affecting multiple biological systems.', '["chronic under-recovery","poor sleep consistency","excessive demand relative to restoration"]'::jsonb, '["chronic load","fatigue","high-output schedules"]'::jsonb, '["sleep_circadian","recovery_tissue","stress_regulation","hydration_electrolytes"]'::jsonb, '["training_movement","nutrition_patterns"]'::jsonb, '["modalities_services","supplement_education"]'::jsonb, 'strong', '6-8_weeks', 13, '["SP-101","SP-102","SP-103","SP-104"]'::jsonb, '["cross-panel","recovery-debt"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-402', 'Metabolic Inflammation Pattern', '["cross_panel"]'::jsonb, 'foundational', '{"module_score_rules":[{"any_of":[{"module_id":"wlr_adipose_inflammation","min_band":"s_elevated"},{"module_id":"wlr_systemic_inflammation","min_band":"s_elevated"}]},{"any_of":[{"module_id":"tai_inflammation","min_band":"s_elevated"},{"module_id":"tai_oxidative_metabolic_stress","min_band":"s_elevated"}]}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Your combined results suggest a stronger metabolic-inflammation pattern rather than an isolated signal.', '["chronic metabolic strain","inflammatory interference with fat loss and energy regulation","need for broad lifestyle consistency"]'::jsonb, '["metabolic health","weight-loss resistance","reduced resilience"]'::jsonb, '["nutrition_patterns","sleep_circadian","stress_regulation","training_movement"]'::jsonb, '["hydration_electrolytes","recovery_tissue"]'::jsonb, '["supplement_education"]'::jsonb, 'strong', '6-8_weeks', 14, '["SP-302","SP-303","SP-304"]'::jsonb, '["cross-panel","metabolic-inflammation"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-403', 'Oxidative Burden Pattern', '["cross_panel"]'::jsonb, 'important', '{"module_score_rules":[{"min_modules_at_or_above_band":{"module_ids":["apx_oxidative_immune_resilience","tai_oxidative_metabolic_stress","wlr_oxidative_metabolic_stress"],"band_id":"s_elevated","count":1}}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Oxidative stress-related pathways appear to be a meaningful contributor across your results.', '["high cumulative strain","poor recovery quality","environmental and behavioral stressors"]'::jsonb, '["recovery mismatch","high demand"]'::jsonb, '["sleep_circadian","stress_regulation","oxidative_balance","recovery_tissue"]'::jsonb, '["nutrition_patterns"]'::jsonb, '["supplement_education","modalities_services"]'::jsonb, 'medium', '8-12_weeks', 32, '[]'::jsonb, '["cross-panel","oxidative"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-404', 'Stress-Reactivity Pattern', '["cross_panel"]'::jsonb, 'important', '{"module_score_rules":[{"any_of":[{"module_id":"tai_immune_activation","min_band":"s_elevated"},{"module_id":"tai_inflammation","min_band":"s_elevated"}]},{"or":[{"module_id":"apx_inflammatory_control","min_band":"s_mild"},{"module_id":"wlr_systemic_inflammation","min_band":"s_mild"}]}],"marker_rules":[],"cross_module_rules":[{"min_stress_regulation_weighted_modules":2}]}'::jsonb, 'Your results suggest that stress-regulation and autonomic balance may be a major leverage point.', '["persistent physiological stress signaling","reduced resilience capacity","disrupted recovery cycles"]'::jsonb, '["stress-reactive patterns","high autonomic load"]'::jsonb, '["stress_regulation","sleep_circadian"]'::jsonb, '["nutrition_patterns","recovery_tissue"]'::jsonb, '["modalities_services"]'::jsonb, 'strong', '6-8_weeks', 33, '[]'::jsonb, '["cross-panel","stress-reactivity"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-405', 'Plateau Risk Pattern', '["cross_panel"]'::jsonb, 'important', '{"module_score_rules":[{"module_id":"wlr_metabolic_flexibility","min_band":"s_mild"},{"or":[{"module_id":"apx_mitochondrial_efficiency","min_band":"s_elevated"},{"module_id":"tai_oxidative_metabolic_stress","min_band":"s_elevated"}]}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'This combined pattern may reflect a biology state associated with plateaued progress despite effort.', '["difficulty adapting to nutrition or exercise efforts","energy inefficiency under load","mismatch between output and restoration"]'::jsonb, '["fat-loss plateau","stalled adaptation"]'::jsonb, '["nutrition_patterns","training_movement","sleep_circadian","recovery_tissue"]'::jsonb, '["stress_regulation"]'::jsonb, '["supplement_education"]'::jsonb, 'strong', '6-8_weeks', 29, '[]'::jsonb, '["cross-panel","plateau","adaptation"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

INSERT INTO signal_patterns (pattern_id, pattern_name, panel_scope, priority_tier, trigger_logic, summary_plain, what_it_may_reflect, common_contexts, primary_domains, secondary_domains, education_only_categories, cta_strength, retest_window, ui_priority, suppression_rules, tags) VALUES ('SP-406', 'High-Load / High-Demand Pattern', '["cross_panel"]'::jsonb, 'advanced', '{"module_score_rules":[{"any_of":[{"module_id":"apx_tissue_remodeling","min_band":"s_elevated"},{"module_id":"apx_mitochondrial_efficiency","min_band":"s_elevated"}]},{"max_modules_at_or_above_band":{"module_ids":["tai_inflammation","tai_immune_activation","wlr_systemic_inflammation","wlr_adipose_inflammation"],"band_id":"s_elevated","count":0}}],"marker_rules":[],"cross_module_rules":[]}'::jsonb, 'Your biology may be under higher physical or performance demand without yet showing equally broad inflammatory spillover.', '["high training demand","adaptation pressure","opportunity to recover proactively before load accumulates"]'::jsonb, '["athletic blocks","high-output periods"]'::jsonb, '["recovery_tissue","training_movement","hydration_electrolytes","sleep_circadian"]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'light', '8-12_weeks', 70, '[]'::jsonb, '["cross-panel","high-demand","athletic"]'::jsonb) ON CONFLICT (pattern_id) DO UPDATE SET pattern_name = EXCLUDED.pattern_name, panel_scope = EXCLUDED.panel_scope, priority_tier = EXCLUDED.priority_tier, trigger_logic = EXCLUDED.trigger_logic, summary_plain = EXCLUDED.summary_plain, what_it_may_reflect = EXCLUDED.what_it_may_reflect, common_contexts = EXCLUDED.common_contexts, primary_domains = EXCLUDED.primary_domains, secondary_domains = EXCLUDED.secondary_domains, education_only_categories = EXCLUDED.education_only_categories, cta_strength = EXCLUDED.cta_strength, retest_window = EXCLUDED.retest_window, ui_priority = EXCLUDED.ui_priority, suppression_rules = EXCLUDED.suppression_rules, tags = EXCLUDED.tags;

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
grant usage on schema unified_inflammation to authenticated, anon;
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

-- Provider portal RLS + notifications (combined: former migrations 009–012)
-- Order: panel/plan policies for providers, then profiles (SECURITY DEFINER helpers),
-- then notifications column + policies. Actor-readable notifications are tightened in migration 006.
--
-- NOTE: Profile-read policies appear later in this file (SECURITY DEFINER helpers) to avoid
-- PostgreSQL 42P17 "infinite recursion detected in policy for relation profiles".
-- This first section is panel/plan access only.

-- Providers: read panel_results for patients in the same partner org
CREATE POLICY "Providers read partner patient panel_results"
  ON panel_results FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles patient
      JOIN profiles prof ON prof.id = auth.uid() AND prof.role = 'provider' AND prof.partner_id = patient.partner_id
      WHERE patient.id = panel_results.user_id AND patient.role = 'patient'
    )
  );

-- Providers: read markers joined to those panel results
CREATE POLICY "Providers read partner patient panel_result_markers"
  ON panel_result_markers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM panel_results pr
      JOIN profiles patient ON patient.id = pr.user_id AND patient.role = 'patient'
      JOIN profiles prof ON prof.id = auth.uid() AND prof.role = 'provider' AND prof.partner_id = patient.partner_id
      WHERE pr.id = panel_result_markers.panel_result_id
    )
  );

-- Providers: create/update/archive optimization plans for their partner
CREATE POLICY "Providers manage optimization plans for partner"
  ON optimization_plans FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = optimization_plans.partner_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = optimization_plans.partner_id
    )
  );

CREATE POLICY "Providers manage optimization plan items for partner"
  ON optimization_plan_items FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM optimization_plans op
      JOIN profiles p ON p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = op.partner_id
      WHERE op.id = optimization_plan_items.optimization_plan_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM optimization_plans op
      JOIN profiles p ON p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = op.partner_id
      WHERE op.id = optimization_plan_items.optimization_plan_id
    )
  );
-- Earlier attempts at SELECT policies on profiles that referenced profiles in a subquery caused
-- PostgreSQL error 42P17: infinite recursion detected in policy for relation "profiles".
-- Replace with SECURITY DEFINER helpers that read the caller's row without re-entering RLS.

CREATE OR REPLACE FUNCTION public.current_profile_partner_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT partner_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_profile_role()
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_profile_partner_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_profile_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_profile_partner_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_profile_role() TO authenticated;

DROP POLICY IF EXISTS "Providers read same-partner patient profiles" ON profiles;
DROP POLICY IF EXISTS "Admins read same-partner patient profiles" ON profiles;

CREATE POLICY "Providers read same-partner patient profiles"
  ON profiles FOR SELECT TO authenticated
  USING (
    profiles.role = 'patient'
    AND profiles.partner_id IS NOT NULL
    AND public.current_profile_role() = 'provider'
    AND public.current_profile_partner_id() IS NOT NULL
    AND profiles.partner_id = public.current_profile_partner_id()
  );

CREATE POLICY "Admins read same-partner patient profiles"
  ON profiles FOR SELECT TO authenticated
  USING (
    profiles.role = 'patient'
    AND profiles.partner_id IS NOT NULL
    AND public.current_profile_role() = 'admin'
    AND public.current_profile_partner_id() IS NOT NULL
    AND profiles.partner_id = public.current_profile_partner_id()
  );
-- Track which panel_result a notification refers to, enabling per-test request dedupe.
alter table notifications
  add column if not exists panel_result_id uuid references panel_results(id) on delete cascade;

create index if not exists idx_notifications_actor_kind_panel_result
  on notifications (actor_id, kind, panel_result_id);

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications readable by actor'
  ) then
    create policy "notifications readable by actor"
      on notifications
      for select
      to authenticated
      using (actor_id = auth.uid());
  end if;
end
$$;
-- Allow recipients to mark their own notifications as read.
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications updatable by recipient'
  ) then
    create policy "notifications updatable by recipient"
      on notifications
      for update
      to authenticated
      using (recipient_id = auth.uid())
      with check (recipient_id = auth.uid());
  end if;
end
$$;

-- Notifications hardening: recipients-only read access.
-- Prevents patients from reading provider-targeted notifications they initiated.

do $$
begin
  if exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications readable by actor'
  ) then
    drop policy "notifications readable by actor" on notifications;
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications readable'
  ) then
    create policy "notifications readable"
      on notifications
      for select
      to authenticated
      using (recipient_id = auth.uid());
  end if;
end
$$;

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

-- =============================================================================
-- OPTIONAL: demo partner (uncomment to insert a starter org for local/dev)
-- =============================================================================
-- INSERT INTO partners (slug, name, primary_color)
-- VALUES ('demo', 'Demo Partner', '#2563eb')
-- ON CONFLICT (slug) DO NOTHING;
--
-- Link demo partner to unified inflammation tenant (after partner exists):
-- INSERT INTO public.partner_tenant_map (partner_id, tenant_id)
-- SELECT id, 'tenant_ixg' FROM public.partners WHERE slug = 'demo' LIMIT 1
-- ON CONFLICT (partner_id) DO UPDATE SET tenant_id = excluded.tenant_id;

-- =============================================================================
-- OPTIONAL: Storage RLS for partner logos (create bucket `provider-assets` in Dashboard first)
-- =============================================================================
DROP POLICY IF EXISTS "provider-assets authenticated full access" ON storage.objects;
DROP POLICY IF EXISTS "provider-assets public read" ON storage.objects;

CREATE POLICY "provider-assets authenticated full access"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'provider-assets')
  WITH CHECK (bucket_id = 'provider-assets');

CREATE POLICY "provider-assets public read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'provider-assets');

-- =============================================================================
-- OPTIONAL: Expose unified_inflammation to PostgREST (hosted Supabase)
-- Alters `authenticator` role — use Dashboard → API → Exposed schemas if you prefer.
-- =============================================================================
-- GRANT usage ON SCHEMA unified_inflammation TO anon, authenticated, service_role;
-- ALTER ROLE authenticator SET pgrst.db_schemas = 'public, unified_inflammation';
-- NOTIFY pgrst, 'reload schema';
