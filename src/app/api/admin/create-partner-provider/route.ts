import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST: Create a new provider user attached to a partner.
 * Body: { email, password, full_name?, partner_id? }
 * - If partner_id omitted, defaults to the current admin's partner_id
 * - Creates Supabase Auth user with role=provider
 * - Creates `profiles` row linked to that partner
 * - Enforces no duplicate provider full_name within the partner
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: {
    email?: string;
    password?: string;
    full_name?: string;
    partner_id?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email, password, full_name, partner_id } = body;
  if (!email || typeof email !== "string" || !password || typeof password !== "string") {
    return NextResponse.json(
      { error: "email and password are required" },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters" },
      { status: 400 }
    );
  }

  const cleanName = full_name?.trim() || "";
  const targetPartnerId = partner_id || appUser.profile.partner_id;
  if (!targetPartnerId) {
    return NextResponse.json(
      { error: "partner_id is required" },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();

    // Enforce no duplicate provider full_name within this partner (case-insensitive)
    if (cleanName) {
      const { data: existing } = await admin
        .from("profiles")
        .select("id")
        .eq("partner_id", targetPartnerId)
        .eq("role", "provider")
        .ilike("full_name", cleanName);
      if (existing && existing.length > 0) {
        return NextResponse.json(
          { error: "A provider with that name already exists for this partner." },
          { status: 400 }
        );
      }
    }

    // 1) Create provider user
    const { data: newUser, error: createError } = await admin.auth.admin.createUser({
      email: email.trim(),
      password,
      email_confirm: true,
      user_metadata: {
        full_name: cleanName || null,
        role: "provider",
      },
    });
    if (createError) {
      return NextResponse.json(
        { error: createError.message },
        { status: 400 }
      );
    }
    if (!newUser.user) {
      return NextResponse.json({ error: "User not created" }, { status: 500 });
    }

    // 2) Create provider profile linked to existing partner
    const { error: profileError } = await admin
      .from("profiles")
      .insert({
        id: newUser.user.id,
        role: "provider",
        partner_id: targetPartnerId,
        full_name: cleanName || newUser.user.email || null,
      });
    if (profileError) {
      return NextResponse.json(
        { error: "User created but profile failed: " + profileError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      user_id: newUser.user.id,
      email: newUser.user.email,
      partner_id: targetPartnerId,
      message: "Provider added to your organization.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

