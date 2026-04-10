import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

type ProviderUserStatus = "invited" | "active";

/**
 * GET /api/admin/provider-users?partner_id=<uuid>
 * Lists provider accounts (profiles.role = provider) for the organization.
 */
export async function GET(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const partnerId = searchParams.get("partner_id");
  if (!partnerId) {
    return NextResponse.json({ error: "partner_id is required" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: partner } = await admin.from("partners").select("id").eq("id", partnerId).maybeSingle();
    if (!partner) {
      return NextResponse.json({ error: "Provider organization not found." }, { status: 404 });
    }

    const { data: profiles, error } = await admin
      .from("profiles")
      .select("id, full_name, partner_id")
      .eq("role", "provider")
      .eq("partner_id", partnerId)
      .order("full_name", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const users: {
      id: string;
      email: string | null;
      full_name: string | null;
      partner_id: string | null;
      status: ProviderUserStatus;
    }[] = [];

    for (const p of profiles ?? []) {
      const { data: u } = await admin.auth.admin.getUserById(p.id);
      const status: ProviderUserStatus = u?.user?.email_confirmed_at ? "active" : "invited";
      users.push({
        id: p.id,
        email: u?.user?.email ?? null,
        full_name: p.full_name,
        partner_id: p.partner_id,
        status,
      });
    }

    return NextResponse.json({ users });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
