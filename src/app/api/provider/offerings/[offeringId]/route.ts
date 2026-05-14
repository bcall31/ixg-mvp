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

export async function PATCH(request: Request, { params }: { params: Promise<{ offeringId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  const { offeringId } = await params;
  if (!offeringId) return NextResponse.json({ error: "Missing offering id" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
    }
    updates.name = body.name.trim();
  }
  if ("modality_key" in body) {
    if (typeof body.modality_key !== "string" || !body.modality_key.trim()) {
      return NextResponse.json({ error: "modality_key cannot be empty" }, { status: 400 });
    }
    updates.modality_key = body.modality_key.trim();
  }
  for (const key of [
    "internal_description_md",
    "patient_description_md",
    "eligibility_notes_md",
    "safety_notes_md",
  ] as const) {
    if (key in body) {
      if (body[key] === null) updates[key] = null;
      else if (typeof body[key] === "string") updates[key] = body[key];
      else return NextResponse.json({ error: `${key} must be string or null` }, { status: 400 });
    }
  }
  if ("visibility" in body) {
    if (typeof body.visibility !== "string" || !validVisibility(body.visibility)) {
      return NextResponse.json({ error: "invalid visibility" }, { status: 400 });
    }
    updates.visibility = body.visibility;
  }
  if ("status" in body) {
    if (typeof body.status !== "string" || !validStatus(body.status)) {
      return NextResponse.json({ error: "invalid status" }, { status: 400 });
    }
    updates.status = body.status;
  }
  if ("requires_provider_approval" in body) {
    if (typeof body.requires_provider_approval !== "boolean") {
      return NextResponse.json({ error: "requires_provider_approval must be boolean" }, { status: 400 });
    }
    updates.requires_provider_approval = body.requires_provider_approval;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields" }, { status: 400 });
  }
  updates.updated_at = new Date().toISOString();

  const supabase = await createClient();
  const { error } = await supabase
    .from("provider_offerings")
    .update(updates)
    .eq("id", offeringId)
    .eq("partner_id", appUser.profile.partner_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ offeringId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const { offeringId } = await params;
  if (!offeringId) return NextResponse.json({ error: "Missing offering id" }, { status: 400 });

  const supabase = await createClient();
  const { error } = await supabase
    .from("provider_offerings")
    .delete()
    .eq("id", offeringId)
    .eq("partner_id", appUser.profile.partner_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
