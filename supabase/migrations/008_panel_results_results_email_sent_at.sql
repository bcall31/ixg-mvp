-- Tracks when we sent the "your test results are ready" email (one send per panel result).

ALTER TABLE public.panel_results
  ADD COLUMN IF NOT EXISTS results_email_sent_at TIMESTAMPTZ;

COMMENT ON COLUMN public.panel_results.results_email_sent_at IS
  'Set when the patient was emailed that this panel result is available; prevents duplicate notifications.';
