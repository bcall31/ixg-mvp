import type { SupabaseClient } from "@supabase/supabase-js";
import type { DistributionMode } from "@/lib/distributionMode";
import { getIxgDefaultPartnerId } from "@/lib/ixgPartner";

export type AssertPanelDistributionPartnerRulesResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Enforces partner constraints for panel distribution modes (admin API).
 * For `individual_only`, the request partner and the individual's profile must both
 * match `IXG_DEFAULT_PARTNER_ID`. Other modes have no extra checks (Chunk 3).
 */
export async function assertPanelDistributionPartnerRules(
  admin: SupabaseClient,
  params: {
    distributionMode: DistributionMode;
    partnerIdFromRequest: string | null | undefined;
    panelUserId: string | null | undefined;
  },
): Promise<AssertPanelDistributionPartnerRulesResult> {
  if (params.distributionMode !== "individual_only") {
    return { ok: true };
  }

  const ixgId = getIxgDefaultPartnerId();
  const requestPartner =
    typeof params.partnerIdFromRequest === "string"
      ? params.partnerIdFromRequest.trim()
      : "";

  if (!requestPartner || requestPartner !== ixgId) {
    return {
      ok: false,
      error:
        "Individual only mode requires the IXG organization as the selected partner. Choose another mode or select IXG.",
    };
  }

  const panelUserId =
    typeof params.panelUserId === "string" ? params.panelUserId.trim() : "";
  if (!panelUserId) {
    return {
      ok: false,
      error:
        "Individual only requires a linked individual on the panel. Attach a patient first.",
    };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("partner_id")
    .eq("id", panelUserId)
    .maybeSingle();

  if (profileError) {
    return { ok: false, error: profileError.message };
  }
  if (!profile) {
    return {
      ok: false,
      error:
        "No profile found for this individual. Individual only cannot be applied until the account is set up.",
    };
  }
  if (profile.partner_id !== ixgId) {
    return {
      ok: false,
      error:
        "Individual only is allowed when the patient belongs to the IXG organization. Reassign the individual to IXG first, or choose another distribution mode.",
    };
  }

  return { ok: true };
}
