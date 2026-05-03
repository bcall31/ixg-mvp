import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { PATIENT_PRIMARY_INTERVENTION_CATEGORIES, sanitizePatientInterventionCategoryIds } from "@/lib/patientInterventionCategories";

/**
 * PATCH body: { category_ids: string[] } — saved to partners.patient_visible_intervention_category_ids.
 * Empty array shows no primary categories to patients. Omit or null is not accepted; send [] for "clear all".
 */
export async function PATCH(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  let body: { category_ids?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!Array.isArray(body.category_ids)) {
    return NextResponse.json({ error: "category_ids array required" }, { status: 400 });
  }

  const category_ids = sanitizePatientInterventionCategoryIds(body.category_ids);

  const supabase = await createClient();
  const { error } = await supabase
    .from("partners")
    .update({ patient_visible_intervention_category_ids: category_ids })
    .eq("id", partnerId);

  if (error) {
    console.error("[patient-intervention-categories]", error);
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    category_ids,
    all_ids: PATIENT_PRIMARY_INTERVENTION_CATEGORIES.map((c) => c.id),
  });
}
