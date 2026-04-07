import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Provider clears the patient's discuss-request lock so they can send another request.
 * Body: { patient_id: string }
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { patient_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const patientId = typeof body.patient_id === "string" ? body.patient_id.trim() : "";
  if (!patientId) {
    return NextResponse.json({ error: "patient_id is required" }, { status: 400 });
  }

  const admin = createAdminClient();

  const { data: patient } = await admin
    .from("profiles")
    .select("id, role, partner_id")
    .eq("id", patientId)
    .maybeSingle();

  if (!patient || patient.role !== "patient") {
    return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  }

  if (appUser.profile.role === "provider") {
    if (!appUser.profile.partner_id || patient.partner_id !== appUser.profile.partner_id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const { error: updErr } = await admin
    .from("profiles")
    .update({
      discuss_with_provider_locked: false,
      discuss_with_provider_locked_for_panel_id: null,
    })
    .eq("id", patientId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
