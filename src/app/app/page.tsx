import { redirect } from "next/navigation";
import { getAppUser, getPanelResultsHistoryForUser, type PanelResultView } from "@/lib/data";
import { getPatientExperienceBundle, patientScoreNarrative } from "@/lib/patientExperience";
import {
  getUnifiedV2BridgeForPanelResults,
  getUnifiedV2LensReportForPanelResult,
  type UnifiedV2PanelBridge,
} from "@/lib/unifiedInflammation";
import { aggregateScoreFromPanels, severityFromScore, severityLabel } from "@/lib/panelScore";
import {
  getGuidanceFlagsForResults,
  getPlanRequestFlagsForResults,
} from "@/lib/optimizationPlans";
import { IndividualDashboardTestRow } from "@/components/IndividualDashboardTestRow";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { PatientDiscussNextSteps } from "@/components/PatientDiscussNextSteps";
import { createClient } from "@/lib/supabase/server";
import type { ResultCTA } from "@/lib/types";

function defaultCtas(partner: { cta_consult_url?: string; cta_retest_url?: string }): ResultCTA[] {
  const ctas: ResultCTA[] = [];
  if (partner.cta_consult_url) {
    ctas.push({ id: "consult", label: "Book a consult", url: partner.cta_consult_url, type: "primary" });
  }
  if (partner.cta_retest_url) {
    ctas.push({ id: "retest", label: "Order a retest", url: partner.cta_retest_url, type: "secondary" });
  }
  if (!ctas.length) {
    ctas.push({ id: "consult", label: "Discuss with your provider", url: "#", type: "primary" });
  }
  return ctas;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  return "Good Evening";
}

function scoreNarrativeForDashboardRow(
  result: PanelResultView,
  unifiedV2: UnifiedV2PanelBridge | null | undefined
): { headline: string; means: string } | null {
  const lenses = unifiedV2?.lenses ?? [];
  const hasLegacy = result.panels.length > 0;
  const hasLenses = lenses.length > 0;
  if (!hasLegacy && !hasLenses) return null;
  const overall = hasLegacy
    ? aggregateScoreFromPanels(result.panels)
    : Math.round(lenses.reduce((a, l) => a + l.score, 0) / Math.max(lenses.length, 1));
  return patientScoreNarrative(overall, severityLabel(severityFromScore(overall)));
}

