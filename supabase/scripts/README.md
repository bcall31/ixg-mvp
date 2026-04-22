# Supabase SQL Runbook

Use this folder for **manual / utility SQL only**.  
For schema/state changes, prefer numbered files in `supabase/migrations`.

For **dev-branch env + migrations checklist + optional single-file SQL**, see [`../drop-in/README.md`](../drop-in/README.md). For the legacy monolith bootstrap only, see [`../drop-in/full_schema_and_seed.sql`](../drop-in/full_schema_and_seed.sql).

## Recommended Order (fresh environment)

1. Run migrations in sequence:
   - `001_initial.sql`
   - `002_provider_update_partners.sql`
   - `003_optimization_plans.sql`
   - `004_unified_inflammation_v2.sql`
   - `005_provider_portal_rls_and_notifications.sql`
   - `006_notifications_recipient_only.sql`
   - `007_marker_descriptions_ixg_reports.sql`

2. Run utility scripts from this folder only when needed (see below).

## Utility Scripts (manual / operational)

- `create-admin.sql`  
  Promote an existing auth user to app admin.

- `assign-admin-partner.sql`  
  Attach an admin to a partner when provider/admin creation flows require partner ownership.

- `expose-unified-inflammation-api.sql`  
  Expose `unified_inflammation` schema to PostgREST API (if not already configured in dashboard).

- `image-bucket.sql`  
  Storage bucket setup.

- `notifications.sql`  
  Legacy notification bootstrap (table + base policies). Keep for reference in existing environments.

- `dummy_six_panel_results_trend_down.sql`  
  Inserts six `panel_results` (~4 months apart) with fold values that trend toward **lower unified lens scores** on newer tests after `ingest-unified-panel`. Same tables as **Admin → Data entry** (`panel_results` + `panel_result_markers`); the UI also runs ingest automatically — after this script you must call ingest per panel. See file header for prerequisites and cleanup.

## Legacy Setup Scripts (reference only)

These are retained for historical compatibility and one-off recovery:

- `report-forms-and-markers.sql`
- `intervention-library.sql`
- `signal-pattern-library.sql`
- `signal-pattern-library-seed.sql`

Prefer migrations and app APIs over re-running these in active environments.

## Reference Assets

- `ixg_markers_reference.csv` — marker import source used by admin marker import.
- `intervention-library-seed.json` — intervention seed payload reference.
