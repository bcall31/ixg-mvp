-- Report forms + markers setup script (run manually via Supabase SQL editor)
-- This script creates the tables, enables RLS, adds policies, and seeds APX/TAI/WLR forms.

-- 1) Tables

CREATE TABLE IF NOT EXISTS report_forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  -- 1 = APX, 2 = TAI, 3 = WLR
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
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  END IF;

  -- If an older schema exists with report_form_id, drop that column
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'markers' AND column_name = 'report_form_id'
  ) THEN
    ALTER TABLE markers DROP COLUMN report_form_id;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS marker_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_form_id UUID NOT NULL REFERENCES report_forms(id) ON DELETE CASCADE,
  marker_id UUID NOT NULL REFERENCES markers(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT marker_map_unique_form_marker UNIQUE (report_form_id, marker_id)
);

-- 2) RLS

ALTER TABLE report_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE markers ENABLE ROW LEVEL SECURITY;
ALTER TABLE marker_map ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (so script is re-runnable)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'report_forms'
      AND policyname = 'report_forms readable'
  ) THEN
    DROP POLICY "report_forms readable" ON report_forms;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'markers'
      AND policyname = 'markers readable'
  ) THEN
    DROP POLICY "markers readable" ON markers;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'report_forms'
      AND policyname = 'Admins manage report_forms'
  ) THEN
    DROP POLICY "Admins manage report_forms" ON report_forms;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'markers'
      AND policyname = 'Admins manage markers'
  ) THEN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marker_map'
      AND policyname = 'marker_map readable'
  ) THEN
    DROP POLICY "marker_map readable" ON marker_map;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marker_map'
      AND policyname = 'Admins manage marker_map'
  ) THEN
    DROP POLICY "Admins manage marker_map" ON marker_map;
  END IF;
    DROP POLICY "Admins manage markers" ON markers;
  END IF;
END
$$;

-- Everyone authenticated can read forms and markers
CREATE POLICY "report_forms readable"
  ON report_forms
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "markers readable"
  ON markers
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "marker_map readable"
  ON marker_map
  FOR SELECT
  TO authenticated
  USING (true);

-- Only admins can insert/update/delete
CREATE POLICY "Admins manage report_forms"
  ON report_forms
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  );

CREATE POLICY "Admins manage markers"
  ON markers
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  );

CREATE POLICY "Admins manage marker_map"
  ON marker_map
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'admin'
    )
  );

-- 3) Seed canonical forms (APX, TAI, WLR)

INSERT INTO report_forms (name, type)
VALUES
  ('APX', 1),
  ('TAI', 2),
  ('WLR', 3)
ON CONFLICT (type) DO UPDATE
SET name = EXCLUDED.name,
    updated_at = now();

