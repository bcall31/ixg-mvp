-- Versioned marker percentile references (April 2026) + provenance columns on unified_inflammation test graph.
-- Tables live in unified_inflammation; FK to unified_inflammation.tenants.

begin;

set local search_path to unified_inflammation, public;

create table if not exists marker_reference_ranges (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants (id) on delete cascade,
  reference_version text not null,
  marker_code text not null,
  display_name text not null,
  gene_symbol text,
  tier_method text not null default 'fixed_normal_plus_empirical_percentiles',
  tier1_normal_upper_limit numeric(18,6),
  tier2_p90_cutoff numeric(18,6),
  tier3_p97_5_cutoff numeric(18,6),
  max_observed numeric(18,6),
  sample_count integer,
  reference_source_type text not null default 'updated_dataset'
    check (reference_source_type in ('updated_dataset','legacy_restored','insufficient_data','manual_override')),
  reference_cohort_strength text not null default 'standard'
    check (reference_cohort_strength in ('robust','standard','limited','insufficient')),
  reference_source_note text,
  methodology_note text,
  suppress_from_scoring boolean not null default false,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tenant_id, reference_version, marker_code)
);

create index if not exists idx_marker_reference_ranges_active
  on marker_reference_ranges (tenant_id, reference_version, is_active);

create table if not exists marker_aliases (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null references tenants (id) on delete cascade,
  reference_version text not null,
  marker_code text not null,
  alias text not null,
  alias_type text not null
    check (alias_type in ('canonical','display','gene_symbol','legacy_label','external_label')),
  created_at timestamptz not null default now(),
  unique (tenant_id, reference_version, alias)
);

alter table tests
  add column if not exists reference_version text;

alter table test_marker_results
  add column if not exists reference_version text,
  add column if not exists tier_method text,
  add column if not exists reference_cohort_strength text,
  add column if not exists sample_count integer;

alter table test_module_results
  add column if not exists reference_version text;

alter table test_domain_results
  add column if not exists reference_version text;

alter table test_lens_results
  add column if not exists reference_version text;

alter table test_pattern_results
  add column if not exists reference_version text;

alter table test_legacy_panel_results
  add column if not exists reference_version text;

comment on table marker_reference_ranges is
  'Versioned reference cutoffs per biomarker: tier1 normal limit, marker-specific p90 / p97.5 cutoffs, cohort strength, provenance.';

comment on table marker_aliases is
  'Alias lookup for dual naming (e.g. MCP1/CCL2, IL8/CXCL8, COX2/PTGS2).';

alter table marker_reference_ranges enable row level security;
alter table marker_aliases enable row level security;

drop policy if exists "ui_marker_reference_ranges_select_tenant" on marker_reference_ranges;
create policy "ui_marker_reference_ranges_select_tenant"
  on marker_reference_ranges for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_marker_aliases_select_tenant" on marker_aliases;
create policy "ui_marker_aliases_select_tenant"
  on marker_aliases for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

grant select on table marker_reference_ranges to authenticated, service_role;
grant select on table marker_aliases to authenticated, service_role;

commit;
