-- Provider portal RLS + notifications (combined: former migrations 009–012)
-- Order: panel/plan policies for providers, then profiles (SECURITY DEFINER helpers),
-- then notifications column + policies. Actor-readable notifications are tightened in migration 006.
--
-- NOTE: Profile-read policies appear later in this file (SECURITY DEFINER helpers) to avoid
-- PostgreSQL 42P17 "infinite recursion detected in policy for relation profiles".
-- This first section is panel/plan access only.

-- Providers: read panel_results for patients in the same partner org
CREATE POLICY "Providers read partner patient panel_results"
  ON panel_results FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles patient
      JOIN profiles prof ON prof.id = auth.uid() AND prof.role = 'provider' AND prof.partner_id = patient.partner_id
      WHERE patient.id = panel_results.user_id AND patient.role = 'patient'
    )
  );

-- Providers: read markers joined to those panel results
CREATE POLICY "Providers read partner patient panel_result_markers"
  ON panel_result_markers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM panel_results pr
      JOIN profiles patient ON patient.id = pr.user_id AND patient.role = 'patient'
      JOIN profiles prof ON prof.id = auth.uid() AND prof.role = 'provider' AND prof.partner_id = patient.partner_id
      WHERE pr.id = panel_result_markers.panel_result_id
    )
  );

-- Providers: create/update/archive optimization plans for their partner
CREATE POLICY "Providers manage optimization plans for partner"
  ON optimization_plans FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = optimization_plans.partner_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = optimization_plans.partner_id
    )
  );

CREATE POLICY "Providers manage optimization plan items for partner"
  ON optimization_plan_items FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM optimization_plans op
      JOIN profiles p ON p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = op.partner_id
      WHERE op.id = optimization_plan_items.optimization_plan_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM optimization_plans op
      JOIN profiles p ON p.id = auth.uid() AND p.role = 'provider' AND p.partner_id = op.partner_id
      WHERE op.id = optimization_plan_items.optimization_plan_id
    )
  );
-- Earlier attempts at SELECT policies on profiles that referenced profiles in a subquery caused
-- PostgreSQL error 42P17: infinite recursion detected in policy for relation "profiles".
-- Replace with SECURITY DEFINER helpers that read the caller's row without re-entering RLS.

CREATE OR REPLACE FUNCTION public.current_profile_partner_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT partner_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_profile_role()
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_profile_partner_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_profile_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_profile_partner_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_profile_role() TO authenticated;

DROP POLICY IF EXISTS "Providers read same-partner patient profiles" ON profiles;
DROP POLICY IF EXISTS "Admins read same-partner patient profiles" ON profiles;

CREATE POLICY "Providers read same-partner patient profiles"
  ON profiles FOR SELECT TO authenticated
  USING (
    profiles.role = 'patient'
    AND profiles.partner_id IS NOT NULL
    AND public.current_profile_role() = 'provider'
    AND public.current_profile_partner_id() IS NOT NULL
    AND profiles.partner_id = public.current_profile_partner_id()
  );

CREATE POLICY "Admins read same-partner patient profiles"
  ON profiles FOR SELECT TO authenticated
  USING (
    profiles.role = 'patient'
    AND profiles.partner_id IS NOT NULL
    AND public.current_profile_role() = 'admin'
    AND public.current_profile_partner_id() IS NOT NULL
    AND profiles.partner_id = public.current_profile_partner_id()
  );
-- Track which panel_result a notification refers to, enabling per-test request dedupe.
alter table notifications
  add column if not exists panel_result_id uuid references panel_results(id) on delete cascade;

create index if not exists idx_notifications_actor_kind_panel_result
  on notifications (actor_id, kind, panel_result_id);

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications readable by actor'
  ) then
    create policy "notifications readable by actor"
      on notifications
      for select
      to authenticated
      using (actor_id = auth.uid());
  end if;
end
$$;
-- Allow recipients to mark their own notifications as read.
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'notifications updatable by recipient'
  ) then
    create policy "notifications updatable by recipient"
      on notifications
      for update
      to authenticated
      using (recipient_id = auth.uid())
      with check (recipient_id = auth.uid());
  end if;
end
$$;
