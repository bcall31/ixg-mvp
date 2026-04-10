import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * PATCH /api/admin/provider-users/[userId]
 * Body: { full_name?: string, email?: string, partner_id?: string } — at least one field required.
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

  let body: { full_name?: string; email?: string; partner_id?: string };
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
      .select("id, role, partner_id, full_name")
      .eq("id", userId)
      .maybeSingle();
    if (selErr || !profile || profile.role !== "provider") {
      return NextResponse.json({ error: "Provider user not found." }, { status: 404 });
    }

    const targetPartnerId = hasPartner ? body.partner_id!.trim() : profile.partner_id;
    if (!targetPartnerId) {
      return NextResponse.json({ error: "Provider user has no organization." }, { status: 400 });
    }

    if (hasPartner) {
      const { data: partnerRow } = await admin.from("partners").select("id").eq("id", targetPartnerId).maybeSingle();
      if (!partnerRow) {
        return NextResponse.json({ error: "Provider organization not found." }, { status: 400 });
      }
    }

    if (hasFullName || hasPartner) {
      const nameForDupCheck = hasFullName ? full_name : profile.full_name?.trim() ?? "";
      if (nameForDupCheck) {
        const { data: dup } = await admin
          .from("profiles")
          .select("id")
          .eq("partner_id", targetPartnerId)
          .eq("role", "provider")
          .ilike("full_name", nameForDupCheck)
          .neq("id", userId);
        if (dup && dup.length > 0) {
          return NextResponse.json(
            { error: "A provider with that name already exists for the target organization." },
            { status: 400 }
          );
        }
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
 * DELETE /api/admin/provider-users/[userId]
 * Removes the auth user (profiles row cascades from auth.users).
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

  try {
    const admin = createAdminClient();
    const { data: profile, error: selErr } = await admin
      .from("profiles")
      .select("id, role, partner_id")
      .eq("id", userId)
      .maybeSingle();
    if (selErr || !profile || profile.role !== "provider") {
      return NextResponse.json({ error: "Provider user not found." }, { status: 404 });
    }

    const partnerId = profile.partner_id;
    if (partnerId) {
      const { count, error: countErr } = await admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "provider")
        .eq("partner_id", partnerId);
      if (countErr) {
        return NextResponse.json({ error: "Could not verify organization users." }, { status: 500 });
      }
      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          {
            error:
              "Cannot remove the only provider for this organization. Add another provider first, or remove the organization instead.",
          },
          { status: 400 }
        );
      }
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
