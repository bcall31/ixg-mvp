import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

type ModalityInput = { modality_key: string; label: string; is_enabled: boolean };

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
    .from("provider_modalities")
    .select("id, modality_key, label, is_enabled, updated_at")
    .eq("partner_id", appUser.profile.partner_id)
    .order("modality_key", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, modalities: data ?? [] });
}

/** PUT body: { modalities: Array<{modality_key,label,is_enabled}> } replaces/updates known keys for partner. */
export async function PUT(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  let body: { modalities?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!Array.isArray(body.modalities)) {
    return NextResponse.json({ error: "modalities array required" }, { status: 400 });
  }

  const rows: ModalityInput[] = [];
  for (const m of body.modalities) {
    const mm = m as Record<string, unknown>;
    const modality_key = typeof mm.modality_key === "string" ? mm.modality_key.trim() : "";
    const label = typeof mm.label === "string" ? mm.label.trim() : "";
    const is_enabled = typeof mm.is_enabled === "boolean" ? mm.is_enabled : null;
    if (!modality_key || !label || is_enabled == null) {
      return NextResponse.json({ error: "Each modality requires modality_key, label, is_enabled" }, { status: 400 });
    }
    rows.push({ modality_key, label, is_enabled });
  }

  const supabase = await createClient();
  const partner_id = appUser.profile.partner_id;

  // Upsert each modality row (unique(partner_id, modality_key)).
  const payload = rows.map((r) => ({
    partner_id,
    modality_key: r.modality_key,
    label: r.label,
    is_enabled: r.is_enabled,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await supabase.from("provider_modalities").upsert(payload, {
    onConflict: "partner_id,modality_key",
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

