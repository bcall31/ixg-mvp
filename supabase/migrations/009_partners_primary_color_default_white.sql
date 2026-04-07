-- Default primary brand color for new partner rows (was blue).

ALTER TABLE public.partners
  ALTER COLUMN primary_color SET DEFAULT '#ffffff';
