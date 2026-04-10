import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

type AdminRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  partner_id: string | null;
  status: "invited" | "active";
};

/**
 * GET /api/admin/admins
 * Lists admin profiles in the same organization as the caller (`partner_id` match).
 */
export async function GET() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const scopePid = appUser.profile.partner_id;

  try {
    const admin = createAdminClient();
    let q = admin.from("profiles").select("id, full_name, partner_id").eq("role", "admin");
    if (scopePid) {
      q = q.eq("partner_id", scopePid);
    } else {
      q = q.is("partner_id", null);
    }

    const { data: profiles, error } = await q.order("full_name", { ascending: true, nullsFirst: false });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const users: AdminRow[] = [];
    for (const p of profiles ?? []) {
      const { data: u } = await admin.auth.admin.getUserById(p.id);
      const status: AdminRow["status"] = u?.user?.email_confirmed_at ? "active" : "invited";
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
