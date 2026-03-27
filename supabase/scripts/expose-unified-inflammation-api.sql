-- If the Supabase Dashboard does not show "Exposed schemas" under Settings → API,
-- run this in the SQL Editor AFTER migrations 004 + 005 have been applied.
--
-- This tells PostgREST (the Data API) to allow the `unified_inflammation` schema
-- alongside `public`. You may need to wait a minute or restart the project
-- (Settings → General → Restart project) for the API to pick it up.

-- 1) Ensure API roles can use the schema (migration 004 already grants SELECT;
--    these lines match Supabase docs for custom schemas.)
grant usage on schema unified_inflammation to anon, authenticated, service_role;

-- 2) Expose the schema to PostgREST (same effect as "Exposed schemas" in the UI)
alter role authenticator set pgrst.db_schemas = 'public, unified_inflammation';

-- 3) Ask PostgREST to reload (hosted Supabase usually picks this up within ~1 min; or restart project)
notify pgrst, 'reload schema';

-- Note: To reset to dashboard-only control later:
--   alter role authenticator reset pgrst.db_schemas;
