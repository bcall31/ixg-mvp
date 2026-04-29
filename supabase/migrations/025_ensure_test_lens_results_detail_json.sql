-- Ensure athletic/per-lens structured payload column exists for ingest.

begin;

alter table if exists unified_inflammation.test_lens_results
  add column if not exists detail_json jsonb;

comment on column unified_inflammation.test_lens_results.detail_json is
  'Lens-specific structured output (e.g. athletic readiness, recovery state, flags).';

commit;
