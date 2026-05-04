import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAppUser, getProviderPanelResultsHistoryForIndividual } from "@/lib/data";
import {
  getActiveOptimizationPlanSummariesForPanelResults,
  getGuidanceFlagsForResults,
  getPlanRequestFlagsForResults,
} from "@/lib/optimizationPlans";
import {
  aggregateScoreFromPanels,
  severityColors,
  severityFromScore,
  severityLabel,
} from "@/lib/panelScore";
import { ProviderOptimizationPlanPanel } from "./ProviderOptimizationPlanPanel";
import { IndividualDashboardResultCard } from "@/components/IndividualDashboardResultCard";
import { ResultInterventionsSection } from "@/components/ResultInterventionsSection";
import { PatientSpecialInterventionsSection } from "@/components/PatientSpecialInterventionsSection";
import { getPatientExperienceBundle, patientScoreNarrative } from "@/lib/patientExperience";
import { getUnifiedV2BridgeForPanelResults } from "@/lib/unifiedInflammation";
import {
  getInterventionsForCategoryIds,
  getInterventionsForResult,
} from "@/lib/interventions";
import { getSupplementationWirePayload } from "@/lib/supplementationInterventionsServer";
import { buildSpecialInterventionBlocks } from "@/lib/patientInterventionCategories";
import {
  getPartnerPatientVisibleCategoryIds,
  orderedVisiblePrimaryCategoryIds,
} from "@/lib/partnerPatientInterventions";
import { focusLabelForReportPanel } from "@/lib/reportPanelFocusLabels";
import {
  IndividualHistoryReportView,
  type HistoryReportMarkerRow,
} from "@/components/IndividualHistoryReportView";
import { DistributionModeProviderBadge } from "@/components/DistributionModeProviderBadge";

