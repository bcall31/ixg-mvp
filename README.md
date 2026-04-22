# iXG BioSignals Companion

Partner-branded web app for patient-facing biomarker results, provider workflows, and admin operations.

## What The App Does 

- **Patient experience** 
  - Dashboard with latest result summary and integrated score.
  - History and trend tracking across test dates.
  - Per-test optimization plan view.
  - “Request plan” action when guidance is not yet available.
- **Provider experience**
  - Partner dashboard and patient list.
  - Patient detail view with per-test optimization-plan creation.
  - Two plan creation modes: manual entry or AI draft generation.
- **Admin experience**
  - Data entry for unified marker panel values.
  - Marker management, provider management, and unified inflammation model tools.
- **Notifications**
  - In-app notification panel for workflow events (including patient plan requests).
- **Branding**
  - Partner theme colors and dynamic brand-driven text styling across the app.

## Tech Stack

- `Next.js 14` (App Router), TypeScript, Tailwind CSS
- Supabase Auth + Postgres (RLS policies)
- Chart.js / react-chartjs-2 for trends

## Core App Areas

- `src/app/app/*` - patient app routes
- `src/app/admin-portal/*` - admin/provider portal
- `src/app/api/*` - server routes (provider/admin/patient actions)
- `src/lib/*` - data access, scoring, auth/session helpers
- `supabase/migrations/*` - canonical DB evolution
- `supabase/scripts/*` - manual utility SQL

## Development Setup (Run In Order)

### 1) Prerequisites

