import { NextResponse } from "next/server";
import { inviteAuthRedirectUrl } from "@/lib/auth/inviteRedirect";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/provider/resend-invite
 * Body: { patient_id }
 *
 * Resends an invite email to an existing patient in the provider's organization.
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

  let body: { patient_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const patientId = body.patient_id;
  if (!patientId || typeof patientId !== "string") {
    return NextResponse.json({ error: "patient_id is required" }, { status: 400 });
  }

  // Verify this patient belongs to this provider's organization
  const supabase = await createClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", patientId)
    .eq("partner_id", partnerId)
    .eq("role", "patient")
    .single();

  if (profileError || !profile) {
    return NextResponse.json(
      { error: "Individual not found in your provider organization." },
      { status: 404 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data: userResp, error: userError } = await admin.auth.admin.getUserById(patientId);
    if (userError || !userResp?.user?.email) {
      return NextResponse.json(
        { error: userError?.message || "Could not load individual email." },
        { status: 400 }
      );
    }

    const email = userResp.user.email;
    const redirectTo = inviteAuthRedirectUrl(request);
    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { role: "patient" },
      redirectTo,
    });
    if (inviteError) {
      return NextResponse.json({ error: inviteError.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: "Invite email resent to individual.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

