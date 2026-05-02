-- Recreate test_priorities SELECT policy using bare test_id (current-row column).
-- Avoids parsers/tools mis-reading test_priorities.test_id as schema/table fragments.



-- ####### this isnt necessary to run

begin;

drop policy if exists "ui_test_priorities_select_own" on unified_inflammation.test_priorities;

create policy "ui_test_priorities_select_own"
  on unified_inflammation.test_priorities for select to authenticated
  using (
    exists (
      select 1 from unified_inflammation.tests t
      join unified_inflammation.subjects s on s.id = t.subject_id
      where t.id = test_id
        and s.tenant_id = public.unified_inflammation_tenant_id()
        and s.external_subject_ref = (auth.uid())::text
    )
  );

commit;
