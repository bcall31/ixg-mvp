import { NextResponse } from "next/server";
import { inviteAuthRedirectUrl } from "@/lib/auth/inviteRedirect";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST: Create a new provider user attached to a partner.
 * Body: { email, full_name?, partner_id? }
 * - If partner_id omitted, defaults to the current admin's partner_id
 * - Sends invite email; user sets password via link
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
    full_name?: string;
    partner_id?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email, full_name, partner_id } = body;
  if (!email || typeof email !== "string") {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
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

    const redirectTo = inviteAuthRedirectUrl(request);
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
      email.trim(),
      {
        data: {
          full_name: cleanName || null,
          role: "provider",
        },
        redirectTo,
      }
    );
    if (inviteError) {
      return NextResponse.json({ error: inviteError.message }, { status: 400 });
    }
    if (!invited?.user) {
      return NextResponse.json({ error: "Invitation failed" }, { status: 500 });
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: invited.user.id,
      role: "provider",
      partner_id: targetPartnerId,
      full_name: cleanName || invited.user.email || null,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return NextResponse.json(
        { error: "Invite sent but profile failed: " + profileError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      user_id: invited.user.id,
      email: invited.user.email,
      partner_id: targetPartnerId,
      message: "Invite email sent. They can set a password from the link and sign in.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

