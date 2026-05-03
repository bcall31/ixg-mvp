-- Patient app: hide provider_only panel_results and panel_result_markers from the
-- authenticated owner's direct SELECT. Admins keep full read. Provider partner
-- policies (005_provider_portal_rls_and_notifications.sql) are unchanged.

DROP POLICY IF EXISTS "panel_results readable" ON public.panel_results;
DROP POLICY IF EXISTS "panel_result_markers readable" ON public.panel_result_markers;

CREATE POLICY "panel_results readable"
  ON public.panel_results FOR SELECT TO authenticated
  USING (
    (
      user_id = auth.uid()
      AND distribution_mode IS DISTINCT FROM 'provider_only'
    )
    OR EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

CREATE POLICY "panel_result_markers readable"
  ON public.panel_result_markers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM panel_results pr
      WHERE pr.id = panel_result_markers.panel_result_id
        AND (
          (
            pr.user_id = auth.uid()
            AND pr.distribution_mode IS DISTINCT FROM 'provider_only'
          )
          OR EXISTS (
            SELECT 1 FROM profiles p
            WHERE p.id = auth.uid() AND p.role = 'admin'
          )
        )
    )
  );
