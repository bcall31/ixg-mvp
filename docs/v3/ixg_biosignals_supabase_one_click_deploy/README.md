# iXG BioSignals Companion — One-Click Supabase Deploy Package

**Canonical source of truth for this repo:** numbered files under `supabase/migrations/` (notably `004`, `014`, `015`, `016`, `022`, `023`). This folder is a portable snapshot for manual SQL Editor runs; apply migrations via `supabase db push` when developing.

This package contains the Supabase/Postgres migrations needed to support the updated BioSignals Companion model:

1. Unified inflammation model
2. Initial unified config seed
3. Versioned April 2026 marker percentile references
4. Patient experience dashboard upgrade
5. Provider-configurable action visibility
6. Dashboard payload RPC helper

## Execution Order

Run these files in Supabase SQL Editor or through your migration pipeline in this exact order:

1. `001_unified_inflammation_schema.sql`
2. `002_seed_unified_inflammation_config.sql`
3. `003_add_marker_reference_ranges_2026_04.sql`
4. `004_seed_marker_reference_ranges_2026_04.sql`
5. `005_patient_experience_upgrade_schema.sql`
6. `006_patient_experience_upgrade_seed.sql`
7. `007_patient_dashboard_rpc_helpers.sql`

## What Each File Does

### 001_unified_inflammation_schema.sql
Creates the core unified model schema:
- tenants
- providers
- subjects
- scoring configs
- biomarkers
- domains
- lenses
- intervention categories
- signal patterns
- tests and computed result tables
- legacy APX / TAI / WLR compatibility tables

### 002_seed_unified_inflammation_config.sql
Seeds:
- `tenant_ixg`
- config version `2.0.0`
- biomarkers
- domains
- modules
- lenses
- legacy panel views
- starter signal patterns
- intervention categories

### 003_add_marker_reference_ranges_2026_04.sql
Adds:
- `marker_reference_ranges`
- `marker_aliases`
- `reference_version` provenance columns on test/result tables

This supports the April 2026 percentile-derived reference model.

### 004_seed_marker_reference_ranges_2026_04.sql
Seeds the April 2026 marker percentile cutoffs:
- Tier 1 upper limit
- Tier 2 / P90 cutoff
- Tier 3 / P97.5 cutoff
- max observed
- sample count
- source type
- cohort strength
- aliases such as `MCP1 / CCL2`, `IL8 / CXCL8`, `COX2 / PTGS2`

### 005_patient_experience_upgrade_schema.sql
Adds the patient-facing dashboard upgrade:
- `test_priorities`
- `test_action_guidance`
- `test_top_interventions`
- `provider_configurations`
- `test_retest_guidance`
- `v_patient_dashboard_summary`

This supports:
- Top 3 Biological Priorities
- What You Can Do in the Next 30 Days
- Top Interventions Across Your Biology
- preserved Provider Optimization Plan CTA

### 006_patient_experience_upgrade_seed.sql
Seeds default provider configurations for existing providers and adds patient-experience copy/config into the active scoring config.

### 007_patient_dashboard_rpc_helpers.sql
Creates:
- `get_patient_dashboard_payload(test_id uuid)`

This RPC returns the redesigned dashboard payload in one call.

## Recommended Supabase Deployment

### Option A — SQL Editor
Open Supabase Dashboard → SQL Editor and run each migration in order.

### Option B — Supabase CLI
Copy files into your Supabase migrations folder and run:

```bash
supabase db push
```

### Option C — Cursor
Ask Cursor to apply the files in numerical order and verify tables/functions exist.

## Verification Queries

After deployment, run:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'marker_reference_ranges',
    'marker_aliases',
    'test_priorities',
    'test_action_guidance',
    'test_top_interventions',
    'provider_configurations',
    'test_retest_guidance'
  )
order by table_name;
```

Check the dashboard RPC exists (installed in schema `unified_inflammation` in the app repo):

```sql
select p.proname, n.nspname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.proname = 'get_patient_dashboard_payload';
```

Check the active config:

```sql
select tenant_id, config_version, is_active
from scoring_configs
where tenant_id = 'tenant_ixg'
order by created_at desc;
```

## Frontend Integration Notes

Use the RPC:

```ts
const { data, error } = await supabase.rpc('get_patient_dashboard_payload', {
  p_test_id: testId
});
```

Recommended dashboard order:

1. Inflammation Score
2. Your Top Biological Priorities
3. What You Can Do in the Next 30 Days
4. Most Impactful Actions Across Your Biology
5. Request a Provider Optimization Plan
6. Trends
7. Detailed Biology

## Important Product Guidance

Do **not** remove or replace the existing Optimization Plan workflow.

The new patient-facing section should be called:

**What You Can Do in the Next 30 Days**

The existing provider workflow should be reframed as:

**Request a Provider Optimization Plan**

This preserves the provider-authored plan as the formal, personalized, higher-authority deliverable.

## Compliance Guardrails

All patient-facing actions should remain:
- education-only
- no dosing unless provider-authored
- no diagnosis
- no treatment claims
- encourage provider review for supplements, IV therapy, and complex interventions

## Rollback Notes

These migrations are additive and should not break existing APX / TAI / WLR, lens, marker, or Optimization Plan behavior. To disable the new dashboard in frontend, simply ignore the new tables/RPC and keep the existing UI path.