export default async function AppDashboardPage({
  searchParams,
}: {
  searchParams?: { lens?: string | string[] };
}) {
  const appUser = await getAppUser();
  if (!appUser) return null;

  if (appUser.profile.role === "provider") {
    redirect("/app/dashboard");
  }

  const firstName = appUser.profile.full_name?.split(/\s+/)[0] || appUser.email?.split("@")[0] || "there";
  const recentResults =
    appUser.profile.role === "patient" ? await getPanelResultsHistoryForUser(appUser.id) : [];
  const latestTwo = recentResults.slice(-2).reverse();

  const unifiedUiEnabled = process.env.NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI === "true";
  const unifiedByPanel =
    unifiedUiEnabled && appUser.profile.role === "patient" && latestTwo.length > 0
      ? await getUnifiedV2BridgeForPanelResults(
          appUser.id,
          appUser.profile.partner_id,
          latestTwo.map((r) => r.id)
        )
      : new Map();

  const lensParam =
    typeof searchParams?.lens === "string"
      ? searchParams.lens
      : Array.isArray(searchParams?.lens)
        ? searchParams.lens[0]
        : undefined;

  const latestUnifiedLensReport =
    unifiedUiEnabled && appUser.profile.role === "patient" && latestTwo.length > 0
      ? await getUnifiedV2LensReportForPanelResult(
          appUser.id,
          appUser.profile.partner_id,
          latestTwo[0].id
        )
      : null;

  const experienceBundles =
    unifiedUiEnabled && appUser.profile.role === "patient" && latestTwo.length > 0
      ? await Promise.all(
          latestTwo.map((r) =>
            getPatientExperienceBundle(appUser.id, appUser.profile.partner_id, r.id)
          )
        )
      : [];

  const planResultIds = latestTwo.map((r) => r.id);
  const guidanceFlags =
    appUser.profile.role === "patient" && planResultIds.length > 0
      ? await getGuidanceFlagsForResults(planResultIds)
      : new Map<string, boolean>();
  const planRequestFlags =
    appUser.profile.role === "patient" && planResultIds.length > 0
      ? await getPlanRequestFlagsForResults(appUser.id, planResultIds)
      : new Map<string, boolean>();

  let discussLocked = false;
  let latestPanelResultId: string | null = null;
  if (appUser.profile.role === "patient") {
    const latestResult = recentResults.length ? recentResults[recentResults.length - 1] : null;
    latestPanelResultId = latestResult?.id ?? null;
    const supabase = await createClient();
    const { data: prof } = await supabase
      .from("profiles")
      .select("discuss_with_provider_locked, discuss_with_provider_locked_for_panel_id")
      .eq("id", appUser.id)
      .maybeSingle();
    const lockedFor = prof?.discuss_with_provider_locked_for_panel_id ?? null;
    const wasLocked = Boolean(prof?.discuss_with_provider_locked);

    if (wasLocked && !lockedFor) {
      await supabase
        .from("profiles")
        .update({ discuss_with_provider_locked: false, discuss_with_provider_locked_for_panel_id: null })
        .eq("id", appUser.id);
      discussLocked = false;
    } else if (wasLocked && latestPanelResultId && lockedFor && latestPanelResultId !== lockedFor) {
      await supabase
        .from("profiles")
        .update({ discuss_with_provider_locked: false, discuss_with_provider_locked_for_panel_id: null })
        .eq("id", appUser.id);
      discussLocked = false;
    } else if (wasLocked && latestPanelResultId && lockedFor === latestPanelResultId) {
      discussLocked = true;
    }
  }

  return (
    <>
      <IndividualBreadcrumbs items={[{ label: "Dashboard" }]} />
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {greeting()}, {firstName}
        </h1>
        {appUser.profile.partner_id ? (
          <p className="mt-2 text-sm font-medium text-slate-700">
            Provider: <span className="text-slate-900">{appUser.partnerName}</span>
          </p>
        ) : null}
        {latestTwo.length > 0 ? (
          <>
            <p className={`text-slate-600 ${appUser.profile.partner_id ? "mt-2" : "mt-1"}`}>
              Your latest results are ready
            </p>
          </>
        ) : (
          <p className={`text-slate-600 ${appUser.profile.partner_id ? "mt-2" : "mt-1"}`}>
            Your results will appear here once your provider has added them.
          </p>
        )}
      </div>

      {latestTwo.length > 0 ? (
        <div className="mt-6 space-y-6">
          {latestTwo.map((result, idx) => (
            <IndividualDashboardTestRow
              key={result.id}
              result={result}
              sectionLabel={idx === 0 ? "Most recent panel" : "Previous panel"}
              unifiedV2={unifiedByPanel.get(result.id)}
              unifiedLensReport={idx === 0 ? latestUnifiedLensReport : null}
              initialLensCode={idx === 0 ? (lensParam ?? null) : null}
              hasPlan={guidanceFlags.get(result.id) ?? false}
              planRequested={planRequestFlags.get(result.id) ?? false}
              scoreNarrative={scoreNarrativeForDashboardRow(result, unifiedByPanel.get(result.id))}
              patientBundle={
                unifiedUiEnabled ? (experienceBundles[idx] ?? null) : null
              }
            />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-slate-600">You don&apos;t have any results yet.</p>
          <p className="mt-2 text-sm text-slate-500">
            When your provider adds your panel results, they&apos;ll appear here.
          </p>
        </div>
      )}

      <PatientDiscussNextSteps
        ctas={defaultCtas(appUser.partnerTheme)}
        partner={appUser.partnerTheme}
        className="mt-10"
        hasPanelResults={recentResults.length > 0}
        latestPanelResultId={latestPanelResultId}
        discussLockedInitial={discussLocked}
      />

      <p className="mt-8 text-center text-xs text-slate-400">
        These results are for informational and educational purposes. Discuss with your healthcare provider before making health decisions.
      </p>
    </>
  );
}
