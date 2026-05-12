import { NextResponse } from "next/server";
import { inviteAuthRedirectUrl } from "@/lib/auth/inviteRedirect";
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
 * Body: { email, full_name?, partner_name, partner_slug? }
 * - Creates a row in `partners`
 * - Sends a Supabase invite email (user sets password via link → /set-password)
 * - Creates a `profiles` row linked to the new partner
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: {
    email?: string;
    full_name?: string;
    partner_name?: string;
    partner_slug?: string;
    provider_type_key?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email, full_name, partner_name, partner_slug, provider_type_key } = body;
  if (!email || typeof email !== "string") {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }
  if (!partner_name || typeof partner_name !== "string") {
    return NextResponse.json(
      { error: "partner_name is required" },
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

  if (!provider_type_key || typeof provider_type_key !== "string" || !provider_type_key.trim()) {
    return NextResponse.json({ error: "provider_type_key is required" }, { status: 400 });
  }
  const providerTypeKey = provider_type_key.trim();

  try {
    const admin = createAdminClient();

    const emailLower = email.trim().toLowerCase();
    const {
      data: { users },
      error: listError,
    } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) {
      return NextResponse.json({ error: "Could not verify email availability." }, { status: 500 });
    }
    if (users?.some((u) => u.email?.toLowerCase() === emailLower)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 400 }
      );
    }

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

    const { data: providerType, error: providerTypeErr } = await admin
      .from("provider_types")
      .select("key, is_active")
      .eq("key", providerTypeKey)
      .maybeSingle();
    if (providerTypeErr || !providerType || providerType.is_active !== true) {
      return NextResponse.json({ error: "Invalid provider_type_key" }, { status: 400 });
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
          primary_color: "#ffffff",
          provider_type_key: providerTypeKey,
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

    const redirectTo = inviteAuthRedirectUrl(request);
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
      email.trim(),
      {
        data: {
          full_name: full_name?.trim() || null,
          role: "provider",
        },
        redirectTo,
      }
    );
    if (inviteError) {
      await admin.from("partners").delete().eq("id", partner.id);
      return NextResponse.json({ error: inviteError.message }, { status: 400 });
    }
    if (!invited?.user) {
      await admin.from("partners").delete().eq("id", partner.id);
      return NextResponse.json({ error: "Invitation failed" }, { status: 500 });
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: invited.user.id,
      role: "provider",
      partner_id: partner.id,
      full_name: full_name?.trim() || invited.user.email || null,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(invited.user.id);
      await admin.from("partners").delete().eq("id", partner.id);
      return NextResponse.json(
        { error: "Invite sent but profile failed: " + profileError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      user_id: invited.user.id,
      email: invited.user.email,
      partner_id: partner.id,
      partner_slug: partner.slug,
      partner_name: partner.name,
      message:
        "Provider organization created. An invite email was sent so they can set a password and sign in.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
