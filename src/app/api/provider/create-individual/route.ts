import { NextResponse } from "next/server";
import { inviteAuthRedirectUrl } from "@/lib/auth/inviteRedirect";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureUnifiedInflammationSubjectForIndividual } from "@/lib/unifiedInflammation";

/**
 * POST /api/provider/create-individual
 * Body: { email, full_name? }
 *
 * Creates a new patient user for the provider's organization and sends an invite email.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json(
      { error: "Your provider account is not linked to an organization. Contact an admin." },
      { status: 400 }
    );
  }

  let body: { email?: string; full_name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email, full_name } = body;
  if (!email || typeof email !== "string") {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const redirectTo = inviteAuthRedirectUrl(request);

    // 1) Invite user by email (Supabase sends email; link → callback → /set-password)
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
      email.trim(),
      {
        data: {
          full_name: full_name?.trim() || null,
          role: "patient",
        },
        redirectTo,
      }
    );
    if (inviteError) {
      return NextResponse.json({ error: inviteError.message }, { status: 400 });
    }
    if (!invited?.user) {
      return NextResponse.json({ error: "User invitation failed" }, { status: 500 });
    }

    // 2) Ensure profile row exists and is linked to this provider org
    const { error: profileError } = await admin
      .from("profiles")
      .upsert({
        id: invited.user.id,
        role: "patient",
        partner_id: partnerId,
        full_name: full_name?.trim() || invited.user.email || null,
      });
    if (profileError) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return NextResponse.json(
        { error: "Invite sent but profile failed: " + profileError.message },
        { status: 500 }
      );
    }

    const v2Subject = await ensureUnifiedInflammationSubjectForIndividual(invited.user.id, partnerId);
    if (!v2Subject.ok && v2Subject.error) {
      console.warn("[create-patient] unified_inflammation subject:", v2Subject.error);
    }

    return NextResponse.json({
      ok: true,
      user_id: invited.user.id,
      email: invited.user.email,
      message:
        "Individual invite sent. They will receive an email with a link to set their password and access their results.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

