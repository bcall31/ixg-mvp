# Unified Inflammation v2 — overhaul phases

Track incremental work so v1 (`public.*`) and v2 (`unified_inflammation.*`) can coexist.

## Done (baseline)

- [x] Isolated schema migrations `004` / `005` (no collision with `public.tests`)
- [x] Optional `006` `partner_tenant_map` (partner → tenant)
- [x] `expose-unified-inflammation-api.sql` for PostgREST
- [x] `src/lib/unifiedInflammation.ts` — admin snapshot, `resolveUnifiedTenantIdForPartner`
- [x] Admin page **Unified model** — config JSON, counts, domain/lens previews

## Next (suggested order)

### Phase A — Subjects & partner wiring

- [x] Insert / sync `unified_inflammation.subjects` when a patient profile is created (`external_subject_ref` = `auth.users.id` text, `tenant_id` from `resolveUnifiedTenantIdForPartner`) — see `ensureUnifiedInflammationSubjectForPatient` in `src/lib/unifiedInflammation.ts`, called from `getAppUser` (patients) + `POST /api/provider/create-patient`. Requires `SUPABASE_SERVICE_ROLE_KEY` + `004_unified_inflammation_v2.sql` (subjects `service_role` grants).
- [x] Admin read-only view of `partner_tenant_map` + subject count on **Unified model** page (service role). Edits: SQL from migration `006` / README.

### Phase B — Ingest & scoring (backend)

- [x] Pipeline: `panel_results` / marker folds → `unified_inflammation.test_marker_values` → scoring fills `test_module_results`, `test_domain_results`, `test_lens_results`, `test_pattern_results`, `test_legacy_panel_results` — see `src/lib/unifiedInflammationPipeline.ts`, triggered after admin **Data entry** save via `POST /api/admin/ingest-unified-panel`. Requires migrations **007** + **008** (`SUPABASE_SERVICE_ROLE_KEY`).
- [x] Idempotency: `tests.metadata.v1_panel_result_id` = v1 `panel_results.id` (unique index in migration **008**; re-ingest deletes prior v2 test and replaces).
- [ ] Optional backfill: for `panel_results` created before this deploy, call `POST /api/admin/ingest-unified-panel` with each `panel_result_id` (admin session) or script with service role.

### Phase C — Patient app reads

- [x] Feature flag `NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI=true`: patient dashboard loads v2 lens summaries via `getUnifiedV2BridgeForPanelResults` when a finalized v2 test exists for each panel.
- [x] Report page **Interpretation lenses**: `getUnifiedV2LensReportForPanelResult` + `PatientLensExplorer` — tabs filter domains (and pattern list by scope); `?lens=` query param.
- [x] Fallback: v1 panel scores unchanged; v2 block is additive when flag off or no v2 rows.

### Phase D — Decommission

- [ ] Single source of truth for headlines (v2 patterns vs `public.signal_patterns`)
- [ ] Retire duplicate config once all partners on v2 ingest

---

Update this file as phases complete.
