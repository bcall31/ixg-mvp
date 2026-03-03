import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPartnerBySlug } from "@/lib/partners";
import type { CanonicalResult, PartnerTheme } from "@/lib/types";

export type PatientStatus = "invited" | "active";

/** Get patients for a partner with invite/active status. Uses admin client so providers can see all patients (RLS only allows read-own-profile). Server-only. */
export async function getProviderPatientsWithStatus(
  partnerId: string
): Promise<{ id: string; full_name: string | null; status: PatientStatus }[]> {
  const admin = createAdminClient();
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name")
    .eq("partner_id", partnerId)
    .eq("role", "patient");
  if (!profiles?.length) return [];
  const result: { id: string; full_name: string | null; status: PatientStatus }[] = [];
  for (const p of profiles) {
    const { data: u } = await admin.auth.admin.getUserById(p.id);
    const status: PatientStatus = u?.user?.email_confirmed_at ? "active" : "invited";
    result.push({ id: p.id, full_name: p.full_name, status });
  }
  return result;
}

export interface AppUser {
  id: string;
  email?: string;
  profile: {
    id: string;
    role: "patient" | "provider" | "admin";
    partner_id: string | null;
    full_name: string | null;
  };
  partnerSlug: string;
  partnerName: string;
  partnerTheme: PartnerTheme;
}

/** Get current user, profile, and partner. Creates profile if missing. */
export async function getAppUser(): Promise<AppUser | null> {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) return null;

  let { data: profile } = await supabase
    .from("profiles")
    .select("id, role, partner_id, full_name")
    .eq("id", authUser.id)
    .single();

  if (!profile) {
    const role = (authUser.user_metadata?.role as string) || "patient";
    const validRole = role === "provider" || role === "admin" ? role : "patient";
    const { data: inserted, error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: authUser.id,
        full_name: authUser.user_metadata?.full_name ?? authUser.email ?? null,
        role: validRole,
      })
      .select("id, role, partner_id, full_name")
      .single();
    profile = inserted;
    // If insert failed (e.g. RLS or conflict), try reading again (another request may have created it)
    if (!profile && insertError) {
      const { data: retry } = await supabase
        .from("profiles")
        .select("id, role, partner_id, full_name")
        .eq("id", authUser.id)
        .single();
      profile = retry ?? null;
    }
  }
  if (!profile) return null;

  let partnerSlug = "demo";
  let partnerName = "iXG Companion";
  let partnerTheme: PartnerTheme = getPartnerBySlug("demo")!;

  if (profile.partner_id) {
    const { data: partner } = await supabase
      .from("partners")
      .select("id, slug, name, logo_url, primary_color, accent_color, cta_consult_url, cta_retest_url, enabled_modules")
      .eq("id", profile.partner_id)
      .single();
    if (partner) {
      partnerSlug = partner.slug;
      partnerName = partner.name;
      partnerTheme = {
        partner_id: partner.id,
        partner_slug: partner.slug,
        app_name: partner.name,
        logo_url: partner.logo_url ?? undefined,
        primary_color: partner.primary_color ?? "#2563eb",
        accent_color: partner.accent_color ?? undefined,
        cta_consult_url: partner.cta_consult_url ?? undefined,
        cta_retest_url: partner.cta_retest_url ?? undefined,
        enabled_modules: partner.enabled_modules ?? undefined,
      };
    }
  }

  return {
    id: authUser.id,
    email: authUser.email,
    profile: {
      id: profile.id,
      role: profile.role as "patient" | "provider" | "admin",
      partner_id: profile.partner_id,
      full_name: profile.full_name,
    },
    partnerSlug,
    partnerName,
    partnerTheme,
  };
}

/** Get latest canonical result for current user (from Supabase). Returns null if none. */
export async function getLatestResult(): Promise<CanonicalResult | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: test } = await supabase
    .from("tests")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "ready")
    .order("collection_date", { ascending: false })
    .limit(1)
    .single();

  if (!test) return null;

  const { data: row } = await supabase
    .from("results")
    .select("canonical_result")
    .eq("test_id", test.id)
    .single();

  if (!row?.canonical_result) return null;
  return row.canonical_result as CanonicalResult;
}
