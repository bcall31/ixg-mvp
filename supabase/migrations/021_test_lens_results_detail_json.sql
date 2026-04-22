-- Optional structured lens output (athletic performance framework, etc.) for patient UI.

begin;

set local search_path to unified_inflammation, public;

alter table test_lens_results
  add column if not exists detail_json jsonb;

comment on column test_lens_results.detail_json is
  'Lens-specific structured output (e.g. athletic readiness, recovery state, flags).';

commit;
