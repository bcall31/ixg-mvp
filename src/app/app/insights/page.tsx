import { redirect } from "next/navigation";
import {
  getAppUser,
  getPanelResultByIdForUser,
  getPanelResultsHistoryForUser,
} from "@/lib/data";
// import {
//   getUnifiedV2BridgeForPanelResults,
//   getUnifiedV2LensReportForPanelResult,
//   type UnifiedV2PanelBridge,
// } from "@/lib/unifiedInflammation";
// import { IndividualLensExplorer } from "@/components/IndividualLensExplorer";
// import { LensScoreBars } from "@/components/LensScoreBars";
import { getInterventionsForResult } from "@/lib/interventions";
import { getSupplementationWirePayload } from "@/lib/supplementationInterventionsServer";
import { SupplementationInterventionsPanel } from "@/components/SupplementationInterventionsPanel";
import {
  getGuidanceFlagsForResults,
  getPlanRequestFlagsForResults,
} from "@/lib/optimizationPlans";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { ResultInterventionsSection } from "@/components/ResultInterventionsSection";
import { RequestActionPlanFromProviderButton } from "./RequestActionPlanFromProviderButton";

function formatReportDate(reportDate: string | null, createdAt: string): string {
  const raw = reportDate ?? createdAt;
  try {
    return new Date(raw).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default async function InsightsPage({
  searchParams,
}: {
  searchParams?: Promise<{ resultId?: string | string[] }>;
}) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "patient") {
    redirect("/app");
  }

  const params = await searchParams;
  const resultIdParam =
    params?.resultId && typeof params.resultId === "string" ? params.resultId : null;

  const history = await getPanelResultsHistoryForUser(appUser.id);
  const latest = history.at(-1);

  if (!latest) {
    return (
      <div>
        <h1 className="page-title">What This May Mean For You</h1>
        <p className="mt-2 text-sm text-slate-600">
          Once you have results, we&apos;ll show personalized interpretation and behavioral factors to consider here.
        </p>
      </div>
    );
  }

  let target = latest;
  if (resultIdParam) {
    const specific = await getPanelResultByIdForUser(appUser.id, resultIdParam);
    if (!specific) {
      redirect("/app/insights");
    }
    target = specific;
  }

  const reportDateLabel = formatReportDate(target.report_date, target.created_at);
  const forThisReport = resultIdParam != null;

  // const unifiedUiEnabled = process.env.NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI === "true";
  // let unifiedLensReport: Awaited<ReturnType<typeof getUnifiedV2LensReportForPanelResult>> = null;
  // let unifiedBridge: UnifiedV2PanelBridge | undefined;
  // if (unifiedUiEnabled) {
  //   const [report, bridgeMap] = await Promise.all([
  //     getUnifiedV2LensReportForPanelResult(appUser.id, appUser.profile.partner_id, target.id),
  //     getUnifiedV2BridgeForPanelResults(appUser.id, appUser.profile.partner_id, [target.id]),
  //   ]);
  //   unifiedLensReport = report;
  //   unifiedBridge = bridgeMap.get(target.id);
  // }

  const [interventions, supplementation] = await Promise.all([
    getInterventionsForResult(target, appUser.profile.partner_id),
    getSupplementationWirePayload(appUser.id, target),
  ]);

  const [guidanceFlags, requestFlags] = await Promise.all([
    getGuidanceFlagsForResults([target.id]),
    getPlanRequestFlagsForResults(appUser.id, [target.id]),
  ]);
  const hasOptimizationPlan = guidanceFlags.get(target.id) ?? false;
  const optimizationPlanRequestSent = requestFlags.get(target.id) ?? false;

  const breadcrumbItems = forThisReport
    ? [
        { label: "Dashboard", href: "/app" },
        { label: "History", href: "/app/history" },
        { label: "CoreSignals Report", href: `/app/history/${target.id}` },
        { label: "Insights" },
      ]
    : [{ label: "Dashboard", href: "/app" }, { label: "Insights" }];

  return (
    <div>
      <IndividualBreadcrumbs items={breadcrumbItems} />
      <h1 className="page-title">What This May Mean For You</h1>
      <p className="mt-1 text-sm text-slate-600">
        {forThisReport && reportDateLabel
          ? `Interpretations and behavioral factors for this report (${reportDateLabel}).`
          : forThisReport
            ? "Interpretations and behavioral factors for this report."
            : "Interpretations and behavioral factors to consider based on your latest results."}
      </p>

      {/* Detailed biology (lens explorer) — temporarily removed; replacement planned.
      {unifiedUiEnabled && unifiedLensReport && unifiedLensReport.lenses.length > 0 ? (
        <section className="mt-8 space-y-3">
          <h2 className="section-heading">Detailed biology</h2>
          <p className="text-xs text-slate-500">
            Lens scores, domain breakdowns, and signal patterns for this report (education only).
          </p>
          <IndividualLensExplorer
            report={unifiedLensReport}
            panelResultId={target.id}
            initialLensCode={lensParam}
            integrated={false}
            showTitle={false}
            syncLensToUrl={true}
          />
        </section>
      ) : unifiedUiEnabled && unifiedBridge?.lenses?.length ? (
        <section className="mt-8 space-y-3">
          <h2 className="section-heading">Detailed biology</h2>
          <p className="text-xs text-slate-500">
            Lens-level scores for this report. Full domain and pattern detail appears after unified ingest completes.
          </p>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <LensScoreBars lenses={unifiedBridge.lenses} title="Lens comparison" />
          </div>
        </section>
      ) : null}
      */}

      <div className="mt-6">
        <ResultInterventionsSection data={interventions} />
      </div>
      {supplementation.elevatedMarkers.length > 0 ? (
        <section className="mt-6">
          <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <summary className="section-heading-accordion flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <span>Special Interventions for You</span>
              <span className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
                ▼
              </span>
            </summary>
            <div className="border-t border-slate-100 px-4 pb-4 pt-3">
              <p className="text-xs text-slate-500">
                {forThisReport
                  ? "Educational references for above-reference markers on this panel."
                  : "Educational references for above-reference markers on your latest panel."}
              </p>
              <div className="mt-3">
                {!supplementation.hasData ? (
                  <p className="text-sm text-slate-600">
                    We don't have educational supplement or IV therapy references in the app for these markers yet.
                    Ask your provider what might be worth discussing for your results.
                  </p>
                ) : (
                  <SupplementationInterventionsPanel payload={supplementation} variant="compact" />
                )}
              </div>
            </div>
          </details>
        </section>
      ) : null}
      <RequestActionPlanFromProviderButton
        panelResultId={target.id}
        hasOptimizationPlan={hasOptimizationPlan}
        optimizationPlanRequestSent={optimizationPlanRequestSent}
      />
    </div>
  );
}
