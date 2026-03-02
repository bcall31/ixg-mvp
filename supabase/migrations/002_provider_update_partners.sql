-- Providers can update their own partner (branding, logo, CTAs, etc.)
CREATE POLICY "Providers can update own partner"
  ON partners FOR UPDATE TO authenticated
  USING (
    id = (SELECT partner_id FROM profiles WHERE id = auth.uid() AND role = 'provider')
  )
  WITH CHECK (
    id = (SELECT partner_id FROM profiles WHERE id = auth.uid() AND role = 'provider')
  );
