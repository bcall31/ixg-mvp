import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("partner_intervention_profiles")
    .select("*")
    .eq("partner_id", appUser.profile.partner_id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, profile: data ?? null });
}

export async function PATCH(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) {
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

  const updates: Record<string, unknown> = {};

  if ("summary_md" in body) {
    if (body.summary_md === null) updates.summary_md = null;
    else if (typeof body.summary_md === "string") updates.summary_md = body.summary_md;
    else return NextResponse.json({ error: "summary_md must be string or null" }, { status: 400 });
  }

  if ("allow_custom_intervention_context" in body) {
    if (typeof body.allow_custom_intervention_context !== "boolean") {
      return NextResponse.json({ error: "allow_custom_intervention_context must be boolean" }, { status: 400 });
    }
    updates.allow_custom_intervention_context = body.allow_custom_intervention_context;
  }

  if ("require_provider_approval" in body) {
    if (typeof body.require_provider_approval !== "boolean") {
      return NextResponse.json({ error: "require_provider_approval must be boolean" }, { status: 400 });
    }
    updates.require_provider_approval = body.require_provider_approval;
  }

  if ("patient_display_mode" in body) {
    if (typeof body.patient_display_mode !== "string" || !body.patient_display_mode.trim()) {
      return NextResponse.json({ error: "patient_display_mode must be a non-empty string" }, { status: 400 });
    }
    updates.patient_display_mode = body.patient_display_mode.trim();
  }

  if ("provider_type_key" in body) {
    if (body.provider_type_key === null) updates.provider_type_key = null;
    else if (typeof body.provider_type_key === "string") updates.provider_type_key = body.provider_type_key.trim() || null;
    else return NextResponse.json({ error: "provider_type_key must be string or null" }, { status: 400 });
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  updates.updated_at = new Date().toISOString();

  const supabase = await createClient();
  const { error } = await supabase
    .from("partner_intervention_profiles")
    .update(updates)
    .eq("partner_id", appUser.profile.partner_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

