import { NextResponse } from "next/server";
import { inviteAuthRedirectUrl } from "@/lib/auth/inviteRedirect";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST: Invite a new admin user. Only existing admins may call this.
 * Body: { email: string, full_name?: string }
 * New admin receives the same invite / set-password flow as providers.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { email?: string; full_name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const full_name = typeof body.full_name === "string" ? body.full_name.trim() : "";
  if (!email) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const emailLower = email.toLowerCase();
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
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: {
        full_name: full_name || null,
        role: "admin",
      },
      redirectTo,
    });
    if (inviteError) {
      return NextResponse.json({ error: inviteError.message }, { status: 400 });
    }
    if (!invited?.user) {
      return NextResponse.json({ error: "Invitation failed" }, { status: 500 });
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: invited.user.id,
      role: "admin",
      partner_id: appUser.profile.partner_id,
      full_name: full_name || invited.user.email || null,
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
      message: "Invite sent. They can set a password from the email link.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
