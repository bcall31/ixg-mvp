-- Lock down unified_inflammation: enable RLS, tenant-scoped catalog reads, patient-owned result reads.
-- service_role continues to bypass RLS (ingest, admin snapshot with service key).
--
-- Before: GRANT SELECT ... TO anon, authenticated with no RLS → any logged-in user could read all rows via PostgREST.
-- After: anon has no access; authenticated sees only own tenant catalog + own subject/test graph.

-- ---------------------------------------------------------------------------
-- Tenant resolution for the current JWT (SECURITY DEFINER avoids RLS recursion on profiles).
-- ---------------------------------------------------------------------------
create or replace function public.unified_inflammation_tenant_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select ptm.tenant_id
      from public.profiles p
      left join public.partner_tenant_map ptm on ptm.partner_id = p.partner_id
      where p.id = auth.uid()
      limit 1
    ),
    'tenant_ixg'
  );
$$;

comment on function public.unified_inflammation_tenant_id() is
  'Maps auth.uid() to unified_inflammation tenant_id (partner_tenant_map or tenant_ixg).';

revoke all on function public.unified_inflammation_tenant_id() from public;
grant execute on function public.unified_inflammation_tenant_id() to authenticated;

-- ---------------------------------------------------------------------------
-- Revoke broad anon access (v2 data should not be readable without a session).
-- ---------------------------------------------------------------------------
revoke usage on schema unified_inflammation from anon;
revoke select on all tables in schema unified_inflammation from anon;

-- ---------------------------------------------------------------------------
-- Enable RLS on all tables in the schema (idempotent).
-- ---------------------------------------------------------------------------
do $rls$
declare
  r record;
begin
  for r in
    select c.relname as tbl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'unified_inflammation'
      and c.relkind = 'r'
  loop
    execute format('alter table unified_inflammation.%I enable row level security', r.tbl);
  end loop;
end
$rls$;

-- ---------------------------------------------------------------------------
-- Policies: single SELECT policy per table (PERMISSIVE default).
-- ---------------------------------------------------------------------------

-- Tenant directory
drop policy if exists "ui_tenants_select_own" on unified_inflammation.tenants;
create policy "ui_tenants_select_own"
  on unified_inflammation.tenants for select to authenticated
  using (id = public.unified_inflammation_tenant_id());

-- Providers (tenant-scoped reference)
drop policy if exists "ui_providers_select_tenant" on unified_inflammation.providers;
create policy "ui_providers_select_tenant"
  on unified_inflammation.providers for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

-- Subjects: only the row that represents this auth user in their tenant
drop policy if exists "ui_subjects_select_own" on unified_inflammation.subjects;
create policy "ui_subjects_select_own"
  on unified_inflammation.subjects for select to authenticated
  using (
    tenant_id = public.unified_inflammation_tenant_id()
    and external_subject_ref = (auth.uid())::text
  );

-- Scoring / catalog tables (tenant-scoped)
drop policy if exists "ui_scoring_configs_select_tenant" on unified_inflammation.scoring_configs;
create policy "ui_scoring_configs_select_tenant"
  on unified_inflammation.scoring_configs for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_biomarkers_select_tenant" on unified_inflammation.biomarkers;
create policy "ui_biomarkers_select_tenant"
  on unified_inflammation.biomarkers for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_domains_select_tenant" on unified_inflammation.domains;
create policy "ui_domains_select_tenant"
  on unified_inflammation.domains for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_lenses_select_tenant" on unified_inflammation.lenses;
create policy "ui_lenses_select_tenant"
  on unified_inflammation.lenses for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_intervention_categories_select_tenant" on unified_inflammation.intervention_categories;
create policy "ui_intervention_categories_select_tenant"
  on unified_inflammation.intervention_categories for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_signal_patterns_select_tenant" on unified_inflammation.signal_patterns;
create policy "ui_signal_patterns_select_tenant"
  on unified_inflammation.signal_patterns for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_domain_modules_select_tenant" on unified_inflammation.domain_modules;
create policy "ui_domain_modules_select_tenant"
  on unified_inflammation.domain_modules for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

drop policy if exists "ui_legacy_panel_views_select_tenant" on unified_inflammation.legacy_panel_views;
create policy "ui_legacy_panel_views_select_tenant"
  on unified_inflammation.legacy_panel_views for select to authenticated
  using (tenant_id = public.unified_inflammation_tenant_id());

