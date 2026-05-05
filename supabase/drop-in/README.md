# Drop-in: one-stop Supabase + app setup

Use this folder when you want a **single checklist** for pointing the app at a Supabase **dev branch** (or a fresh project), applying schema, and knowing what else to flip on.

---

## 1) Point the app at the right Supabase (dev branch vs production)

Supabase **database branches** are separate databases with their **own API URL and keys**. Your local `.env.local` must use a **matching set** from the same branch or project.

1. In [Supabase Dashboard](https://supabase.com/dashboard) open your organization → the **parent project** → **Branches** (or the branch project, depending on your UI).
2. Open the **dev / preview branch** you use for testing (not the production database).
3. Go **Project Settings → API** (on **that** branch).
4. Copy into repo-root **`.env.local`**:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** → `SUPABASE_SERVICE_ROLE_KEY` (server-only; never expose to the browser)
   - **IXG partner id** → `IXG_DEFAULT_PARTNER_ID` (UUID of the IXG row in `public.partners`; required for admin “Individual only” distribution mode — see `env.local.example`)

**Template:** copy `supabase/drop-in/env.local.example` → `.env.local` at the repo root and replace the placeholders.

**Common mistake:** mixing production **URL** with a branch **anon key**, or reusing production keys while the app still points at the branch URL. If Auth or RLS behaves oddly, re-check that all three values came from the **same** Supabase project/branch screen.

**Official docs:** [Supabase branching](https://supabase.com/docs/guides/platform/branches).

---

## 2) Apply schema (migrations) — recommended path

Canonical schema is **`supabase/migrations/*.sql`** in numeric order. Use this for dev branches and production so they stay aligned.

**Option A — Supabase CLI (linked to the branch project)**

```bash
# From repo root; link once per machine using the branch project’s ref
npx supabase link --project-ref YOUR_BRANCH_OR_PROJECT_REF

npx supabase db push
```

**Option B — Dashboard SQL**

Run each migration file in order in the branch’s **SQL Editor** (tedious but works when CLI is not available).

**Current migration chain** (also summarized in the repo root `README.md`):

`001` → `002` → `003` → `004` → `005` → `006` → `007` → `008` → `009` → `010` → `011` → `012` → `013` → `014` → `015` → `016` → `017` → `019` → `020`  
*(Skip gaps only if your team intentionally removed a file; this repo lists every file under `supabase/migrations/`.)*

After migrations:

- Expose **`unified_inflammation`** to the Data API if you use PostgREST for that schema: **Dashboard → Project Settings → API → Exposed schemas**, or run `supabase/scripts/expose-unified-inflammation-api.sql`.
- Set **`NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI=true`** in `.env.local` when you want patient/provider UI that reads v2 lens data (and ensure **`SUPABASE_SERVICE_ROLE_KEY`** is set for server paths that use the service role).

---

## 3) Seed-only SQL (catalog + reference data, no auth/panels)

When the branch already has **schema from migrations** but **no catalog rows** (or you need to re-upsert reference data), run **`supabase/drop-in/seed_catalog_data.sql`** in the SQL Editor (or `psql "$DATABASE_URL" -f supabase/drop-in/seed_catalog_data.sql`).

It concatenates, in order:

- `public.report_forms`, `public.markers`, `public.marker_map` (APX/TAI/WLR + biomarker list + LDH ratio)
- `public.markers` descriptions (migration `007`)
- `unified_inflammation.*` tenant `tenant_ixg` catalog (excerpt from migration `004`)
- `unified_inflammation.marker_reference_ranges` + aliases (`015`)
- Active scoring config **2.1.0** (`016`)
- Supplementation framework tables + JSON config + starter compounds (`012`), IL6 key fix (`017`), full mappings (`019`)
- Lens description refresh (`020`)

**Regenerate** this file after you change any of those sources:

```bash
bash supabase/drop-in/build_seed_catalog_data.sh
```

**Still manual after seed:** insert **`public.partner_tenant_map`** so v2 ingest resolves `tenant_id` for your partner (see header comment in `seed_catalog_data.sql`).  
**Not in this file:** legacy `intervention-library.sql` / v1 `signal_patterns` bulk copy — use `supabase/scripts/` if your app still reads those tables for v1-only flows.

---

## 4) Single-file SQL bootstrap (optional / greenfield)

- **`full_schema_and_seed.sql`** — concatenated **legacy** bootstrap (historically migrations `001`–`007` plus scripts). Useful for **empty** Postgres or a brand-new Supabase project when you want one paste in SQL Editor. (Prefer **`seed_catalog_data.sql`** + migrations for dev branches.)

**Caveats:**

- It may **lag** behind the latest numbered migrations in `supabase/migrations/` (see section 2 for the full chain). Prefer **`db push`** for branches you keep long-term.
- Re-running on a non-empty database usually fails on existing types/policies.

Piece files used to rebuild or patch the monolith:

| File | Role |
|------|------|
| `_report-forms-and-markers-fixed.sql` | Report forms + markers (idempotent policy fixes) |
| `_ixg_markers_seed.sql` | Marker seed from CSV |
| `_optional_tail.sql` | Optional demo partner, storage notes, PostgREST |

Regenerate **`full_schema_and_seed.sql`** using the `cat` sequence in that file’s header (or your team’s documented shell block).

**Not included in SQL:**

- `intervention-library-seed.json` — app/API import path.
- `scripts/create-admin.sql` — needs a real `auth.users` id.

---

## 5) Storage, auth, and ops

1. **Storage:** create bucket **`provider-assets`** if you use partner logos (`supabase/scripts/image-bucket.sql` or Dashboard).
2. **Admin users:** promote an existing Auth user with `supabase/scripts/create-admin.sql` (after someone has signed up once on that branch).
3. **Utility SQL:** see **`supabase/scripts/README.md`** (dummy panels, expose schema, etc.).

---

## 6) Run the app

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Use **`NEXT_PUBLIC_SITE_URL=http://localhost:3000`** so email/link helpers resolve correctly on dev.

---

## Quick checklist (dev branch)

- [ ] Branch created in Supabase; **API** tab open for **that** branch  
- [ ] `.env.local` from `env.local.example` with **matching** URL + anon + service_role + `IXG_DEFAULT_PARTNER_ID`  
- [ ] `npx supabase db push` (or equivalent migrations) on the branch DB  
- [ ] If tables exist but catalog rows are empty: run **`seed_catalog_data.sql`**  
- [ ] `unified_inflammation` exposed if you use v2 API reads from PostgREST  
- [ ] `NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI=true` when testing unified UI  
- [ ] Storage bucket + admin user if you need those flows  

For Postmark, Auth hooks, OpenAI, and PostHog, see the root **`README.md`** environment section.
