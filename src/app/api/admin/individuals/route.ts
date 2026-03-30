import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureUnifiedInflammationSubjectForIndividual } from "@/lib/unifiedInflammation";

type IndividualStatus = "invited" | "active";

/**
 * GET /api/admin/individuals?partner_id=<uuid>
 * Lists patients (profiles.role = patient), optionally filtered by partner.
 */
export async function GET(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const partnerId = searchParams.get("partner_id");

  try {
    const admin = createAdminClient();
    let q = admin.from("profiles").select("id, full_name, partner_id").eq("role", "patient");
    if (partnerId) {
      q = q.eq("partner_id", partnerId);
    }
    const { data: profiles, error } = await q.order("full_name", { ascending: true });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const individuals: {
      id: string;
      email: string | null;
      full_name: string | null;
      partner_id: string | null;
      status: IndividualStatus;
    }[] = [];

    for (const p of profiles ?? []) {
      const { data: u } = await admin.auth.admin.getUserById(p.id);
      const status: IndividualStatus = u?.user?.email_confirmed_at ? "active" : "invited";
      individuals.push({
        id: p.id,
        email: u?.user?.email ?? null,
        full_name: p.full_name,
        partner_id: p.partner_id,
        status,
      });
    }

    return NextResponse.json({ individuals });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/admin/individuals
 * Body: { partner_id, email, password, full_name? }
 * Creates auth user + individual profile for the given provider organization.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { partner_id?: string; email?: string; password?: string; full_name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { partner_id, email, password, full_name } = body;
  if (!partner_id || typeof partner_id !== "string") {
    return NextResponse.json({ error: "partner_id is required" }, { status: 400 });
  }
  if (!email || typeof email !== "string" || !password || typeof password !== "string") {
    return NextResponse.json({ error: "email and password are required" }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = full_name?.trim() || "";

  try {
    const admin = createAdminClient();

    const { data: partner, error: partnerErr } = await admin
      .from("partners")
      .select("id")
      .eq("id", partner_id)
      .maybeSingle();
    if (partnerErr || !partner) {
      return NextResponse.json({ error: "Provider organization not found." }, { status: 400 });
    }

    const {
      data: { users },
      error: listError,
    } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) {
      return NextResponse.json({ error: "Could not check existing users." }, { status: 500 });
    }
    if (users?.some((u) => u.email?.toLowerCase() === cleanEmail)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 400 }
      );
    }

    const { data: newUser, error: createError } = await admin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: cleanName || null,
        role: "patient",
      },
    });
    if (createError) {
      return NextResponse.json({ error: createError.message }, { status: 400 });
    }
    if (!newUser.user) {
      return NextResponse.json({ error: "User not created" }, { status: 500 });
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: newUser.user.id,
      role: "patient",
      partner_id: partner_id,
      full_name: cleanName || newUser.user.email || null,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(newUser.user.id);
      return NextResponse.json(
        { error: "User created but profile failed: " + profileError.message },
        { status: 500 }
      );
    }

    void ensureUnifiedInflammationSubjectForIndividual(newUser.user.id, partner_id).then((r) => {
      if (!r.ok && r.error) {
        console.warn("[admin/patients POST] unified subject:", r.error);
      }
    });

    return NextResponse.json({
      ok: true,
      user_id: newUser.user.id,
      email: newUser.user.email,
      partner_id,
      message: "Individual created. Share portal sign-in instructions and the temporary password.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
