import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/**
 * POST: Create a new provider organization and its primary provider user. Only admins can call this.
 * Body: { email, password, full_name?, partner_name, partner_slug? }
 * - Creates a row in `partners`
 * - Creates a Supabase Auth user with role=provider
 * - Creates a `profiles` row linked to the new partner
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
    partner_name?: string;
    partner_slug?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email, password, full_name, partner_name, partner_slug } = body;
  if (!email || typeof email !== "string" || !password || typeof password !== "string") {
    return NextResponse.json(
      { error: "email and password are required" },
      { status: 400 }
    );
  }
  if (!partner_name || typeof partner_name !== "string") {
    return NextResponse.json(
      { error: "partner_name is required" },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters" },
      { status: 400 }
    );
  }

  const cleanPartnerName = partner_name.trim();
  const baseSlug = partner_slug?.trim() || slugify(cleanPartnerName);
  if (!baseSlug) {
    return NextResponse.json(
      { error: "Could not derive a partner slug from partner_name; please provide partner_slug." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();

    // Enforce no duplicate partner name (case-insensitive)
    const { data: existingByName } = await admin
      .from("partners")
      .select("id")
      .ilike("name", cleanPartnerName);
    if (existingByName && existingByName.length > 0) {
      return NextResponse.json(
        { error: "A provider organization with that name already exists." },
        { status: 400 }
      );
    }

    // 1) Create provider organization (partners table row)
    let finalSlug = baseSlug;
    // Try to insert; if slug conflict, append suffix once
    const insertPartner = async (slug: string) => {
      return admin
        .from("partners")
        .insert({
          slug,
          name: cleanPartnerName,
          primary_color: "#2563eb",
        })
        .select("id, slug, name")
        .single();
    };

    let { data: partner, error: partnerError } = await insertPartner(finalSlug);
    if (partnerError && partnerError.code === "23505") {
      finalSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      ({ data: partner, error: partnerError } = await insertPartner(finalSlug));
    }
    if (partnerError || !partner) {
      return NextResponse.json(
        { error: partnerError?.message || "Failed to create provider organization" },
        { status: 400 }
      );
    }

    // 2) Create provider user
    const { data: newUser, error: createError } = await admin.auth.admin.createUser({
      email: email.trim(),
      password,
      email_confirm: true,
      user_metadata: {
        full_name: full_name?.trim() || null,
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

    // 3) Create provider profile linked to partner
    const { error: profileError } = await admin
      .from("profiles")
      .insert({
        id: newUser.user.id,
        role: "provider",
        partner_id: partner.id,
        full_name: full_name?.trim() || newUser.user.email || null,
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
      partner_id: partner.id,
      partner_slug: partner.slug,
      partner_name: partner.name,
      message:
        "Provider organization and primary provider created. Share the provider portal URL and temporary password with the provider.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
