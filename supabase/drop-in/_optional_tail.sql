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
