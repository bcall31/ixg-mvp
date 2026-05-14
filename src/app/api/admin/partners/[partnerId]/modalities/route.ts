import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { requireAdminPartner } from "@/lib/server/adminPartnerContext";

type ModalityInput = { modality_key: string; label: string; is_enabled: boolean };

export async function GET(_request: Request, { params }: { params: Promise<{ partnerId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const { partnerId } = await params;
  const ctx = await requireAdminPartner(partnerId);
  if (!ctx.ok) return ctx.response;

  const { data, error } = await ctx.admin
    .from("provider_modalities")
    .select("id, modality_key, label, is_enabled, updated_at")
    .eq("partner_id", ctx.partnerId)
    .order("modality_key", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, modalities: data ?? [] });
}

export async function PUT(request: Request, { params }: { params: Promise<{ partnerId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const { partnerId } = await params;
  const ctx = await requireAdminPartner(partnerId);
  if (!ctx.ok) return ctx.response;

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

  const payload = rows.map((r) => ({
    partner_id: ctx.partnerId,
    modality_key: r.modality_key,
    label: r.label,
    is_enabled: r.is_enabled,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await ctx.admin.from("provider_modalities").upsert(payload, {
    onConflict: "partner_id,modality_key",
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
