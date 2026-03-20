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