-- Child rows without tenant_id: join parent
drop policy if exists "ui_intervention_subcategories_select_tenant" on unified_inflammation.intervention_subcategories;
create policy "ui_intervention_subcategories_select_tenant"
  on unified_inflammation.intervention_subcategories for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.intervention_categories c
      where c.id = intervention_subcategories.category_id
        and c.tenant_id = public.unified_inflammation_tenant_id()
    )
  );

drop policy if exists "ui_module_biomarkers_select_tenant" on unified_inflammation.module_biomarkers;
create policy "ui_module_biomarkers_select_tenant"
  on unified_inflammation.module_biomarkers for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.domain_modules dm
      where dm.id = module_biomarkers.module_id
        and dm.tenant_id = public.unified_inflammation_tenant_id()
    )
  );

drop policy if exists "ui_lens_domains_select_tenant" on unified_inflammation.lens_domains;
create policy "ui_lens_domains_select_tenant"
  on unified_inflammation.lens_domains for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.lenses l
      where l.id = lens_domains.lens_id
        and l.tenant_id = public.unified_inflammation_tenant_id()
    )
  );

drop policy if exists "ui_legacy_panel_domains_select_tenant" on unified_inflammation.legacy_panel_domains;
create policy "ui_legacy_panel_domains_select_tenant"
  on unified_inflammation.legacy_panel_domains for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.legacy_panel_views lpv
      where lpv.id = legacy_panel_domains.panel_view_id
        and lpv.tenant_id = public.unified_inflammation_tenant_id()
    )
  );

drop policy if exists "ui_pattern_categories_select_tenant" on unified_inflammation.pattern_categories;
create policy "ui_pattern_categories_select_tenant"
  on unified_inflammation.pattern_categories for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.signal_patterns sp
      where sp.id = pattern_categories.pattern_id
        and sp.tenant_id = public.unified_inflammation_tenant_id()
    )
  );

-- Tests and scored results: only for tests owned by this user's subject row
drop policy if exists "ui_tests_select_own" on unified_inflammation.tests;
create policy "ui_tests_select_own"
  on unified_inflammation.tests for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.subjects s
      where s.id = tests.subject_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_marker_values_select_own" on unified_inflammation.test_marker_values;
create policy "ui_test_marker_values_select_own"
  on unified_inflammation.test_marker_values for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_marker_values.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_marker_results_select_own" on unified_inflammation.test_marker_results;
create policy "ui_test_marker_results_select_own"
  on unified_inflammation.test_marker_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_marker_results.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_module_results_select_own" on unified_inflammation.test_module_results;
create policy "ui_test_module_results_select_own"
  on unified_inflammation.test_module_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_module_results.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_domain_results_select_own" on unified_inflammation.test_domain_results;
create policy "ui_test_domain_results_select_own"
  on unified_inflammation.test_domain_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_domain_results.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_lens_results_select_own" on unified_inflammation.test_lens_results;
create policy "ui_test_lens_results_select_own"
  on unified_inflammation.test_lens_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_lens_results.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_pattern_results_select_own" on unified_inflammation.test_pattern_results;
create policy "ui_test_pattern_results_select_own"
  on unified_inflammation.test_pattern_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_pattern_results.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_intervention_results_select_own" on unified_inflammation.test_intervention_results;
create policy "ui_test_intervention_results_select_own"
  on unified_inflammation.test_intervention_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_intervention_results.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_legacy_panel_results_select_own" on unified_inflammation.test_legacy_panel_results;
create policy "ui_test_legacy_panel_results_select_own"
  on unified_inflammation.test_legacy_panel_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_legacy_panel_results.test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_test_legacy_panel_module_results_select_own" on unified_inflammation.test_legacy_panel_module_results;
create policy "ui_test_legacy_panel_module_results_select_own"
  on unified_inflammation.test_legacy_panel_module_results for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.test_legacy_panel_results tlpr
      join unified_inflammation.tests t on t.id = tlpr.test_id
      join unified_inflammation.subjects s on s.id = t.subject_id
      where tlpr.id = test_legacy_panel_module_results.legacy_panel_result_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

drop policy if exists "ui_subject_trend_snapshots_select_own" on unified_inflammation.subject_trend_snapshots;
create policy "ui_subject_trend_snapshots_select_own"
  on unified_inflammation.subject_trend_snapshots for select to authenticated
  using (
    tenant_id = public.unified_inflammation_tenant_id()
    and exists (
      select 1 from unified_inflammation.subjects s
      where s.id = subject_trend_snapshots.subject_id
        and s.external_subject_ref = (auth.uid())::text
    )
  );

-- Future tables in this schema should not auto-grant SELECT to anon (004 default privileges).
alter default privileges in schema unified_inflammation revoke select on tables from anon;
