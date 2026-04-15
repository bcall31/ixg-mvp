-- Activate scoring config 2.1.0: same lens/domain/pattern catalog as 2.0.0, with April 2026 reference distribution (see JSON + TS).
-- App reads reference_distribution_version and loads src/config/marker_reference_ranges_2026_04.json in sync with DB.

begin;

set local search_path to unified_inflammation, public;

update scoring_configs
set is_active = false
where tenant_id = 'tenant_ixg'
  and is_active = true;

insert into scoring_configs (tenant_id, config_version, is_active, interpretation_tier, config_json)
select
  tenant_id,
  '2.1.0',
  true,
  interpretation_tier,
  config_json || jsonb_build_object('reference_distribution_version', '2026.04')
from scoring_configs
where tenant_id = 'tenant_ixg'
  and config_version = '2.0.0'
on conflict (tenant_id, config_version) do update
set
  interpretation_tier = excluded.interpretation_tier,
  config_json = excluded.config_json,
  is_active = excluded.is_active;
commit;
