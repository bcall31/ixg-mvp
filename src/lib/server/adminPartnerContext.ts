import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export type AdminPartnerOk = {
  ok: true;
  admin: AdminClient;
  partnerId: string;
};

export type AdminPartnerErr = { ok: false; response: NextResponse };

export async function requireAdminPartner(partnerId: string): Promise<AdminPartnerOk | AdminPartnerErr> {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 403 }) };
  }
  const id = partnerId?.trim();
  if (!id) {
    return { ok: false, response: NextResponse.json({ error: "Missing partner id" }, { status: 400 }) };
  }
  const admin = createAdminClient();
  const { data: p, error } = await admin.from("partners").select("id").eq("id", id).maybeSingle();
  if (error || !p) {
    return { ok: false, response: NextResponse.json({ error: "Provider not found" }, { status: 404 }) };
  }
  return { ok: true, admin, partnerId: id };
}
