# Unified Inflammation v2 (docs + SQL)

This folder defines the **next-generation** scoring + configuration model: one unified test interpreted through **lenses** and **domains**, with backward-compatible **legacy panel views** (APX / TAI / WLR).

**Phased rollout checklist:** see [`OVERHAUL.md`](./OVERHAUL.md).

## Critical: do not run raw `001` / `002` against `public` schema

The standalone files:

- `001_unified_inflammation_schema.sql`
- `002_seed_unified_inflammation_config.sql`

were written as **greenfield** DDL. If applied verbatim on the same database as the existing PWA (`supabase/migrations/001_initial.sql` and scripts), they **will collide** with existing objects:

| Object name | v1 (current app) | v2 (this spec) |
|-------------|------------------|----------------|
| `tests` | `public.tests` — one row per panel draw, `user_id`, `partner_id`, `panel_type` APX/TAI/WLR | `tests` — unified test per subject, `subject_id`, `tenant_id`, `status` enum |
| `results` | `public.results` — `canonical_result` JSON | (v2 uses normalized `test_*` result tables, not this shape) |
| `intervention_categories` | `public.intervention_categories` — `id TEXT` PK (intervention-library.sql) | UUID PK, `tenant_id` + `config_version` + `category_code` |
| `signal_patterns` | `public.signal_patterns` — `pattern_id` TEXT PK, JSON columns | UUID PK, `pattern_code`, tenant-scoped rows |
| `providers` | N/A (app uses `profiles.role`) | v2 `providers` table (tenant-scoped) |

**Use the isolated-schema migrations instead** (see below).

## Canonical migrations (safe for this repo)

| Migration | Purpose |
|-----------|---------|
| `supabase/migrations/004_unified_inflammation_v2.sql` | Single file: creates schema `unified_inflammation` (tables, enums, views), seeds `tenant_ixg` / config `2.0.0`, optional `partner_tenant_map`, `service_role` grants on v2 tables, and ingest idempotency index. **No collision** with `public.tests` / v1 tables. |
| `supabase/migrations/005_provider_portal_rls_and_notifications.sql` | Provider access to `panel_results` / plans, non-recursive `profiles` policies (`SECURITY DEFINER` helpers), and `notifications` (`panel_result_id`, recipient update). |
| `supabase/migrations/006_notifications_recipient_only.sql` | Removes actor-based notification reads so only recipients can read their notifications. |

Apply order: existing `001`–`003` (or your current baseline) → `004_unified_inflammation_v2.sql` → `005_provider_portal_rls_and_notifications.sql` → `006_notifications_recipient_only.sql`.

**Phase B ingest:** saving **Admin → Data entry** calls `ingestPanelResultToUnifiedTest` (server).

**Phase C UI:** set `NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI=true`.

- **Dashboard:** v2 lens scores appear **in the same score grid** as APX/TAI/WLR (no separate “v2” block).
- **Report overview:** Under **Your scores**, legacy panel cards are followed by **How we read your inflammation** (lens tabs, domains, patterns)—same section as v1, not a separate page block. `?lens=` still sets the active tab.

## Supabase API / PostgREST

By default the JS client queries `public`. To query v2 tables from the browser or server client:

1. Expose the schema: **Dashboard → API → Exposed schemas** *or* run `supabase/scripts/expose-unified-inflammation-api.sql`, then wait ~1 min or **restart the project**.
2. Use the client: `supabase.schema('unified_inflammation').from('scoring_configs')…`

**Admin “Unified model” page:** add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` (Project Settings → API → `service_role` secret). The snapshot uses the service role so reads are reliable; without it, the app falls back to the user session and may still fail if PostgREST/RLS blocks access.

See `src/lib/unifiedInflammation.ts` for helpers.

## Integrating with the current PWA (high level)

1. **Tenants ↔ partners**  
   - v2 uses `tenants.id` (e.g. `tenant_ixg`).  
   - v1 uses `partners.id` (UUID).  
   - Use `partner_tenant_map` inside `004_unified_inflammation_v2.sql` (or app logic) to resolve which tenant config applies to a partner.

2. **Subjects ↔ auth users**  
   - v2 `subjects.external_subject_ref` should store a stable id (e.g. `auth.users.id::text`).  
   - The app upserts into `unified_inflammation.subjects` for **patient** roles (`getAppUser` + provider invite flow) when `SUPABASE_SERVICE_ROLE_KEY` is set and `004_unified_inflammation_v2.sql` (subjects grants) is applied.  
   - v1 continues to use `profiles` / `auth.users` as today until you migrate workflows.

3. **Data entry / scoring**  
   - Today: `panel_results`, `markers`, `canonical_result` JSON.  
   - v2: ingest into `unified_inflammation.test_marker_values` → scoring pipeline fills `test_module_results`, `test_domain_results`, `test_lens_results`, `test_pattern_results`, `test_legacy_panel_results`, etc.  
   - **Dual-write or migration job** during transition is recommended.

4. **Signal patterns**  
   - v1 app reads `public.signal_patterns` (admin UI + `signalPatterns.ts` triggers).  
   - v2 seed stores patterns in `unified_inflammation.signal_patterns` with different columns.  
   - Long-term: point `signalPatterns.ts` at v2 + map trigger JSON, or keep v1 library until parity testing is done.

## PDF reference

`All YAML and Supabase stuff.pdf` is the human-readable spec; the SQL here should stay aligned with it. If the PDF and `001`/`002` diverge, treat **the migrations under `supabase/migrations/004*`–`006*`** as the source of truth for this repo once merged.

## Cleanup

The files `001_*.sql` and `002_*.sql` in **this folder** remain as documentation / diff-friendly references. **Prefer editing the generated migrations** (`004`/`005`) and re-generating from docs if you maintain a script, or edit migrations directly and keep docs in sync.
