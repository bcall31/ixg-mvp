-- Seed tenant_ixg with April 2026 marker percentile reference rows + aliases.
-- IL1RA matches unified_inflammation.biomarkers marker_code (insufficient_data / suppress scoring).

begin;

set local search_path to unified_inflammation, public;

insert into marker_reference_ranges (
  tenant_id, reference_version, marker_code, display_name, gene_symbol, tier_method,
  tier1_normal_upper_limit, tier2_p90_cutoff, tier3_p97_5_cutoff, max_observed,
  sample_count, reference_source_type, reference_cohort_strength, reference_source_note,
  methodology_note, suppress_from_scoring, is_active
)
values
  ('tenant_ixg','2026.04','MCP1','MCP1 / CCL2','CCL2','fixed_normal_plus_empirical_percentiles',1.40,9.60,27.82,3732.40,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CD163','CD163','CD163','fixed_normal_plus_empirical_percentiles',1.40,6.40,22.89,5175.20,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL8','IL8 / CXCL8','CXCL8','fixed_normal_plus_empirical_percentiles',1.40,7.09,32.01,5308.60,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL17','IL17','IL17','fixed_normal_plus_empirical_percentiles',1.40,34.94,184.18,25639952.60,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IFNG','IFNG','IFNG','fixed_normal_plus_empirical_percentiles',1.40,6.82,22.16,6399.80,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','NLRP3','NLRP3','NLRP3','fixed_normal_plus_empirical_percentiles',1.40,5.09,11.31,3311.70,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CASP1','CASP1','CASP1','fixed_normal_plus_empirical_percentiles',1.40,5.16,13.66,9236.30,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL1B','IL1B','IL1B','fixed_normal_plus_empirical_percentiles',1.40,5.30,20.80,6101.20,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL6','IL6','IL6','fixed_normal_plus_empirical_percentiles',1.40,7.10,21.07,4657.60,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL10','IL10','IL10','fixed_normal_plus_empirical_percentiles',1.40,28.89,201.22,9319.60,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TNFA','TNFA','TNFA','fixed_normal_plus_empirical_percentiles',1.40,11.66,38.45,10277.70,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TGFB1','TGFB1','TGFB1','fixed_normal_plus_empirical_percentiles',1.40,6.88,20.23,14062.80,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CRP','CRP','CRP','fixed_normal_plus_empirical_percentiles',1.40,6.97,21.32,4633.80,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','COL1A1','COL1A1','COL1A1','fixed_normal_plus_empirical_percentiles',1.40,5.49,10.40,2930.10,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','HMOX1','HMOX1','HMOX1','fixed_normal_plus_empirical_percentiles',1.40,14.69,71.89,3691.50,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','COX2','COX2 / PTGS2','PTGS2','fixed_normal_plus_empirical_percentiles',1.40,8.59,22.60,5904.90,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','NOS2','NOS2','NOS2','fixed_normal_plus_empirical_percentiles',1.40,136.31,627.24,36583.40,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','CYCS','CYCS','CYCS','fixed_normal_plus_empirical_percentiles',1.40,17.06,55.74,57165.50,329,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','LDHA','LDHA','LDHA','fixed_normal_plus_empirical_percentiles',1.40,8.49,22.62,9051.70,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','LDHB','LDHB','LDHB','fixed_normal_plus_empirical_percentiles',1.40,4.30,10.15,8560.00,352,'updated_dataset','standard','Derived from updated April 2026 uploaded dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL18','IL18','IL18','fixed_normal_plus_empirical_percentiles',1.40,3.49,7.85,11.70,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TLR4','TLR4','TLR4','fixed_normal_plus_empirical_percentiles',1.40,5.79,7.83,7.90,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','MMP9','MMP9','MMP9','fixed_normal_plus_empirical_percentiles',1.40,8.73,13.55,14.70,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','TIMP1','TIMP1','TIMP1','fixed_normal_plus_empirical_percentiles',1.40,4.06,4.86,5.20,28,'legacy_restored','limited','Restored from prior legacy reference file because marker was not present in the updated April 2026 dataset.','Percentile calculations follow CLSI EP28-A3c methodology.',false,true),
  ('tenant_ixg','2026.04','IL1RA','IL1RA','IL1RN','insufficient_data',null,null,null,null,null,'insufficient_data','insufficient','No usable data available in either the legacy or updated dataset. Suppress from scoring until sufficient reference data exists.','Percentile calculations follow CLSI EP28-A3c methodology.',true,true)
