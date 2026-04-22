#!/usr/bin/env bash
# Regenerate seed_catalog_data.sql from canonical migration + drop-in sources.
# Run from repo root: bash supabase/drop-in/build_seed_catalog_data.sh

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DI="$ROOT/supabase/drop-in"
M="$ROOT/supabase/migrations"

{
  printf '%s\n' "-- ============================================================================="
  printf '%s\n' "-- iXG BioSignals Companion — SEED CATALOG DATA ONLY (generated file)"
  printf '%s\n' "-- ============================================================================="
  printf '%s\n' "-- Regenerate: bash supabase/drop-in/build_seed_catalog_data.sh"
  printf '%s\n' "-- Prerequisites: all migrations applied (empty row data is OK)."
  printf '%s\n' "-- Safe to re-run: uses ON CONFLICT / IF NOT EXISTS / DO blocks where applicable."
  printf '%s\n' "-- Run in Supabase SQL Editor as postgres, or: psql \"\$DATABASE_URL\" -f seed_catalog_data.sql"
  printf '%s\n' "--"
  printf '%s\n' "-- Order: public report forms + markers → marker descriptions → unified_inflammation"
  printf '%s\n' "--   tenant catalog → reference ranges 2026.04 → scoring 2.1.0 → supplementation"
  printf '%s\n' "--   framework + April 2026 mappings + lens description refresh."
  printf '%s\n' "-- ---------------------------------------------------------------------------"
  printf '%s\n' "-- NOT included: auth.users, panel_results, partners (create via app / admin)."
  printf '%s\n' "-- NOT included: public.partner_tenant_map (link your partner UUID after a partner exists):"
  printf '%s\n' "--   insert into public.partner_tenant_map (partner_id, tenant_id)"
  printf '%s\n' "--   select id, 'tenant_ixg' from public.partners where slug = 'your-slug' limit 1"
  printf '%s\n' "--   on conflict (partner_id) do update set tenant_id = excluded.tenant_id;"
  printf '%s\n' "-- ============================================================================="
  printf '\n'
  echo "-- --- Public: report forms + LDH ratio marker (from drop-in/_report-forms-and-markers-fixed.sql) ---"
  sed -n '176,197p' "$DI/_report-forms-and-markers-fixed.sql"
  printf '\n'
  echo "-- --- Public: biomarker rows + marker_map (from _ixg_markers_seed.sql) ---"
  cat "$DI/_ixg_markers_seed.sql"
  printf '\n'
  echo "-- --- Public: marker descriptions (migration 007) ---"
  cat "$M/007_marker_descriptions_ixg_reports.sql"
  printf '\n'
  echo "-- --- unified_inflammation: tenant_ixg catalog seed (migration 004 excerpt) ---"
  sed -n '413,921p' "$M/004_unified_inflammation_v2.sql"
  printf '\n'
  echo "-- --- unified_inflammation: marker reference ranges 2026.04 (migration 015) ---"
  cat "$M/015_seed_marker_reference_ranges_2026_04.sql"
  printf '\n'
  echo "-- --- unified_inflammation: activate scoring config 2.1.0 (migration 016) ---"
  cat "$M/016_scoring_config_2_1_0_reference_2026_04.sql"
  printf '\n'
  echo "-- --- Public: supplementation tables + config + starter compounds (migration 012) ---"
  cat "$M/012_supplementation_iv_intervention_framework.sql"
  printf '\n'
  echo "-- --- Public: IL6 key alignment (migration 017) ---"
  cat "$M/017_compound_marker_codes_align_canonical_il6.sql"
  printf '\n'
  echo "-- --- Public: April 2026 supplementation mappings (migration 019) ---"
  cat "$M/019_ixg_supplementation_framework_2026_04_full_mappings.sql"
  printf '\n'
  echo "-- --- unified_inflammation: lens copy refresh (migration 020) ---"
  cat "$M/020_lens_descriptions_metabolic_adaptation_athletic_2026_04.sql"
} > "$DI/seed_catalog_data.sql"

echo "Wrote $DI/seed_catalog_data.sql ($(wc -l < "$DI/seed_catalog_data.sql") lines)"
