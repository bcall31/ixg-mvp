-- PostgREST can route to unified_inflammation, but upserts from the app use the
-- service_role JWT. Migration 004 granted USAGE on this schema only to anon/authenticated,
-- so service_role hit: "permission denied for schema unified_inflammation".

begin;

grant usage on schema unified_inflammation to service_role;

commit;
