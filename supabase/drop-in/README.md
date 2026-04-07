# Drop-in full schema + seeds

## File

- **`full_schema_and_seed.sql`** — single script that recreates the app database: all migrations `001`–`007`, manual scripts that were never folded into migrations (`report-forms`, `intervention-library`, `notifications`, signal pattern library + seed), v2 unified inflammation (`004`), marker list from `ixg_markers_reference.csv`, and optional tail (storage policies; commented demo partner / PostgREST).

## How to use

1. Use a **new empty** database or Supabase project (or drop `public` / `unified_inflammation` objects first). Re-running on an existing schema will fail on duplicate `CREATE TYPE` / `CREATE POLICY`.
2. Run the file in the **SQL Editor** as a role that bypasses RLS (default in Supabase).
3. Create the **`provider-assets`** storage bucket in the Dashboard if you use partner logos, then uncomment or run the storage section at the bottom of the file (or use `scripts/image-bucket.sql`).
4. **Auth users** are not included; create admins via Dashboard or `scripts/create-admin.sql`.
5. To expose **`unified_inflammation`** to the Data API, use Dashboard → **API → Exposed schemas** or uncomment the `pgrst` block at the end (hosted Supabase only).

## Regenerating

Piece files in this folder:

- `_report-forms-and-markers-fixed.sql` — same as `scripts/report-forms-and-markers.sql` with a corrected idempotent `DROP POLICY` block (the original script’s `DO $$` nest was broken).
- `_ixg_markers_seed.sql` — generated from `scripts/ixg_markers_reference.csv` (regenerate with the Python snippet in repo history or re-run the project’s CSV → SQL step).
- `_optional_tail.sql` — optional demo partner, storage, PostgREST notes.

Rebuild `full_schema_and_seed.sql` by repeating the `cat` sequence documented in the header of `full_schema_and_seed.sql` or by copying the shell block from this README’s git history.

## Not included

- `intervention-library-seed.json` (bulk intervention copy) — imported via the app/API, not raw SQL.
- `create-admin.sql` / `assign-admin-partner.sql` — require your real `auth.users` id/email.