export default async function PatientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ openResultId?: string }>;
}) {
  const { userId } = await params;
  const { openResultId } = await searchParams;
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();

  const name = profile?.full_name ?? "Individual";
  const partnerId = appUser.profile.partner_id;

  const history = await getProviderPanelResultsHistoryForIndividual(userId, partnerId);
  const displayHistory = [...history].reverse();

  const resultIds = displayHistory.map((r) => r.id);
  const guidanceFlags = await getGuidanceFlagsForResults(resultIds);
  const planSummaries = await getActiveOptimizationPlanSummariesForPanelResults(resultIds);
  const planRequestFlags = await getPlanRequestFlagsForResults(userId, resultIds);

  const visibleCategoryIds = await getPartnerPatientVisibleCategoryIds(partnerId);
  const orderedPrimary = orderedVisiblePrimaryCategoryIds(visibleCategoryIds);

  const unifiedUiEnabled =
    Boolean(partnerId) && process.env.NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI === "true";

  const unifiedByPanel =
    unifiedUiEnabled && displayHistory.length > 0 && partnerId
      ? await getUnifiedV2BridgeForPanelResults(
          userId,
          partnerId,
          displayHistory.map((r) => r.id)
        )
      : new Map();

  const experienceBundles =
    unifiedUiEnabled && displayHistory.length > 0 && partnerId
      ? await Promise.all(
          displayHistory.map((r) =>
            getPatientExperienceBundle(userId, partnerId, r.id)
          )
        )
      : [];

  const supplementationByResult =
    displayHistory.length > 0
      ? await Promise.all(displayHistory.map((r) => getSupplementationWirePayload(userId, r)))
      : [];

  const interventionsPerResult =
    displayHistory.length > 0
      ? await Promise.all(
          displayHistory.map((r) =>
            Promise.all([
              getInterventionsForResult(r, partnerId, { allowedCategoryIds: visibleCategoryIds }),
              orderedPrimary.length
                ? getInterventionsForCategoryIds(r, partnerId, orderedPrimary)
                : Promise.resolve({ items: [] }),
            ])
          )
        )
      : [];

  return (
    <div>
      <Link href="/app/individuals" className="text-sm font-medium text-brand hover:underline">
        ← Back to individuals
      </Link>
      <h1 className="page-title mt-4">{name}</h1>
      {history.length > 0 ? (
        <div className="mt-6 space-y-2">
          {displayHistory.map((result, idx) => {
            const isProviderOnlyDrillIn = result.distribution_mode === "provider_only";

            const dateLabel = result.report_date
              ? new Date(result.report_date).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : new Date(result.created_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                });

            const overallScore = aggregateScoreFromPanels(result.panels);
            const overallSeverity = severityFromScore(overallScore);

            const unifiedV2 = unifiedByPanel.get(result.id);
            const lenses = unifiedV2?.lenses ?? [];
            const hasLegacy = result.panels.length > 0;
            const hasLenses = lenses.length > 0;
            const overallForNarrative = hasLegacy
              ? overallScore
              : hasLenses
                ? Math.round(
                    lenses.reduce((acc: number, lens: { score: number }) => acc + lens.score, 0) /
                      Math.max(lenses.length, 1)
                  )
                : 0;
            const scoreNarrative =
              hasLegacy || hasLenses
                ? patientScoreNarrative(overallForNarrative, severityLabel(severityFromScore(overallForNarrative)))
                : null;

            const [concernInterventions, specialRaw] = interventionsPerResult[idx] ?? [
              { items: [] },
              { items: [] },
            ];
            const specialBlocks =
              orderedPrimary.length > 0
                ? buildSpecialInterventionBlocks(specialRaw.items, orderedPrimary)
                : [];
            const supplementation = supplementationByResult[idx];
            const supplementPayload =
              supplementation && supplementation.elevatedMarkers.length > 0 ? supplementation : null;

            const markerRows: HistoryReportMarkerRow[] = result.panels.flatMap((p) => {
              const label = focusLabelForReportPanel(p.formType, p.formName);
              return p.markers.map((m) => ({
                name: m.name,
                foldValue: m.foldValue,
                referenceRange: m.referenceRange,
                focusLabel: label,
                description: m.description ?? null,
              }));
            });

            return (
              <details
                key={result.id}
                open={openResultId === result.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <summary className="accordion-dropdown-header flex cursor-pointer list-none items-center justify-between px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
                  <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-slate-900">{dateLabel}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600">
                      Overall score: {overallScore} ({severityLabel(overallSeverity)})
                    </span>
                    <DistributionModeProviderBadge mode={result.distribution_mode} />
                  </div>
                  <span className="ml-2 shrink-0 text-slate-400" aria-hidden>
                    ▼
                  </span>
                </summary>

                <div className="space-y-4 border-t border-slate-100 px-4 pb-5 pt-3">
                  <div className="mb-3 flex flex-wrap gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${severityColors[overallSeverity]}`}
                    >
                      Overall: {overallScore} ({severityLabel(overallSeverity)})
                    </span>
                  </div>

                  {isProviderOnlyDrillIn ? (
                    <>
                      {result.panels.length === 0 && !hasLenses ? (
                        <p className="text-sm text-slate-600">No score breakdown available.</p>
                      ) : null}

                      <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <summary className="accordion-dropdown-header flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="section-heading-accordion">CoreSignals report</span>
                              <DistributionModeProviderBadge mode={result.distribution_mode} />
                            </div>
                            <p className="mt-0.5 text-xs font-normal text-slate-500">
                              Score, narrative, and patient-facing priorities for this panel.
                            </p>
                          </div>
                          <span className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
                            ▼
                          </span>
                        </summary>
                        <div className="border-t border-slate-100 px-4 pb-4 pt-3">
                          <IndividualDashboardResultCard
                            result={result}
                            unifiedV2={unifiedV2}
                            dateLabel={dateLabel}
                            hasPlan={guidanceFlags.get(result.id) ?? false}
                            planRequested={planRequestFlags.get(result.id) ?? false}
                            scoreNarrative={scoreNarrative}
                            patientBundle={unifiedUiEnabled ? (experienceBundles[idx] ?? null) : null}
                            viewerContext="provider"
                            providerAccordionEmbed
                          />
                        </div>
                      </details>

                      <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <summary className="accordion-dropdown-header flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
                          <div className="min-w-0">
                            <span className="section-heading-accordion">Markers</span>
                            <p className="mt-0.5 text-xs font-normal text-slate-500">
                              Biomarker fold values and focus areas (same table as the patient history report).
                            </p>
                          </div>
                          <span className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
                            ▼
                          </span>
                        </summary>
                        <div className="border-t border-slate-100 px-4 pb-4 pt-3">
                          <IndividualHistoryReportView
                            layout="markersOnly"
                            hasLegacyMarkers
                            markerRows={markerRows}
                            stripOuterDisclosure
                            hidePatientInsightsCta
                          />
                        </div>
                      </details>

                      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                        <h2 className="section-heading text-lg">What this may mean (patient Insights)</h2>
                        <p className="mt-1 text-xs text-slate-500">
                          Same education your client sees on their Insights page. Accordions start closed.
                        </p>
                        <div className="mt-4">
                          <ResultInterventionsSection data={concernInterventions} />
                        </div>
                        <PatientSpecialInterventionsSection
                          blocks={specialBlocks}
                          supplementation={supplementPayload}
                          supplementEducationCategoryId="supplement_education"
                          forThisReportCopy
                          expandFirstAccordion={false}
                        />
                      </div>

                      <ProviderOptimizationPlanPanel
                        panelResultId={result.id}
                        hasExistingPlan={guidanceFlags.get(result.id) ?? false}
                        existingPlanSummary={planSummaries.get(result.id) ?? null}
                        autoOpen={false}
                      />
                    </>
                  ) : (
                    <>
                      {markerRows.length === 0 ? (
                        <p className="text-sm text-slate-600">
                          No biomarkers are listed on this report. You can still request or review an optimization
                          plan below.
                        </p>
                      ) : null}
                      <ProviderOptimizationPlanPanel
                        panelResultId={result.id}
                        hasExistingPlan={guidanceFlags.get(result.id) ?? false}
                        existingPlanSummary={planSummaries.get(result.id) ?? null}
                        autoOpen={false}
                      />
                    </>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      ) : (
        <p className="mt-6 text-slate-600">No test results for this individual yet.</p>
      )}
    </div>
  );
}
