import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET/PATCH partner_intervention_profiles for a provider organization (admin only).
 * Uses the service role so platform admins without profiles.partner_id can manage any org.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ partnerId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { partnerId } = await params;
  if (!partnerId?.trim()) {
    return NextResponse.json({ error: "Missing partner id" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: partner, error: pErr } = await admin
    .from("partners")
    .select("id, name, provider_type_key")
    .eq("id", partnerId)
    .maybeSingle();
  if (pErr || !partner) {
    return NextResponse.json({ error: "Provider not found." }, { status: 404 });
  }

  const { data: profile, error: profErr } = await admin
    .from("partner_intervention_profiles")
    .select("*")
    .eq("partner_id", partnerId)
    .maybeSingle();

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, partner, profile: profile ?? null });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ partnerId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { partnerId } = await params;
  if (!partnerId?.trim()) {
    return NextResponse.json({ error: "Missing partner id" }, { status: 400 });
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
    else if (typeof body.provider_type_key === "string") {
      const key = body.provider_type_key.trim();
      updates.provider_type_key = key || null;
    } else {
      return NextResponse.json({ error: "provider_type_key must be string or null" }, { status: 400 });
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: partner, error: pErr } = await admin.from("partners").select("id").eq("id", partnerId).maybeSingle();
  if (pErr || !partner) {
    return NextResponse.json({ error: "Provider not found." }, { status: 404 });
  }

  if ("provider_type_key" in updates && updates.provider_type_key != null) {
    const key = String(updates.provider_type_key);
    const { data: providerType } = await admin.from("provider_types").select("key").eq("key", key).maybeSingle();
    if (!providerType) {
      return NextResponse.json({ error: "Invalid provider_type_key" }, { status: 400 });
    }
  }

  const now = new Date().toISOString();
  updates.updated_at = now;

  const { data: existing, error: selErr } = await admin
    .from("partner_intervention_profiles")
    .select("id")
    .eq("partner_id", partnerId)
    .maybeSingle();

  if (selErr) {
    return NextResponse.json({ error: selErr.message }, { status: 400 });
  }

  if (existing) {
    const { error: updErr } = await admin
      .from("partner_intervention_profiles")
      .update(updates)
      .eq("id", existing.id);
    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }
  } else {
    const { data: partnerRow } = await admin
      .from("partners")
      .select("provider_type_key")
      .eq("id", partnerId)
      .maybeSingle();

    const insertRow: Record<string, unknown> = {
      partner_id: partnerId,
      summary_md: null,
      allow_custom_intervention_context: true,
      require_provider_approval: true,
      patient_display_mode: "provider_aligned_options",
      provider_type_key: partnerRow?.provider_type_key ?? null,
      updated_at: now,
    };
    for (const [k, v] of Object.entries(updates)) {
      insertRow[k] = v;
    }
    const { error: insErr } = await admin.from("partner_intervention_profiles").insert(insertRow);
    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 400 });
    }
  }

  return NextResponse.json({ ok: true });
}
