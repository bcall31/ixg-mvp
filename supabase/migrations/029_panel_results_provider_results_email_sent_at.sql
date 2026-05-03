-- Idempotent Postmark (or future) notification when provider-only panel results are ready for the org.

ALTER TABLE public.panel_results
  ADD COLUMN IF NOT EXISTS provider_results_email_sent_at TIMESTAMPTZ;

COMMENT ON COLUMN public.panel_results.provider_results_email_sent_at IS
  'Set when provider-only results-ready email was sent to partner providers; null means not sent.';
