-- Who the report is distributed to (provider vs individual visibility). Chunk 2: column + validation only.

ALTER TABLE public.panel_results
  ADD COLUMN IF NOT EXISTS distribution_mode TEXT;

UPDATE public.panel_results
  SET distribution_mode = 'individual_plus_provider'
  WHERE distribution_mode IS NULL;

ALTER TABLE public.panel_results
  ALTER COLUMN distribution_mode SET NOT NULL,
  ALTER COLUMN distribution_mode SET DEFAULT 'individual_plus_provider';

ALTER TABLE public.panel_results
  DROP CONSTRAINT IF EXISTS panel_results_distribution_mode_check;
ALTER TABLE public.panel_results
  ADD CONSTRAINT panel_results_distribution_mode_check
  CHECK (distribution_mode IN ('provider_only','individual_plus_provider','individual_only'));

COMMENT ON COLUMN public.panel_results.distribution_mode IS
  'Who the report is distributed to: provider_only, individual_plus_provider, individual_only.';
