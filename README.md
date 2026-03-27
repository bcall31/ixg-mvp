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

- Node.js 18+ and npm
- Supabase project (cloud or local) with API keys

### 2) Install dependencies

```bash
npm install
```

### 3) Configure environment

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

### 4) Apply database migrations (required)

Run migrations in sequence through your normal Supabase migration flow.
Current required baseline in this repo:

1. `001_initial.sql`
2. `002_provider_update_partners.sql`
3. `003_optimization_plans.sql`
4. `004_unified_inflammation_v2.sql` (unified inflammation schema, seed, partner map, service_role grants, ingest index)
5. `005_provider_portal_rls_and_notifications.sql` (provider panel/plan access, non-recursive `profiles` policies, notification columns and policies)
6. `006_notifications_recipient_only.sql` (hardens notifications read access to recipients only)

If your database already recorded the older split migrations (`004_unified_inflammation_v2_schema` through `012_notifications_read_policy`), keep that history; do not re-apply the combined files as new versions without using Supabase migration repair or a fresh database.

If using Supabase CLI:

```bash
npx supabase db push
```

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
