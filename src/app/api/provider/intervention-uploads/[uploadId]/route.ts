import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { UPLOAD_DOCUMENT_TYPES, UPLOAD_VISIBILITY } from "@/lib/customIntervention/catalog";

function validDocType(v: string): boolean {
  return (UPLOAD_DOCUMENT_TYPES as readonly string[]).includes(v);
}
function validUploadVisibility(v: string): boolean {
  return (UPLOAD_VISIBILITY as readonly string[]).includes(v);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ uploadId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const { uploadId } = await params;
  if (!uploadId) return NextResponse.json({ error: "Missing upload id" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if ("document_type" in body) {
    if (typeof body.document_type !== "string" || !validDocType(body.document_type)) {
      return NextResponse.json({ error: "invalid document_type" }, { status: 400 });
    }
    updates.document_type = body.document_type;
  }
  if ("visibility" in body) {
    if (typeof body.visibility !== "string" || !validUploadVisibility(body.visibility)) {
      return NextResponse.json({ error: "invalid visibility" }, { status: 400 });
    }
    updates.visibility = body.visibility;
  }
  if ("use_for_ai_context" in body) {
    if (typeof body.use_for_ai_context !== "boolean") {
      return NextResponse.json({ error: "use_for_ai_context must be boolean" }, { status: 400 });
    }
    updates.use_for_ai_context = body.use_for_ai_context;
  }
  if ("patient_visible" in body) {
    if (typeof body.patient_visible !== "boolean") {
      return NextResponse.json({ error: "patient_visible must be boolean" }, { status: 400 });
    }
    updates.patient_visible = body.patient_visible;
  }
  if ("status" in body) {
    if (typeof body.status !== "string" || !body.status.trim()) {
      return NextResponse.json({ error: "status invalid" }, { status: 400 });
    }
    updates.status = body.status.trim();
  }
  if ("file_name" in body) {
    if (typeof body.file_name !== "string" || !body.file_name.trim()) {
      return NextResponse.json({ error: "file_name invalid" }, { status: 400 });
    }
    updates.file_name = body.file_name.trim().slice(0, 240);
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields" }, { status: 400 });
  }
  updates.updated_at = new Date().toISOString();

  const supabase = await createClient();
  const { error } = await supabase
    .from("provider_intervention_uploads")
    .update(updates)
    .eq("id", uploadId)
    .eq("partner_id", appUser.profile.partner_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ uploadId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const { uploadId } = await params;
  if (!uploadId) return NextResponse.json({ error: "Missing upload id" }, { status: 400 });

  const supabase = await createClient();
  const { data: row, error: selErr } = await supabase
    .from("provider_intervention_uploads")
    .select("storage_bucket, storage_path")
    .eq("id", uploadId)
    .eq("partner_id", appUser.profile.partner_id)
    .maybeSingle();
  if (selErr || !row) {
    return NextResponse.json({ error: "Upload not found" }, { status: 404 });
  }

  const admin = createAdminClient();
  const bucket = String(row.storage_bucket);
  const path = String(row.storage_path);
  const { error: rmErr } = await admin.storage.from(bucket).remove([path]);
  if (rmErr) {
    console.warn("[intervention-uploads DELETE] storage remove:", rmErr.message);
  }

  await supabase.from("provider_upload_mappings").delete().eq("upload_id", uploadId);
  const { error: delErr } = await supabase
    .from("provider_intervention_uploads")
    .delete()
    .eq("id", uploadId)
    .eq("partner_id", appUser.profile.partner_id);
  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
