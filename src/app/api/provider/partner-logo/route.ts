import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET = "provider-assets";
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * POST multipart/form-data: field "file" — uploads logo for the signed-in provider's organization.
 * Uses the service role so uploads succeed even when storage RLS or bucket setup blocks the browser client.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "Account must belong to a partner organization" }, { status: 400 });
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
    return NextResponse.json({ error: "File too large (max 5 MB)" }, { status: 400 });
  }

  const rawName = file instanceof File ? file.name : "logo";
  const ext = (rawName.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const safeExt = ext === "jpeg" ? "jpg" : ext;
  const path = `logos/${partnerId}/logo.${safeExt}`;

  const buf = Buffer.from(await file.arrayBuffer());
  const contentType = file.type && file.type.startsWith("image/") ? file.type : "image/png";

  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage.from(BUCKET).upload(path, buf, {
    contentType,
    cacheControl: "3600",
    upsert: true,
  });
  if (uploadError) {
    return NextResponse.json(
      { error: uploadError.message || "Logo upload failed. Ensure the provider-assets bucket exists." },
      { status: 502 }
    );
  }

  const {
    data: { publicUrl },
  } = admin.storage.from(BUCKET).getPublicUrl(path);
  const logo_url = `${publicUrl}?v=${Date.now()}`;

  return NextResponse.json({ ok: true, publicUrl, logo_url, path });
}

/**
 * DELETE: Remove all objects under logos/{partnerId}/ for this provider (best-effort).
 */
export async function DELETE() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "Account must belong to a partner organization" }, { status: 400 });
  }

  const prefix = `logos/${partnerId}`;
  const admin = createAdminClient();
  const { data: listed, error: listErr } = await admin.storage.from(BUCKET).list(prefix);
  if (listErr) {
    return NextResponse.json({ error: listErr.message }, { status: 502 });
  }
  const names = (listed ?? []).map((f) => f.name).filter(Boolean);
  if (names.length > 0) {
    const paths = names.map((name) => `${prefix}/${name}`);
    const { error: rmErr } = await admin.storage.from(BUCKET).remove(paths);
    if (rmErr) {
      return NextResponse.json({ error: rmErr.message }, { status: 502 });
    }
  }

  return NextResponse.json({ ok: true });
}
