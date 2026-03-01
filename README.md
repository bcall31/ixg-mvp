# iXG BioSignals Companion PWA

Partner-branded Progressive Web App for molecular (biomarker) results: dashboard, trends, deep-dive modules, and compliant CTAs. Built from the design docs in this repo.

## Stack

- **Next.js 14** (App Router), TypeScript, Tailwind CSS
- **Multi-tenant** by partner slug: `/p/[partnerSlug]/...`
- **Canonical results JSON** as the app data contract (see `src/data/sample-result.json` and `src/lib/types.ts`)
- **Recharts** for trend over time

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000); you’ll be redirected to `/app` (unauthenticated users go to `/sign-in`).

## Routes

| Route | Description |
|-------|-------------|
| `/p/demo` | Partner welcome (demo partner) |
| `/p/demo/consent` | Disclaimer + consent gate before results |
| `/p/demo/dashboard` | Results dashboard: delta summary, module scores, trend chart, CTAs |
| `/p/demo/dashboard?focus=wlr_systemic_inflammation,wlr_adipose_inflammation` | Focus mode: reorders scores so selected modules appear first |
| `/p/demo/module/[moduleId]` | Deep dive: observed pattern, education, lifestyle domains, CTAs |

## Partners

- **demo** – Blue theme, sample WLR result
- **hydroiv** – Teal theme (`/p/hydroiv`); same sample result for now

Partner config: `src/lib/partners.ts`. White-label: primary/accent colors, app name, CTA URLs.

## Data

- **Sample result**: `src/data/sample-result.json` (canonical JSON; WLR panel).
- **Types**: `src/lib/types.ts` (CanonicalResult, scores, modules, CTAs, compliance).
- Design docs (Word/PNG) and extracted `.txt` files remain in the repo for reference.

## Compliance

- Disclaimers on consent and in-app.
- No diagnosis, medication, or dosing; education-only framing.
- Partner CTAs: “Book a results review”, “Order next test” (configurable URLs).

## Supabase schema (summary)

- **partners** – slug, name, logo_url, primary_color, cta_consult_url, cta_retest_url, etc.
- **profiles** – id (auth.users), role, partner_id, full_name; RLS so users see/update own row.
- **tests** – user_id, partner_id, panel_type, collection_date, status; RLS by role (patient own, provider/admin same partner).
- **results** – test_id, canonical_result (JSONB); RLS same as tests.
- **consents** – user_id, partner_id, version, accepted_at.

See `supabase/migrations/001_initial.sql`. Optional: trigger to create profile on sign-up (commented in migration); app creates profile on first load if missing.

## Next steps (not in MVP)

- PDF upload + parsing → canonical JSON
- Partner admin UI for branding/CTAs
- Real trend data from multiple tests per user
- Notifications (bell icon)
- Magic link / OAuth in addition to email+password
