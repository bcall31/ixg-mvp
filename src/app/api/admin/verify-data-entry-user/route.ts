import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/admin/verify-data-entry-user
 * Body: { name: string, email: string }
 * Returns { valid: boolean, user_id?: string, error?: string }
 * Verifies that the name and email match an existing user (auth + profile). Returns user_id (profiles.id) when valid.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { name?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ valid: false, error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!name || !email) {
    return NextResponse.json({
      valid: false,
      error: "Name and email are required.",
    });
  }

  try {
    const admin = createAdminClient();
    const {
      data: { users },
      error: listError,
    } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (listError) {
      return NextResponse.json({ valid: false, error: "Could not verify user." }, { status: 500 });
    }

    const authUser = users?.find((u) => u.email?.toLowerCase() === email) ?? null;
    if (!authUser?.id) {
      return NextResponse.json({
        valid: false,
        error: "No user found with this email.",
      });
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", authUser.id)
      .single();

    const profileName = (profile?.full_name ?? "").trim();
    const nameMatch =
      profileName.toLowerCase() === name.toLowerCase() ||
      profileName.toLowerCase().includes(name.toLowerCase()) ||
      name.toLowerCase().includes(profileName.toLowerCase());

    if (!nameMatch) {
      return NextResponse.json({
        valid: false,
        error: "Name does not match the user for this email.",
      });
    }

    return NextResponse.json({ valid: true, user_id: authUser.id });
  } catch {
    return NextResponse.json({ valid: false, error: "Could not verify user." }, { status: 500 });
  }
}
