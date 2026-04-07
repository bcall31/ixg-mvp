-- Patient "Discuss with your provider" CTA: lock state until provider clears or a new panel result arrives.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS discuss_with_provider_locked BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS discuss_with_provider_locked_for_panel_id UUID REFERENCES public.panel_results(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.profiles.discuss_with_provider_locked IS
  'True after patient requests discuss; cleared by provider or when a newer panel_result is published.';

COMMENT ON COLUMN public.profiles.discuss_with_provider_locked_for_panel_id IS
  'panel_results.id for the latest test when the patient tapped discuss; used to auto-unlock when a new test appears.';
