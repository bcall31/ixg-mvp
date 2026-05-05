import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPartnerBySlug } from "@/lib/partners";
import { ensureUnifiedInflammationSubjectForIndividual } from "@/lib/unifiedInflammation";
import type { CanonicalResult, PartnerTheme } from "@/lib/types";
import { parseDistributionMode, type DistributionMode } from "@/lib/distributionMode";

export type IndividualStatus = "invited" | "active";

/** Get patients for a partner with invite/active status. Uses admin client so providers can see all patients (RLS only allows read-own-profile). Server-only. */
export async function getProviderIndividualsWithStatus(
  partnerId: string
): Promise<{ id: string; full_name: string | null; status: IndividualStatus }[]> {
  const admin = createAdminClient();
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, full_name")
    .eq("partner_id", partnerId)
    .eq("role", "patient");
  if (!profiles?.length) return [];
  const result: { id: string; full_name: string | null; status: IndividualStatus }[] = [];
  for (const p of profiles) {
    const { data: u } = await admin.auth.admin.getUserById(p.id);
    const status: IndividualStatus = u?.user?.email_confirmed_at ? "active" : "invited";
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

/**
 * Build AppUser using the same Supabase client that already ran getUser() (important in Route Handlers:
 * a second createClient() can miss refreshed session cookies when cookie writes fail silently).
 */
export async function getAppUserForAuthUser(supabase: SupabaseClient, authUser: User): Promise<AppUser | null> {
  // maybeSingle: 0 rows returns null without treating it as a hard error (cleaner than .single() + PGRST116).
  const {
    data: profile,
    error: profileSelectError,
  } = await supabase
    .from("profiles")
    .select("id, role, partner_id, full_name")
    .eq("id", authUser.id)
    .maybeSingle();

  if (profileSelectError) {
    console.warn("[getAppUser] profiles select error:", profileSelectError.message, profileSelectError.code);
  }

  let resolvedProfile = profile ?? null;

  if (!resolvedProfile) {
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
      .maybeSingle();
    resolvedProfile = inserted ?? null;

    // Race: trigger or parallel request may have inserted the row; duplicate key → read again.
    if (!resolvedProfile) {
      const { data: retry } = await supabase
        .from("profiles")
        .select("id, role, partner_id, full_name")
        .eq("id", authUser.id)
        .maybeSingle();
      resolvedProfile = retry ?? null;
    }

    if (!resolvedProfile && insertError) {
      console.warn("[getAppUser] profiles insert failed:", insertError.message, insertError.code);
    }
  }
  if (!resolvedProfile) {
    console.warn("[getAppUser] no profile for auth user", authUser.id);
    return null;
  }

  // v2: register patient in unified_inflammation.subjects (idempotent; needs service role + migration 007)
  if (resolvedProfile.role === "patient") {
    void ensureUnifiedInflammationSubjectForIndividual(resolvedProfile.id, resolvedProfile.partner_id).then((r) => {
      if (!r.ok && r.error) {
        console.warn("[getAppUser] unified subject sync:", r.error);
      }
    });
  }

  let partnerSlug = "demo";
  let partnerName = "iXG Companion";
  let partnerTheme: PartnerTheme = getPartnerBySlug("demo")!;

  if (resolvedProfile.partner_id) {
    const { data: partner } = await supabase
      .from("partners")
      .select("id, slug, name, logo_url, primary_color, accent_color, cta_consult_url, cta_retest_url, enabled_modules")
      .eq("id", resolvedProfile.partner_id)
      .maybeSingle();
    if (partner) {
      partnerSlug = partner.slug;
      partnerName = partner.name;
      partnerTheme = {
        partner_id: partner.id,
        partner_slug: partner.slug,
        app_name: partner.name,
        logo_url: partner.logo_url ?? undefined,
        primary_color: partner.primary_color ?? "#ffffff",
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
      id: resolvedProfile.id,
      role: resolvedProfile.role as "patient" | "provider" | "admin",
      partner_id: resolvedProfile.partner_id,
      full_name: resolvedProfile.full_name,
    },
    partnerSlug,
    partnerName,
    partnerTheme,
  };
}

/** Get current user, profile, and partner. Creates profile if missing. */
export async function getAppUser(): Promise<AppUser | null> {
  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) return null;
  return getAppUserForAuthUser(supabase, authUser);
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

/** Panel result row + markers for patient view (from admin data entry). */
export interface PanelResultView {
  id: string;
  report_date: string | null;
  accession_number: string | null;
  sample_type: string | null;
  test_performed: string | null;
  methodology: string | null;
  provider_name: string | null;
  report_published_by: string | null;
  comments: string | null;
  notes: string | null;
  created_at: string;
  distribution_mode: DistributionMode;
  panels: {
    formType: number;
    formName: string;
    markers: {
      id: string;
      name: string;
      foldValue: number | null;
      referenceRange: string | null;
      description: string | null;
    }[];
  }[];
}

type PanelEntry = PanelResultView["panels"][number];

/** APX/TAI/WLR first, then any other report forms so scoring/interventions/signals see all entered markers. */
function orderPanelEntries(formValues: PanelEntry[]): PanelEntry[] {
  const primaryOrder = [1, 2, 3];
  const primary = primaryOrder
    .map((t) => formValues.find((p) => p.formType === t))
    .filter((p): p is PanelEntry => p != null);
  const rest = formValues
    .filter((p) => !primaryOrder.includes(p.formType))
    .sort((a, b) => a.formType - b.formType);
  return [...primary, ...rest];
}

/** Patient-scoped `panel_results` queries: hide provider_only (defense in depth; RLS aligns). */
const PANEL_DISTRIBUTION_HIDDEN_FROM_PATIENT: DistributionMode = "provider_only";

/** Get latest panel result for a user (from panel_results + panel_result_markers). Returns null if none. */
export async function getLatestPanelResultForUser(userId: string): Promise<PanelResultView | null> {
  const supabase = await createClient();
  const { data: pr } = await supabase
    .from("panel_results")
    .select("id, report_date, accession_number, sample_type, test_performed, methodology, provider_name, report_published_by, comments, notes, created_at, distribution_mode")
    .eq("user_id", userId)
    .neq("distribution_mode", PANEL_DISTRIBUTION_HIDDEN_FROM_PATIENT)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!pr) return null;

  const { data: prmRows } = await supabase
    .from("panel_result_markers")
    .select("report_form_id, marker_id, fold_value")
    .eq("panel_result_id", pr.id);

  if (!prmRows?.length) {
    return {
      id: pr.id,
      report_date: pr.report_date,
      accession_number: pr.accession_number,
      sample_type: pr.sample_type,
      test_performed: pr.test_performed,
      methodology: pr.methodology,
      provider_name: pr.provider_name,
      report_published_by: pr.report_published_by,
      comments: pr.comments,
      notes: pr.notes,
      created_at: pr.created_at,
      distribution_mode: parseDistributionMode(pr.distribution_mode),
      panels: [],
    };
  }

  const formIds = Array.from(new Set(prmRows.map((r) => r.report_form_id)));
  const markerIds = Array.from(new Set(prmRows.map((r) => r.marker_id)));

  const { data: forms } = await supabase
    .from("report_forms")
    .select("id, name, type")
    .in("id", formIds);

  const { data: markerRows } = await supabase
    .from("markers")
    .select("id, name, reference_range, description")
    .in("id", markerIds);

  const formMap = new Map((forms ?? []).map((f) => [f.id, f]));
  const markerMap = new Map(
    (markerRows ?? []).map((m) => [
      m.id,
      {
        id: m.id,
        name: m.name,
        reference_range: m.reference_range,
        description: m.description,
      },
    ])
  );

  const byForm = new Map<
    string,
    {
      formType: number;
      formName: string;
      markers: {
        id: string;
        name: string;
        foldValue: number | null;
        referenceRange: string | null;
        description: string | null;
      }[];
    }
  >();

  for (const row of prmRows) {
    const form = formMap.get(row.report_form_id);
    const marker = markerMap.get(row.marker_id);
    if (!form || !marker) continue;
    if (!byForm.has(form.id)) {
      byForm.set(form.id, { formType: form.type, formName: form.name, markers: [] });
    }
    const entry = byForm.get(form.id)!;
    entry.markers.push({
      id: row.marker_id,
      name: marker.name,
      foldValue: row.fold_value != null ? Number(row.fold_value) : null,
      referenceRange: marker.reference_range ?? null,
      description: marker.description ?? null,
    });
  }

  const formValues = Array.from(byForm.values());
  const panels = orderPanelEntries(formValues);

  return {
    id: pr.id,
    report_date: pr.report_date,
    accession_number: pr.accession_number,
    sample_type: pr.sample_type,
    test_performed: pr.test_performed,
    methodology: pr.methodology,
    provider_name: pr.provider_name,
    report_published_by: pr.report_published_by,
    comments: pr.comments,
    notes: pr.notes,
    created_at: pr.created_at,
    distribution_mode: parseDistributionMode(pr.distribution_mode),
    panels,
  };
}

/** Get a single panel result by id for a user (for history detail). Returns null if not found or not owned. */
export async function getPanelResultByIdForUser(
  userId: string,
  resultId: string
): Promise<PanelResultView | null> {
  const supabase = await createClient();
  const { data: pr } = await supabase
    .from("panel_results")
    .select("id, report_date, accession_number, sample_type, test_performed, methodology, provider_name, report_published_by, comments, notes, created_at, distribution_mode")
    .eq("id", resultId)
    .eq("user_id", userId)
    .neq("distribution_mode", PANEL_DISTRIBUTION_HIDDEN_FROM_PATIENT)
    .maybeSingle();

  if (!pr) return null;

  const { data: prmRows } = await supabase
    .from("panel_result_markers")
    .select("report_form_id, marker_id, fold_value")
    .eq("panel_result_id", pr.id);

  if (!prmRows?.length) {
    return {
      id: pr.id,
      report_date: pr.report_date,
      accession_number: pr.accession_number,
      sample_type: pr.sample_type,
      test_performed: pr.test_performed,
      methodology: pr.methodology,
      provider_name: pr.provider_name,
      report_published_by: pr.report_published_by,
      comments: pr.comments,
      notes: pr.notes,
      created_at: pr.created_at,
      distribution_mode: parseDistributionMode(pr.distribution_mode),
      panels: [],
    };
  }

  const formIds = Array.from(new Set(prmRows.map((r) => r.report_form_id)));
  const markerIds = Array.from(new Set(prmRows.map((r) => r.marker_id)));

  const { data: forms } = await supabase
    .from("report_forms")
    .select("id, name, type")
    .in("id", formIds);

  const { data: markerRows } = await supabase
    .from("markers")
    .select("id, name, reference_range, description")
    .in("id", markerIds);

  const formMap = new Map((forms ?? []).map((f) => [f.id, f]));
  const markerMap = new Map(
    (markerRows ?? []).map((m) => [
      m.id,
      {
        id: m.id,
        name: m.name,
        reference_range: m.reference_range,
        description: m.description,
      },
    ])
  );

  const byForm = new Map<
    string,
    {
      formType: number;
      formName: string;
      markers: {
        id: string;
        name: string;
        foldValue: number | null;
        referenceRange: string | null;
        description: string | null;
      }[];
    }
  >();

  for (const row of prmRows) {
    const form = formMap.get(row.report_form_id);
    const marker = markerMap.get(row.marker_id);
    if (!form || !marker) continue;
    if (!byForm.has(form.id)) {
      byForm.set(form.id, { formType: form.type, formName: form.name, markers: [] });
    }
    const entry = byForm.get(form.id)!;
    entry.markers.push({
      id: row.marker_id,
      name: marker.name,
      foldValue: row.fold_value != null ? Number(row.fold_value) : null,
      referenceRange: marker.reference_range ?? null,
      description: marker.description ?? null,
    });
  }

  const formValues = Array.from(byForm.values());
  const panels = orderPanelEntries(formValues);

  return {
    id: pr.id,
    report_date: pr.report_date,
    accession_number: pr.accession_number,
    sample_type: pr.sample_type,
    test_performed: pr.test_performed,
    methodology: pr.methodology,
    provider_name: pr.provider_name,
    report_published_by: pr.report_published_by,
    comments: pr.comments,
    notes: pr.notes,
    created_at: pr.created_at,
    distribution_mode: parseDistributionMode(pr.distribution_mode),
    panels,
  };
}




/** Get full panel results history for a user (all results, for trends). */
export async function getPanelResultsHistoryForUser(
  userId: string
): Promise<PanelResultView[]> {
  const supabase = await createClient();
  const { data: prList } = await supabase
    .from("panel_results")
    .select("id, report_date, accession_number, sample_type, test_performed, methodology, provider_name, report_published_by, comments, notes, created_at, distribution_mode")
    .eq("user_id", userId)
    .neq("distribution_mode", PANEL_DISTRIBUTION_HIDDEN_FROM_PATIENT)
    .order("created_at", { ascending: true });

  if (!prList?.length) return [];

  const ids = prList.map((p) => p.id);
  const { data: prmRows } = await supabase
    .from("panel_result_markers")
    .select("panel_result_id, report_form_id, marker_id, fold_value")
    .in("panel_result_id", ids);

  const formIds = Array.from(
    new Set((prmRows ?? []).map((r) => r.report_form_id))
  );
  const markerIds = Array.from(
    new Set((prmRows ?? []).map((r) => r.marker_id))
  );

  const { data: forms } = await supabase
    .from("report_forms")
    .select("id, name, type")
    .in("id", formIds);

  const { data: markerRows } = await supabase
    .from("markers")
    .select("id, name, reference_range, description")
    .in("id", markerIds);

  const formMap = new Map((forms ?? []).map((f) => [f.id, f]));
  const markerMap = new Map(
    (markerRows ?? []).map((m) => [
      m.id,
      {
        id: m.id,
        name: m.name,
        reference_range: m.reference_range,
        description: m.description,
      },
    ])
  );

  const byResultId = new Map<
    string,
    {
      formType: number;
      formName: string;
      markers: {
        id: string;
        name: string;
        foldValue: number | null;
        referenceRange: string | null;
        description: string | null;
      }[];
    }[]
  >();

  for (const pr of prList) {
    byResultId.set(pr.id, []);
  }

  for (const row of prmRows ?? []) {
    const form = formMap.get(row.report_form_id);
    const marker = markerMap.get(row.marker_id);
    if (!form || !marker) continue;
    const panels = byResultId.get(row.panel_result_id)!;
    let entry = panels.find((p) => p.formType === form.type);
    if (!entry) {
      entry = { formType: form.type, formName: form.name, markers: [] };
      panels.push(entry);
    }
    entry.markers.push({
      id: row.marker_id,
      name: marker.name,
      foldValue: row.fold_value != null ? Number(row.fold_value) : null,
      referenceRange: marker.reference_range ?? null,
      description: marker.description ?? null,
    });
  }

  return prList.map((pr) => {
    const formValues = byResultId.get(pr.id) ?? [];
    const panels = orderPanelEntries(formValues);
    return {
      id: pr.id,
      report_date: pr.report_date,
      accession_number: pr.accession_number,
      sample_type: pr.sample_type,
      test_performed: pr.test_performed,
      methodology: pr.methodology,
      provider_name: pr.provider_name,
      report_published_by: pr.report_published_by,
      comments: pr.comments,
      notes: pr.notes,
      created_at: pr.created_at,
      distribution_mode: parseDistributionMode(pr.distribution_mode),
      panels,
    };
  });
}

/**
 * Provider/admin helper: get full panel results history for a patient,
 * constrained to the provider's partner via explicit partner check.
 *
 * Uses the admin client so providers can view patient history reliably even
 * if RLS would normally block "read other user" access. This function
 * enforces access by verifying the patient's profile partner_id matches.
 */
export async function getProviderPanelResultsHistoryForIndividual(
  individualUserId: string,
  partnerId: string | null
): Promise<PanelResultView[]> {
  if (!partnerId) return [];

  const admin = createAdminClient();

  // Verify patient belongs to this partner before reading panel results.
  const { data: individualProfile } = await admin
    .from("profiles")
    .select("id, role, partner_id")
    .eq("id", individualUserId)
    .single();

  if (!individualProfile || individualProfile.role !== "patient" || individualProfile.partner_id !== partnerId) {
    return [];
  }

  const { data: prList } = await admin
    .from("panel_results")
    .select("id, user_id, report_date, accession_number, sample_type, test_performed, methodology, provider_name, report_published_by, comments, notes, created_at, distribution_mode")
    .eq("user_id", individualUserId)
    .order("created_at", { ascending: true });

  if (!prList?.length) return [];

  const ids = prList.map((p) => p.id);
  const { data: prmRows } = await admin
    .from("panel_result_markers")
    .select("panel_result_id, report_form_id, marker_id, fold_value")
    .in("panel_result_id", ids);

  const formIds = Array.from(new Set((prmRows ?? []).map((r) => r.report_form_id)));
  const markerIds = Array.from(new Set((prmRows ?? []).map((r) => r.marker_id)));

  const { data: forms } = await admin
    .from("report_forms")
    .select("id, name, type")
    .in("id", formIds);

  const { data: markerRows } = await admin
    .from("markers")
    .select("id, name, reference_range, description")
    .in("id", markerIds);

  const formMap = new Map((forms ?? []).map((f) => [f.id, f]));
  const markerMap = new Map(
    (markerRows ?? []).map((m) => [
      m.id,
      {
        id: m.id,
        name: m.name,
        reference_range: m.reference_range,
        description: m.description,
      },
    ])
  );

  const byResultId = new Map<
    string,
    {
      formType: number;
      formName: string;
      markers: {
        id: string;
        name: string;
        foldValue: number | null;
        referenceRange: string | null;
        description: string | null;
      }[];
    }[]
  >();

  for (const pr of prList) {
    byResultId.set(pr.id, []);
  }

  for (const row of prmRows ?? []) {
    const form = formMap.get(row.report_form_id);
    const marker = markerMap.get(row.marker_id);
    if (!form || !marker) continue;

    const panels = byResultId.get(row.panel_result_id);
    if (!panels) continue;

    let entry = panels.find((p) => p.formType === form.type);
    if (!entry) {
      entry = { formType: form.type, formName: form.name, markers: [] };
      panels.push(entry);
    }

    entry.markers.push({
      id: row.marker_id,
      name: marker.name,
      foldValue: row.fold_value != null ? Number(row.fold_value) : null,
      referenceRange: marker.reference_range ?? null,
      description: marker.description ?? null,
    });
  }

  return prList.map((pr) => {
    const formValues = byResultId.get(pr.id) ?? [];
    const panels = orderPanelEntries(formValues);

    return {
      id: pr.id,
      report_date: pr.report_date,
      accession_number: pr.accession_number,
      sample_type: pr.sample_type,
      test_performed: pr.test_performed,
      methodology: pr.methodology,
      provider_name: pr.provider_name,
      report_published_by: pr.report_published_by,
      comments: pr.comments,
      notes: pr.notes,
      created_at: pr.created_at,
      distribution_mode: parseDistributionMode(pr.distribution_mode),
      panels,
    };
  });
}
