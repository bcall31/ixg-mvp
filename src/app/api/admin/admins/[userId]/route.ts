import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

function samePartnerScope(
  callerPid: string | null,
  targetPid: string | null
): boolean {
  if (callerPid === null && targetPid === null) return true;
  if (callerPid === null || targetPid === null) return false;
  return callerPid === targetPid;
}

/**
 * PATCH /api/admin/admins/[userId]
 * Body: { full_name?: string, email?: string } — at least one required.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { userId } = await params;
  if (!userId) {
    return NextResponse.json({ error: "Missing user id" }, { status: 400 });
  }

  let body: { full_name?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const hasFullName = typeof body.full_name === "string";
  const hasEmail = typeof body.email === "string";
  if (!hasFullName && !hasEmail) {
    return NextResponse.json({ error: "Provide at least one of: full_name, email" }, { status: 400 });
  }

  const full_name = hasFullName ? body.full_name!.trim() : "";
  if (hasFullName && !full_name) {
    return NextResponse.json({ error: "full_name cannot be empty" }, { status: 400 });
  }

  const newEmail = hasEmail ? body.email!.trim().toLowerCase() : "";
  if (hasEmail && !newEmail) {
    return NextResponse.json({ error: "email cannot be empty" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: profile, error: selErr } = await admin
      .from("profiles")
      .select("id, role, partner_id, full_name")
      .eq("id", userId)
      .maybeSingle();
    if (selErr || !profile || profile.role !== "admin") {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }

    if (!samePartnerScope(appUser.profile.partner_id, profile.partner_id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (hasEmail) {
      const {
        data: { users },
        error: listError,
      } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (listError) {
        return NextResponse.json({ error: "Could not verify email availability." }, { status: 500 });
      }
      const taken = users?.some((u) => u.id !== userId && u.email?.toLowerCase() === newEmail);
      if (taken) {
        return NextResponse.json({ error: "An account with this email already exists." }, { status: 400 });
      }
    }

    const profileUpdate: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (hasFullName) profileUpdate.full_name = full_name;

    const { error: updErr } = await admin.from("profiles").update(profileUpdate).eq("id", userId);
    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    if (hasEmail) {
      const { error: authErr } = await admin.auth.admin.updateUserById(userId, {
        email: newEmail,
        ...(hasFullName ? { user_metadata: { full_name } } : {}),
      });
      if (authErr) {
        return NextResponse.json({ error: authErr.message }, { status: 400 });
      }
    } else if (hasFullName) {
      await admin.auth.admin.updateUserById(userId, {
        user_metadata: { full_name },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/admins/[userId]
 * Cannot delete yourself; cannot delete the only admin in the organization scope.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { userId } = await params;
  if (!userId) {
    return NextResponse.json({ error: "Missing user id" }, { status: 400 });
  }

  if (userId === appUser.id) {
    return NextResponse.json({ error: "You cannot remove your own admin account." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: profile, error: selErr } = await admin
      .from("profiles")
      .select("id, role, partner_id")
      .eq("id", userId)
      .maybeSingle();
    if (selErr || !profile || profile.role !== "admin") {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }

    if (!samePartnerScope(appUser.profile.partner_id, profile.partner_id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const scopePid = appUser.profile.partner_id;
    let countQ = admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
    if (scopePid) {
      countQ = countQ.eq("partner_id", scopePid);
    } else {
      countQ = countQ.is("partner_id", null);
    }
    const { count, error: countErr } = await countQ;
    if (countErr) {
      return NextResponse.json({ error: "Could not verify admin count." }, { status: 500 });
    }
    if ((count ?? 0) <= 1) {
      return NextResponse.json(
        { error: "Cannot remove the only administrator for this organization." },
        { status: 400 }
      );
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
