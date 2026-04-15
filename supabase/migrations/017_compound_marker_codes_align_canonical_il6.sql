-- Align supplementation mapping keys with canonical_marker_code from reference ranges (IL6, not IL-6).
-- App lookup: canonicalMarkerCodeFromV1Label() → compound_marker_mappings.marker_code

update public.compound_marker_mappings
set marker_code = 'IL6'
where marker_code = 'IL-6';

do $cfg$
begin
  if to_regclass('public.intervention_config') is null then
    raise notice '017: intervention_config missing, skipping JSON key fix';
  elsif exists (
    select 1 from public.intervention_config
    where partner_id is null
      and config_key = 'ixg_supplementation_framework'
      and config_value #> '{marker_to_compounds,IL-6}' is not null
  ) then
    update public.intervention_config
    set config_value = jsonb_set(
      config_value #- '{marker_to_compounds,IL-6}',
      '{marker_to_compounds,IL6}',
      coalesce(config_value #> '{marker_to_compounds,IL-6}', '[]'::jsonb)
    )
    where partner_id is null
      and config_key = 'ixg_supplementation_framework';
  end if;
end $cfg$;
