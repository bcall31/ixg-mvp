-- =============================================================================
-- Demo / dummy data: 6 panel results over ~4 months, fold values chosen so that
-- after unified ingest, lens scores DECREASE over time (newer = lower 0–100).
--
-- Exponential decay from a *very* high oldest draw. Under 2026.04 reference
-- bands, tier4 (“above p97.5”) needs high folds per marker (e.g. TNFA > ~38.5,
-- IL6 > ~21). A modest shared scale (~12×) never reaches TNFA tier4, so unified
-- lens scores plateau in the ~60s. This script uses a large amplitude so i=0
-- sits deep in tier4 on several cytokines (scores can approach the high 80s–90s
-- depending on lens weights).
--
-- The tail uses a raised floor (~1.15+) so the last three draws are still “low”
-- but not identical sub-1.4 folds (which read as duplicate zeros on charts).
--
-- Parity with Admin → Data entry (same user):
--   Yes for the *data model*: this inserts the same two tables the UI uses:
--   public.panel_results, then public.panel_result_markers (panel_result_id,
--   report_form_id, marker_id, fold_value). Unified scoring reads marker names
--   from public.markers and does not depend on which form column you picked, as
--   long as the marker is the same row.
--
--   Differences from the UI:
--   • Data entry saves optional header fields (email, accession, DOB, …) and
--     usually *all* mapped markers in one panel; this script only sets user_id,
--     report_date, accession_number, notes and six markers on APX (type=1).
--   • After save, Data entry automatically POSTs /api/admin/ingest-unified-panel.
--     Raw SQL does not — you must run that ingest once per panel_result (or the
--     patient will not see unified lens scores / history for those rows).
--
-- Prerequisites:
--   - public.report_forms + public.markers + public.marker_map seeded (e.g. APX
--     type=1 with IL6, TNFA, IL1B, CRP, LDHA, LDHB).
--   - Migrations through 016 applied if you use scoring 2.1.0 + 2026.04 refs.
--
-- Steps:
--   1) Set v_patient_user_id below to a real patient profiles.id (auth.users.id).
--   2) Run this script in the SQL editor (service_role / postgres bypasses RLS).
--   3) For each inserted row, run unified ingest (admin):
--        POST /api/admin/ingest-unified-panel
--        Body: { "panel_result_id": "<uuid from listing query>" }
--      Oldest first is optional; ingest is idempotent per panel_result id.
--
-- Cleanup (optional): see bottom of file.
-- =============================================================================

DO $$
DECLARE
  -- Replace with a real patient profiles.id (same as auth.users.id).
  v_patient_user_id uuid := '92567df5-f16e-4fce-a1ab-252bf54ade50'::uuid;

  v_rf uuid;
  v_il6 uuid;
  v_tnfa uuid;
  v_il1b uuid;
  v_crp uuid;
  v_ldha uuid;
  v_ldhb uuid;
  v_pr uuid;
  i int;
  v_scale numeric;
  v_report_date date;
BEGIN
  IF v_patient_user_id = '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'Set v_patient_user_id to a real patient UUID (profiles.id).';
  END IF;

  SELECT id INTO v_rf FROM public.report_forms WHERE type = 1 LIMIT 1;
  IF v_rf IS NULL THEN
    RAISE EXCEPTION 'report_forms row for APX (type=1) not found. Seed report forms + markers first.';
  END IF;

  SELECT id INTO v_il6 FROM public.markers WHERE name = 'IL6' LIMIT 1;
  SELECT id INTO v_tnfa FROM public.markers WHERE name = 'TNFA' LIMIT 1;
  SELECT id INTO v_il1b FROM public.markers WHERE name = 'IL1B' LIMIT 1;
  SELECT id INTO v_crp FROM public.markers WHERE name = 'CRP' LIMIT 1;
  SELECT id INTO v_ldha FROM public.markers WHERE name = 'LDHA' LIMIT 1;
  SELECT id INTO v_ldhb FROM public.markers WHERE name = 'LDHB' LIMIT 1;

  IF v_il6 IS NULL OR v_tnfa IS NULL OR v_il1b IS NULL OR v_crp IS NULL
     OR v_ldha IS NULL OR v_ldhb IS NULL THEN
    RAISE EXCEPTION 'One or more marker rows missing (IL6, TNFA, IL1B, CRP, LDHA, LDHB). Run marker seed.';
  END IF;

  FOR i IN 0..5 LOOP
    -- Oldest: 120 days ago; newest: today. Step ~24 days apart.
    v_report_date := (current_date - (120 - i * 24))::date;
    -- Large amplitude + raised floor: i=0 drives TNFA/IL6/CRP into tier4+;
    -- i=5 stays ~1.2–2.7× on key markers (mild / low-mild), not three identical zeros.
    v_scale := 1.15 + 44.0 * exp(-0.82 * i::numeric);

    INSERT INTO public.panel_results (
      user_id,
      report_date,
      accession_number,
      notes
    )
    VALUES (
      v_patient_user_id,
      v_report_date,
      'DUMMY-IXG-DEMO-' || lpad(i::text, 2, '0'),
      'Demo: i=0 max tier4+ folds; tail raised so last draws stay visibly distinct (not duplicate 0).'
    )
    RETURNING id INTO v_pr;

    INSERT INTO public.panel_result_markers (panel_result_id, report_form_id, marker_id, fold_value)
    VALUES
      (v_pr, v_rf, v_il6, round((v_scale * 1.62)::numeric, 4)),
      (v_pr, v_rf, v_tnfa, round((v_scale * 1.38)::numeric, 4)),
      (v_pr, v_rf, v_il1b, round((v_scale * 1.48)::numeric, 4)),
      (v_pr, v_rf, v_crp, round((v_scale * 0.95)::numeric, 4)),
      (v_pr, v_rf, v_ldha, round((v_scale * 1.24)::numeric, 4)),
      (v_pr, v_rf, v_ldhb, round((v_scale * 0.76)::numeric, 4));
  END LOOP;
END $$;

-- List new panel_result ids for ingest (replace user id if you filter by user):
-- SELECT id, report_date, accession_number
-- FROM public.panel_results
-- WHERE accession_number LIKE 'DUMMY-IXG-DEMO-%'
-- ORDER BY report_date
-- ;

-- Optional: remove demo rows (same patient user id as above)
-- DELETE FROM public.panel_result_markers
-- WHERE panel_result_id IN (
--   SELECT id FROM public.panel_results
--   WHERE accession_number LIKE 'DUMMY-IXG-DEMO-%'
--     AND user_id = '00000000-0000-0000-0000-000000000000'::uuid
-- );
-- DELETE FROM public.panel_results
-- WHERE accession_number LIKE 'DUMMY-IXG-DEMO-%'
--   AND user_id = '00000000-0000-0000-0000-000000000000'::uuid
-- ;
