import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * PATCH /api/admin/individuals/[userId]
 * Body: { full_name: string }
 */
export async function PATCH(
  request: Request,
  { params }: { params: { userId: string } }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const userId = params.userId;
  if (!userId) {
    return NextResponse.json({ error: "Missing user id" }, { status: 400 });
  }

  let body: { full_name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const full_name = typeof body.full_name === "string" ? body.full_name.trim() : "";
  if (!full_name) {
    return NextResponse.json({ error: "full_name is required" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: profile, error: selErr } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .maybeSingle();
    if (selErr || !profile || profile.role !== "patient") {
      return NextResponse.json({ error: "Individual not found." }, { status: 404 });
    }

    const { error: updErr } = await admin
      .from("profiles")
      .update({ full_name, updated_at: new Date().toISOString() })
      .eq("id", userId);
    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    await admin.auth.admin.updateUserById(userId, {
      user_metadata: { full_name },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/individuals/[userId]
 * Removes the auth user (profiles cascade).
 */
export async function DELETE(
  _request: Request,
  { params }: { params: { userId: string } }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const userId = params.userId;
  if (!userId) {
    return NextResponse.json({ error: "Missing user id" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();
    if (!profile || profile.role !== "patient") {
      return NextResponse.json({ error: "Individual not found." }, { status: 404 });
    }

    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
