import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { OFFERING_STATUS, OFFERING_VISIBILITY } from "@/lib/customIntervention/catalog";

function validVisibility(v: string): boolean {
  return (OFFERING_VISIBILITY as readonly string[]).includes(v);
}
function validStatus(v: string): boolean {
  return (OFFERING_STATUS as readonly string[]).includes(v);
}

export async function GET() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("provider_offerings")
    .select("*")
    .eq("partner_id", appUser.profile.partner_id)
    .order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, offerings: data ?? [] });
}

export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const modality_key = typeof body.modality_key === "string" ? body.modality_key.trim() : "";
  if (!name || !modality_key) {
    return NextResponse.json({ error: "name and modality_key are required" }, { status: 400 });
  }

  const visibility =
    typeof body.visibility === "string" && validVisibility(body.visibility) ? body.visibility : "draft_context";
  const status = typeof body.status === "string" && validStatus(body.status) ? body.status : "draft";
  const requires_provider_approval =
    typeof body.requires_provider_approval === "boolean" ? body.requires_provider_approval : true;

  const row = {
    partner_id: appUser.profile.partner_id,
    modality_key,
    name,
    internal_description_md:
      body.internal_description_md === null
        ? null
        : typeof body.internal_description_md === "string"
          ? body.internal_description_md
          : null,
    patient_description_md:
      body.patient_description_md === null
        ? null
        : typeof body.patient_description_md === "string"
          ? body.patient_description_md
          : null,
    eligibility_notes_md:
      body.eligibility_notes_md === null
        ? null
        : typeof body.eligibility_notes_md === "string"
          ? body.eligibility_notes_md
          : null,
    safety_notes_md:
      body.safety_notes_md === null
        ? null
        : typeof body.safety_notes_md === "string"
          ? body.safety_notes_md
          : null,
    visibility,
    requires_provider_approval,
    status,
    created_by: appUser.profile.id,
    updated_at: new Date().toISOString(),
  };

  const supabase = await createClient();
  const { data, error } = await supabase.from("provider_offerings").insert(row).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, id: data?.id });
}
