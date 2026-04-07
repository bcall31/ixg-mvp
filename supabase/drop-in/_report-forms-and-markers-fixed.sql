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
