import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_PROVIDER_SELECTED_PATIENT_INTERVENTION_CATEGORY_IDS,
  PATIENT_PRIMARY_INTERVENTION_CATEGORIES,
  sanitizePatientInterventionCategoryIds,
} from "@/lib/patientInterventionCategories";

/**
 * Ordered category IDs a partner exposes in the patient app. When the DB column is unset,
 * uses DEFAULT_PROVIDER_SELECTED_PATIENT_INTERVENTION_CATEGORY_IDS. Empty array saved in DB → none visible.
 */
export async function getPartnerPatientVisibleCategoryIds(partnerId: string | null): Promise<string[]> {
  if (!partnerId) {
    return PATIENT_PRIMARY_INTERVENTION_CATEGORIES.map((c) => c.id);
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("partners")
    .select("patient_visible_intervention_category_ids")
    .eq("id", partnerId)
    .maybeSingle();

  const raw = data?.patient_visible_intervention_category_ids;
  if (raw == null || raw === undefined) {
    return [...DEFAULT_PROVIDER_SELECTED_PATIENT_INTERVENTION_CATEGORY_IDS];
  }
  return sanitizePatientInterventionCategoryIds(raw);
}

/** Primary categories in taxonomy order filtered to allowed ids. */
export function orderedVisiblePrimaryCategoryIds(allowed: string[]): string[] {
  const base = PATIENT_PRIMARY_INTERVENTION_CATEGORIES.map((c) => c.id);
  return base.filter((id) => allowed.includes(id));
}
