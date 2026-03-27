-- Notifications hardening: recipients-only read access.
-- Prevents patients from reading provider-targeted notifications they initiated.

do $$
begin
  if exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications readable by actor'
  ) then
    drop policy "notifications readable by actor" on notifications;
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications readable'
  ) then
    create policy "notifications readable"
      on notifications
      for select
      to authenticated
      using (recipient_id = auth.uid());
  end if;
end
$$;
