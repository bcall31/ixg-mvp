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

