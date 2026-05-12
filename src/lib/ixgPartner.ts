/**
 * Server-only: canonical IXG organization id (`public.partners.id`) for admin
 * distribution rules (e.g. `individual_only` must use this partner).
 */
export function tryGetIxgDefaultPartnerId(): string | undefined {
  const id = process.env.IXG_DEFAULT_PARTNER_ID?.trim();
  return id || undefined;
}

export function getIxgDefaultPartnerId(): string {
  const id = tryGetIxgDefaultPartnerId();
  if (!id) {
    throw new Error(
      "IXG_DEFAULT_PARTNER_ID is required: set it to the IXG row UUID in public.partners (see supabase/drop-in/env.local.example)",
    );
  }
  return id;
}
