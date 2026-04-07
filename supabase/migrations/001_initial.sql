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
