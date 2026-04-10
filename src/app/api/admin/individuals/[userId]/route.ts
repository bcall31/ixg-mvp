import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * PATCH /api/admin/individuals/[userId]
 * Body: { full_name?: string, partner_id?: string, email?: string } — at least one field required.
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

  let body: { full_name?: string; partner_id?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const hasFullName = typeof body.full_name === "string";
  const hasPartner = typeof body.partner_id === "string" && body.partner_id.trim().length > 0;
  const hasEmail = typeof body.email === "string";
  if (!hasFullName && !hasPartner && !hasEmail) {
    return NextResponse.json(
      { error: "Provide at least one of: full_name, partner_id, email" },
      { status: 400 }
    );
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
      .select("id, role, partner_id")
      .eq("id", userId)
      .maybeSingle();
    if (selErr || !profile || profile.role !== "patient") {
      return NextResponse.json({ error: "Individual not found." }, { status: 404 });
    }

    if (hasPartner) {
      const pid = body.partner_id!.trim();
      const { data: partnerRow } = await admin.from("partners").select("id").eq("id", pid).maybeSingle();
      if (!partnerRow) {
        return NextResponse.json({ error: "Provider organization not found." }, { status: 400 });
      }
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
    if (hasPartner) profileUpdate.partner_id = body.partner_id!.trim();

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
