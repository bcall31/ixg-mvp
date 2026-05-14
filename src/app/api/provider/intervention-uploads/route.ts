import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { UPLOAD_DOCUMENT_TYPES, UPLOAD_VISIBILITY } from "@/lib/customIntervention/catalog";

const BUCKET = "provider-assets";
const MAX_BYTES = 15 * 1024 * 1024;

function validDocType(v: string): boolean {
  return (UPLOAD_DOCUMENT_TYPES as readonly string[]).includes(v);
}
function validUploadVisibility(v: string): boolean {
  return (UPLOAD_VISIBILITY as readonly string[]).includes(v);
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
    .from("provider_intervention_uploads")
    .select("*")
    .eq("partner_id", appUser.profile.partner_id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, uploads: data ?? [] });
}

export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!file || !(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File too large (max 15 MB)" }, { status: 400 });
  }

  const rawName = file instanceof File ? file.name : "document";
  const ext = (rawName.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const safeExt = ext.length > 8 ? "bin" : ext;
  const objectId = randomUUID();
  const storage_path = `custom-intervention/${partnerId}/${objectId}.${safeExt}`;

  const document_type_raw = formData.get("document_type");
  const document_type =
    typeof document_type_raw === "string" && validDocType(document_type_raw) ? document_type_raw : "other";

  const visibility_raw = formData.get("visibility");
  const visibility =
    typeof visibility_raw === "string" && validUploadVisibility(visibility_raw)
      ? visibility_raw
      : "provider_only";

  const use_for_ai_context = formData.get("use_for_ai_context") === "true" || formData.get("use_for_ai_context") === "1";
  const patient_visible = formData.get("patient_visible") === "true" || formData.get("patient_visible") === "1";

  const buf = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || "application/octet-stream";

  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage.from(BUCKET).upload(storage_path, buf, {
    contentType: mimeType,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) {
    return NextResponse.json(
      { error: uploadError.message || "Upload failed. Ensure the provider-assets bucket exists." },
      { status: 502 }
    );
  }

  const supabase = await createClient();
  const { data: row, error: insErr } = await supabase
    .from("provider_intervention_uploads")
    .insert({
      partner_id: partnerId,
      uploaded_by: appUser.profile.id,
      storage_bucket: BUCKET,
      storage_path,
      file_name: rawName.slice(0, 240),
      mime_type: mimeType,
      document_type,
      visibility,
      use_for_ai_context,
      patient_visible,
      status: "active",
      updated_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (insErr) {
    await admin.storage.from(BUCKET).remove([storage_path]);
    return NextResponse.json({ error: insErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, id: row?.id, storage_path });
}