on conflict (tenant_id, reference_version, marker_code) do update
set display_name = excluded.display_name,
    gene_symbol = excluded.gene_symbol,
    tier_method = excluded.tier_method,
    tier1_normal_upper_limit = excluded.tier1_normal_upper_limit,
    tier2_p90_cutoff = excluded.tier2_p90_cutoff,
    tier3_p97_5_cutoff = excluded.tier3_p97_5_cutoff,
    max_observed = excluded.max_observed,
    sample_count = excluded.sample_count,
    reference_source_type = excluded.reference_source_type,
    reference_cohort_strength = excluded.reference_cohort_strength,
    reference_source_note = excluded.reference_source_note,
    methodology_note = excluded.methodology_note,
    suppress_from_scoring = excluded.suppress_from_scoring,
    is_active = excluded.is_active;

insert into marker_aliases (tenant_id, reference_version, marker_code, alias, alias_type)
values
  ('tenant_ixg','2026.04','MCP1','MCP1','canonical'),
  ('tenant_ixg','2026.04','MCP1','MCP1 / CCL2','display'),
  ('tenant_ixg','2026.04','MCP1','CCL2','gene_symbol'),
  ('tenant_ixg','2026.04','CD163','CD163','canonical'),
  ('tenant_ixg','2026.04','IL8','IL8','canonical'),
  ('tenant_ixg','2026.04','IL8','IL8 / CXCL8','display'),
  ('tenant_ixg','2026.04','IL8','CXCL8','gene_symbol'),
  ('tenant_ixg','2026.04','IL17','IL17','canonical'),
  ('tenant_ixg','2026.04','IFNG','IFNG','canonical'),
  ('tenant_ixg','2026.04','NLRP3','NLRP3','canonical'),
  ('tenant_ixg','2026.04','CASP1','CASP1','canonical'),
  ('tenant_ixg','2026.04','IL1B','IL1B','canonical'),
  ('tenant_ixg','2026.04','IL6','IL6','canonical'),
  ('tenant_ixg','2026.04','IL10','IL10','canonical'),
  ('tenant_ixg','2026.04','TNFA','TNFA','canonical'),
  ('tenant_ixg','2026.04','TGFB1','TGFB1','canonical'),
  ('tenant_ixg','2026.04','CRP','CRP','canonical'),
  ('tenant_ixg','2026.04','COL1A1','COL1A1','canonical'),
  ('tenant_ixg','2026.04','HMOX1','HMOX1','canonical'),
  ('tenant_ixg','2026.04','COX2','COX2','canonical'),
  ('tenant_ixg','2026.04','COX2','COX2 / PTGS2','display'),
  ('tenant_ixg','2026.04','COX2','PTGS2','gene_symbol'),
  ('tenant_ixg','2026.04','NOS2','NOS2','canonical'),
  ('tenant_ixg','2026.04','CYCS','CYCS','canonical'),
  ('tenant_ixg','2026.04','LDHA','LDHA','canonical'),
  ('tenant_ixg','2026.04','LDHB','LDHB','canonical'),
  ('tenant_ixg','2026.04','IL18','IL18','canonical'),
  ('tenant_ixg','2026.04','TLR4','TLR4','canonical'),
  ('tenant_ixg','2026.04','MMP9','MMP9','canonical'),
  ('tenant_ixg','2026.04','TIMP1','TIMP1','canonical'),
  ('tenant_ixg','2026.04','IL1RA','IL1RA','canonical'),
  ('tenant_ixg','2026.04','IL1RA','IL1RN','legacy_label')
on conflict (tenant_id, reference_version, alias) do update
set marker_code = excluded.marker_code,
    alias_type = excluded.alias_type;

commit;