- **Node.js 20+** and **npm 10+** (required by this repo’s `engines` and current Supabase / Next toolchains). Use [nvm](https://github.com/nvm-sh/nvm): `nvm install` / `nvm use` (see `.nvmrc`).
- Supabase project (cloud or local) with API keys

### 2) Install dependencies

```bash
rm -rf node_modules
npm install
```

If `npm install` still fails, delete any stale `package-lock.json` and reinstall so the lockfile is regenerated on Node 20 (an incomplete lockfile will break installs).

### 3) Configure environment

**One-stop checklist** (Supabase **dev branch** vs prod, matching API keys, migrations order, optional SQL bootstrap): see **`supabase/drop-in/README.md`** and copy **`supabase/drop-in/env.local.example`** → `.env.local` at the repo root.

Create/update `.env.local` with at least:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

Optional (AI optimization draft):

```bash
IXG_OPTIMIZATION_PLAN_OPENAI_API_KEY=...
# optional override
IXG_OPTIMIZATION_PLAN_OPENAI_MODEL=gpt-4o-mini
```

Optional (Postmark — see `src/lib/postmark/`):

**App-triggered email** (optimization plan request → providers; plan published → patient) uses the Postmark API from API routes. Set:

```bash
POSTMARK_SERVER_TOKEN=...          # server API token (never NEXT_PUBLIC_)
POSTMARK_FROM_EMAIL=noreply@your-verified-domain.com
POSTMARK_MESSAGE_STREAM=outbound   # transactional stream (default)
# Links inside emails (recommended for production)
NEXT_PUBLIC_SITE_URL=https://your-domain.com
```

If these are unset, the app still creates in-app notifications; email is skipped.

**Supabase Auth email** (sign-up confirmation, password reset, magic links, invites) is normally sent by **Supabase**. You can deliver it through Postmark in either of these ways (pick **one** per project):

1. **SMTP (no app route)** — Dashboard **Authentication → SMTP** with [Postmark SMTP](https://postmarkapp.com/support/article/integrating-postmark-with-supabase-via-smtp) (same verified sender domain as `POSTMARK_FROM_EMAIL`).

2. **Send Email hook (this app)** — Supabase calls your deployed app, which sends via the Postmark API.

   - Deploy with the same Postmark vars as above (`POSTMARK_SERVER_TOKEN`, `POSTMARK_FROM_EMAIL`).
   - In **Authentication → Hooks → Send Email**, set the hook URL to  
     `https://<your-production-domain>/api/auth/send-email-hook`  
     (use your real domain; `NEXT_PUBLIC_SITE_URL` / Vercel URL is for links *inside* emails, not for where Supabase POSTs).
   - Create the hook and copy the signing secret into `.env.local` / Vercel:

     ```bash
     # Full value from Supabase (often starts with v1,whsec_ — paste as-is)
     SEND_EMAIL_HOOK_SECRET=v1,whsec_...
     ```

   - Implementation: `src/app/api/auth/send-email-hook/route.ts` verifies the payload with `standardwebhooks` and sends mail via `src/lib/postmark/supabaseAuthHook.ts`.  
   - When the Send Email hook is **enabled**, Supabase uses the hook for Auth mail instead of custom SMTP for those events (see [Send Email hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)).

Install (already listed in `package.json`): `npm install` (includes `postmark` and `standardwebhooks`).

Optional (PostHog product analytics — see `src/components/analytics/PostHogProvider.tsx`):

```bash
NEXT_PUBLIC_POSTHOG_KEY=phc_...
# US cloud default; use https://eu.i.posthog.com for EU
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
```

### 4) Apply database migrations (required)

Run migrations in sequence through your normal Supabase migration flow.
Current required baseline in this repo:

1. `001_initial.sql`
2. `002_provider_update_partners.sql`
3. `003_optimization_plans.sql`
4. `004_unified_inflammation_v2.sql` (unified inflammation schema, seed, partner map, service_role grants, ingest index)
5. `005_provider_portal_rls_and_notifications.sql` (provider panel/plan access, non-recursive `profiles` policies, notification columns and policies)
6. `006_notifications_recipient_only.sql` (hardens notifications read access to recipients only)
7. `007_marker_descriptions_ixg_reports.sql` (copy-aligned biomarker descriptions on `public.markers`)
8. `008_panel_results_results_email_sent_at.sql` (dedupe “results ready” email tracking)
9. `009_partners_primary_color_default_white.sql` (default partner primary color)
10. `010_profiles_discuss_with_provider.sql` (“discuss with provider” lock columns)
11. `011_unified_inflammation_service_role_schema_usage.sql` (grant `USAGE` on `unified_inflammation` to `service_role`)
12. `012_supplementation_iv_intervention_framework.sql` (supplementation / IV compound model + related public tables)
13. `013_unified_inflammation_rls.sql` (RLS on unified inflammation; tenant resolution helper)
14. `014_marker_reference_ranges_2026_04.sql` (reference tables + graph provenance in `unified_inflammation`)
15. `015_seed_marker_reference_ranges_2026_04.sql` (seed `marker_reference_ranges` / aliases for `tenant_ixg`, version `2026.04`)
16. `016_scoring_config_2_1_0_reference_2026_04.sql` (activate scoring config **2.1.0** with `reference_distribution_version: "2026.04"`)
17. `017_compound_marker_codes_align_canonical_il6.sql`
18. `019_ixg_supplementation_framework_2026_04_full_mappings.sql`
19. `020_lens_descriptions_metabolic_adaptation_athletic_2026_04.sql`

If your database already recorded the older split migrations (`004_unified_inflammation_v2_schema` through `012_notifications_read_policy`), keep that history; do not re-apply the combined files as new versions without using Supabase migration repair or a fresh database.

If using Supabase CLI:

```bash
npx supabase db push
```

#### Marker reference distribution (April 2026)

The app uses a **single canonical** reference block for scoring bands and UI:

- **File:** `src/config/marker_reference_ranges_2026_04.json` (imported by `src/lib/markerReferenceDistribution.ts`).
- **Database:** `014` creates `unified_inflammation.marker_reference_ranges` (and related objects); `015` seeds rows for tenant `tenant_ixg` at reference version `2026.04`. Keep the JSON and seed aligned when you change cutoffs or marker lists.
- **Scoring config:** `016` sets active `unified_inflammation.scoring_configs` to version **2.1.0** for `tenant_ixg`, with the same lens/domain/pattern catalog as **2.0.0** plus `reference_distribution_version: "2026.04"` in `config_json`. The pipeline uses that flag (and the JSON) for tier bands and suppressed markers.

There is **no** second copy of this JSON under `docs/`—duplicates drift. Document changes in git history and update `src/config/marker_reference_ranges_2026_04.json` plus migration `015` together.

**Aliases:** e.g. **IL1RA** and **IL1RN** map to the same canonical row; some markers are **suppressed from scoring** (`suppress_from_scoring`) or use restored/limited cohort notes—see the JSON `reference_source_note` / `global_rules.sample_note`.

**Existing panel results:** rows ingested before `016` may have been scored under 2.0.0. Re-run ingest or your backfill path if you need stored module/domain/lens outputs refreshed against 2.1.0 + the April 2026 distribution.

### 5) Start the app

```bash
npm run dev
```

Open `http://localhost:3000`.

## Useful Routes

- `/sign-in` - auth entry
- `/app` - patient dashboard
- `/app/history` - patient history
- `/app/plan` - patient optimization plan list
- `/admin-portal/dashboard` - admin/provider dashboard
- `/admin-portal/data-entry` - unified marker data entry
- `/admin-portal/optimization-plans` - provider optimization workflows

## SQL Script Notes

- Prefer `supabase/migrations/*` for reproducible changes.
- Use `supabase/scripts/README.md` for manual utility SQL guidance.
- Do not re-run legacy bootstrap scripts in active environments unless intentionally repairing data.
