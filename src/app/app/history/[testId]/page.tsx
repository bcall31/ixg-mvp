import { redirect, notFound } from "next/navigation";
import { getAppUser, getPanelResultByIdForUser } from "@/lib/data";
import { getInterventionsForResult } from "@/lib/interventions";
import {
  IndividualHistoryReportView,
  type HistoryReportMarkerRow,
  type HistoryReportSignalRow,
} from "@/components/IndividualHistoryReportView";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { signalRowsFromUnifiedLensReport } from "@/lib/historyReportSignals";
import { getSignalDisplayRowsForPanelResult } from "@/lib/signalPatterns";
import { getUnifiedV2LensReportForPanelResult } from "@/lib/unifiedInflammation";
import { getGuidanceFlagsForResults } from "@/lib/optimizationPlans";
import { aggregateScoreFromPanels, severityFromScore } from "@/lib/panelScore";
import { getSupplementationWirePayload } from "@/lib/supplementationInterventionsServer";

/** Patient-facing focus labels (no acronym branding in UI). */
const FOCUS_LABEL_BY_FORM_TYPE: Record<number, string> = {
  1: "Stress & oxidative balance",
  2: "Inflammatory activity",
  3: "Metabolic resilience",
};

function focusLabelForPanel(formType: number, formName: string) {
  return FOCUS_LABEL_BY_FORM_TYPE[formType] ?? formName;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function HistoryReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ testId: string }>;
  searchParams?: { lens?: string | string[] };
}) {
  const { testId: resultId } = await params;
  const lensParam =
    typeof searchParams?.lens === "string"
      ? searchParams.lens
      : Array.isArray(searchParams?.lens)
        ? searchParams.lens[0]
        : undefined;
  const appUser = await getAppUser();
  if (!appUser) redirect(`/sign-in?next=/app/history/${resultId}`);
  if (appUser.profile.role !== "patient") redirect("/app");

  const result = await getPanelResultByIdForUser(appUser.id, resultId);
  if (!result) notFound();

  const [interventions, supplementation] = await Promise.all([
    getInterventionsForResult(result, appUser.profile.partner_id),
    getSupplementationWirePayload(appUser.id, result),
  ]);

  const dateLabel =
    formatDate(result.report_date) || formatDate(result.created_at);

  const unifiedUiEnabled = process.env.NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI === "true";
  const unifiedLensReport =
    unifiedUiEnabled && appUser.profile.role === "patient"
      ? await getUnifiedV2LensReportForPanelResult(
          appUser.id,
          appUser.profile.partner_id,
          result.id
        )
      : null;

  const overallScore = aggregateScoreFromPanels(result.panels);
  const overallSeverity = severityFromScore(overallScore);

  let signalRows: HistoryReportSignalRow[] = await getSignalDisplayRowsForPanelResult(
    result,
    appUser.profile.partner_id,
    interventions
  );
  if (signalRows.length === 0 && unifiedLensReport?.patterns?.length) {
    signalRows = signalRowsFromUnifiedLensReport(unifiedLensReport, result.id);
  }

  const markerRows: HistoryReportMarkerRow[] = result.panels.flatMap((p) => {
    const label = focusLabelForPanel(p.formType, p.formName);
    return p.markers.map((m) => ({
      name: m.name,
      foldValue: m.foldValue,
      referenceRange: m.referenceRange,
      focusLabel: label,
      description: m.description ?? null,
    }));
  });

  const hasLegacyMarkers = true;

  const planFlags = await getGuidanceFlagsForResults([result.id]);
  const hasOptimizationPlan = planFlags.get(result.id) ?? false;

  return (
    <div className="space-y-8">
      <IndividualBreadcrumbs
        items={[
          { label: "Dashboard", href: "/app" },
          { label: "History", href: "/app/history" },
          { label: "Report overview" },
        ]}
      />

      <header>
        <h1 className="text-xl font-bold text-slate-900">Report overview</h1>
        <p className="mt-1 text-sm text-slate-600">
          {dateLabel}
          {result.provider_name ? ` · ${result.provider_name}` : ""}
        </p>
      </header>

      <IndividualHistoryReportView
        dateLabel={dateLabel}
        providerName={result.provider_name}
        overallScore={overallScore}
        overallSeverity={overallSeverity}
        hasLegacyMarkers={hasLegacyMarkers}
        unifiedLensReport={unifiedLensReport}
        initialLensCode={lensParam ?? null}
        signalRows={signalRows}
        markerRows={markerRows}
        interventions={interventions}
        supplementation={supplementation.hasData || supplementation.elevatedMarkers.length > 0 ? supplementation : null}
        planHref={`/app/plan/${result.id}`}
        hasOptimizationPlan={hasOptimizationPlan}
        panelResultId={result.id}
      />
    </div>
  );
}
