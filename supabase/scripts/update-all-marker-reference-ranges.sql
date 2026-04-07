-- Set the same display reference range on every row in public.markers.
--
-- Run in the Supabase SQL editor (or psql) using a role that can UPDATE `markers`
-- (e.g. postgres / service role). RLS may block normal authenticated users.
--
-- Does not touch unified_inflammation.biomarkers (different model / JSON config).

UPDATE public.markers
SET reference_range = '0.0 - 1.4K/CUMM';

-- Verify:
-- SELECT id, name, reference_range FROM public.markers ORDER BY name;
