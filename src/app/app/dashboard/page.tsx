import { redirect } from "next/navigation";
import { getAppUser, getProviderIndividualsWithStatus } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_PROVIDER_SELECTED_PATIENT_INTERVENTION_CATEGORY_IDS,
  sanitizePatientInterventionCategoryIds,
} from "@/lib/patientInterventionCategories";
import { PartnerDashboardClient } from "../provider-dashboard/PartnerDashboardClient";
import type { ProviderCustomInterventionOverviewData } from "../provider-dashboard/ProviderCustomInterventionOverview";
import type { ProviderOrganizationProfilePanelProps } from "../provider-dashboard/ProviderOrganizationProfilePanel";

export default async function ProviderDashboardPage() {
  const appUser = await getAppUser();
  if (!appUser) {
    redirect("/sign-in?next=/app/dashboard");
  }
  if (appUser.profile.role !== "provider") {
    redirect("/app");
  }

  if (!appUser.profile.partner_id) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6">
        <h1 className="page-title">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Your account is not yet linked to a provider organization. Contact your administrator to
          connect your account.
        </p>
      </div>
    );
  }

  const partnerId = appUser.profile.partner_id;
  const individuals = await getProviderIndividualsWithStatus(partnerId);
  const totalIndividuals = individuals.length;
  const activeIndividuals = individuals.filter((p) => p.status === "active").length;

  let readyResults = 0;
  let avgTestsPerIndividual = 0;
  let retestRate = 0;
  let last30DayViews = 0;

  type PanelRow = { id: string; user_id: string | null; created_at: string };
  let trend: { month: string; ready: number; retests: number }[] = [];

  if (totalIndividuals > 0) {
    const admin = createAdminClient();
    const individualIds = individuals.map((p) => p.id);

    const { data: rows } = await admin
      .from("panel_results")
      .select("id, user_id, created_at")
      .in("user_id", individualIds);

    const results: PanelRow[] = (rows ?? []) as PanelRow[];
    readyResults = results.length;

    if (readyResults > 0) {
      const testsPerIndividual = new Map<string, number>();
      for (const r of results) {
        if (!r.user_id) continue;
        testsPerIndividual.set(r.user_id, (testsPerIndividual.get(r.user_id) ?? 0) + 1);
      }

      avgTestsPerIndividual = totalIndividuals ? readyResults / totalIndividuals : 0;

      const individualsWithTwoPlus = Array.from(testsPerIndividual.values()).filter((c) => c >= 2).length;
      retestRate = totalIndividuals ? individualsWithTwoPlus / totalIndividuals : 0;

      const now = new Date();
      const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      last30DayViews = results.filter(
        (r) => r.created_at && new Date(r.created_at) >= cutoff
      ).length;

      const monthKeys: { key: string; label: string }[] = [];
      const monthFormatter = new Intl.DateTimeFormat("en-US", { month: "short" });
      for (let i = 3; i >= 0; i -= 1) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        const label = monthFormatter.format(d);
        monthKeys.push({ key, label });
      }

      const totals = new Map<string, { ready: number; retests: number }>();
      for (const m of monthKeys) {
        totals.set(m.key, { ready: 0, retests: 0 });
      }

      const byPatient = new Map<string, PanelRow[]>();
      for (const r of results) {
        if (!r.user_id || !r.created_at) continue;
        const arr = byPatient.get(r.user_id) ?? [];
        arr.push(r);
        byPatient.set(r.user_id, arr);
      }

      const retestIds = new Set<string>();
      Array.from(byPatient.values()).forEach((arr) => {
        arr.sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
        for (let i = 1; i < arr.length; i += 1) {
          retestIds.add(arr[i].id);
        }
      });

      for (const r of results) {
        if (!r.created_at) continue;
        const d = new Date(r.created_at);
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        if (!totals.has(key)) continue;
        const entry = totals.get(key)!;
        entry.ready += 1;
        if (retestIds.has(r.id)) entry.retests += 1;
      }

      trend = monthKeys.map((m) => {
        const t = totals.get(m.key) ?? { ready: 0, retests: 0 };
        return { month: m.label, ready: t.ready, retests: t.retests };
      });
    }
  }

  const stats = {
    partnerName: appUser.partnerName,
    totalIndividuals,
    activeIndividuals,
    readyResults,
    avgTestsPerIndividual,
    retestRate,
    last30DayViews,
  };

  const serverSupabase = await createClient();
  const { data: partnerRow, error: partnerRowErr } = await serverSupabase
    .from("partners")
    .select("patient_visible_intervention_category_ids, provider_type_key")
    .eq("id", partnerId)
    .maybeSingle();

  const rawVisibility = partnerRow?.patient_visible_intervention_category_ids;

  let providerTypeLabel = "Not set";
  let providerTypeDescription: string | null = null;
  const providerTypeKey =
    !partnerRowErr && partnerRow?.provider_type_key ? String(partnerRow.provider_type_key).trim() : null;
  if (providerTypeKey) {
    const { data: ptRow } = await serverSupabase
      .from("provider_types")
      .select("label, description")
      .eq("key", providerTypeKey)
      .maybeSingle();
    if (ptRow?.label) providerTypeLabel = String(ptRow.label);
    providerTypeDescription = ptRow?.description != null ? String(ptRow.description) : null;
  }

  const { data: interventionProfile, error: interventionProfileErr } = await serverSupabase
    .from("partner_intervention_profiles")
    .select("allow_custom_intervention_context, require_provider_approval, patient_display_mode, summary_md")
    .eq("partner_id", partnerId)
    .maybeSingle();

  const profileAvailable = !interventionProfileErr;
  const allowCustom =
    interventionProfile?.allow_custom_intervention_context !== undefined &&
    interventionProfile.allow_custom_intervention_context !== null
      ? Boolean(interventionProfile.allow_custom_intervention_context)
      : true;
  const requireApproval =
    interventionProfile?.require_provider_approval !== undefined &&
    interventionProfile.require_provider_approval !== null
      ? Boolean(interventionProfile.require_provider_approval)
      : true;
  const patientDisplayMode =
    interventionProfile?.patient_display_mode != null
      ? String(interventionProfile.patient_display_mode)
      : "provider_aligned_options";
  const summaryMd =
    interventionProfile?.summary_md != null ? String(interventionProfile.summary_md) : null;

  const organizationProfile: ProviderOrganizationProfilePanelProps = {
    partnerName: appUser.partnerName,
    providerTypeLabel,
    providerTypeKey,
    providerTypeDescription,
    profileAvailable,
    allowCustomInterventionContext: profileAvailable ? allowCustom : null,
    requireProviderApproval: profileAvailable ? requireApproval : null,
    patientDisplayMode: profileAvailable ? patientDisplayMode : null,
    summaryMd: profileAvailable ? summaryMd : null,
  };
  const interventionSettingsInitialIds =
    rawVisibility == null
      ? [...DEFAULT_PROVIDER_SELECTED_PATIENT_INTERVENTION_CATEGORY_IDS]
      : sanitizePatientInterventionCategoryIds(rawVisibility);

  const [modRes, offRes, ingRes, upRes] = await Promise.all([
    serverSupabase
      .from("provider_modalities")
      .select("modality_key, label, is_enabled")
      .eq("partner_id", partnerId)
      .order("modality_key", { ascending: true }),
    serverSupabase
      .from("provider_offerings")
      .select("id, name, modality_key, visibility, status")
      .eq("partner_id", partnerId)
      .order("name", { ascending: true }),
    serverSupabase
      .from("provider_ingredients")
      .select("id, name, ingredient_type, status")
      .eq("partner_id", partnerId)
      .order("name", { ascending: true }),
    serverSupabase
      .from("provider_intervention_uploads")
      .select("id, file_name, document_type, visibility, status")
      .eq("partner_id", partnerId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const firstQueryError = modRes.error ?? offRes.error ?? ingRes.error ?? upRes.error;
  const customInterventionOverview: ProviderCustomInterventionOverviewData = firstQueryError
    ? {
        modalities: [],
        offerings: [],
        ingredients: [],
        uploads: [],
        loadError: firstQueryError.message || "Could not load custom intervention library.",
      }
    : {
        modalities: (modRes.data ?? []).map((r) => ({
          modality_key: String(r.modality_key),
          label: String(r.label),
          is_enabled: Boolean(r.is_enabled),
        })),
        offerings: (offRes.data ?? []).map((r) => ({
          id: String(r.id),
          name: String(r.name),
          modality_key: String(r.modality_key),
          visibility: String(r.visibility),
          status: String(r.status),
        })),
        ingredients: (ingRes.data ?? []).map((r) => ({
          id: String(r.id),
          name: String(r.name),
          ingredient_type: r.ingredient_type != null ? String(r.ingredient_type) : null,
          status: String(r.status),
        })),
        uploads: (upRes.data ?? []).map((r) => ({
          id: String(r.id),
          file_name: String(r.file_name),
          document_type: String(r.document_type),
          visibility: String(r.visibility),
          status: String(r.status),
        })),
        loadError: null,
      };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <h1 className="page-title">Provider dashboard</h1>
      <p className="mt-1 text-sm text-slate-600">
        High-level view of your program&apos;s activity for {appUser.partnerName}.
      </p>
      <PartnerDashboardClient
        stats={stats}
        trend={trend}
        wellnessInterventionInitialSelectedIds={interventionSettingsInitialIds}
        organizationProfile={organizationProfile}
        customInterventionOverview={customInterventionOverview}
      />
    </div>
  );
}

