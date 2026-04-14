import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminIndividualNamesMatch } from "@/lib/adminIndividualNameMatch";
import { ensureUnifiedInflammationSubjectForIndividual } from "@/lib/unifiedInflammation";

/**
 * POST /api/admin/verify-data-entry-user
 * Body: { name: string, email: string, partner_id: string }
 * Returns { valid: boolean, user_id?: string, error?: string }
 * Verifies name/email match an existing patient under the selected provider organization.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { name?: string; email?: string; partner_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ valid: false, error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const partner_id = typeof body.partner_id === "string" ? body.partner_id.trim() : "";

  if (!name || !email || !partner_id) {
    return NextResponse.json({
      valid: false,
      error: "Name, email, and provider organization are required.",
    });
  }

  try {
    const admin = createAdminClient();

    const { data: partner } = await admin.from("partners").select("id").eq("id", partner_id).maybeSingle();
    if (!partner) {
      return NextResponse.json({
        valid: false,
        error: "Provider organization not found.",
      });
    }

    const {
      data: { users },
      error: listError,
    } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (listError) {
      return NextResponse.json({ valid: false, error: "Could not verify user." }, { status: 500 });
    }

    const authUser = users?.find((u) => u.email?.toLowerCase() === email) ?? null;
    if (!authUser?.id) {
      return NextResponse.json({
        valid: false,
        error: "No user found with this email.",
      });
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("full_name, role, partner_id")
      .eq("id", authUser.id)
      .maybeSingle();

    if (!profile) {
      return NextResponse.json({
        valid: false,
        error: "No profile for this account.",
      });
    }

    if (profile.role !== "patient") {
      return NextResponse.json({
        valid: false,
        error: "This email is not registered as an individual (patient) account.",
      });
    }

    if (profile.partner_id === partner_id) {
      const profileName = (profile.full_name ?? "").trim();
      if (!adminIndividualNamesMatch(profileName, name)) {
        return NextResponse.json({
          valid: false,
          error: "Name does not match the user for this email.",
        });
      }
      return NextResponse.json({ valid: true, user_id: authUser.id });
    }

    if (profile.partner_id == null) {
      const profileName = (profile.full_name ?? "").trim();
      if (profileName && !adminIndividualNamesMatch(profileName, name)) {
        return NextResponse.json({
          valid: false,
          error: "Name does not match the user for this email.",
        });
      }

      const nextFullName = profileName ? profile.full_name : name;
      const { error: linkErr } = await admin
        .from("profiles")
        .update({
          partner_id,
          full_name: nextFullName,
        })
        .eq("id", authUser.id);
      if (linkErr) {
        return NextResponse.json({
          valid: false,
          error: "Could not link this account to the provider: " + linkErr.message,
        });
      }

      void ensureUnifiedInflammationSubjectForIndividual(authUser.id, partner_id).then((r) => {
        if (!r.ok && r.error) {
          console.warn("[verify-data-entry-user] unified subject after link:", r.error);
        }
      });

      return NextResponse.json({ valid: true, user_id: authUser.id, linked_to_provider: true });
    }

    return NextResponse.json({
      valid: false,
      error: "This individual is not under the selected provider organization.",
    });
  } catch {
    return NextResponse.json({ valid: false, error: "Could not verify user." }, { status: 500 });
  }
}
