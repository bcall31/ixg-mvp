import Link from "next/link";
import type { PanelResultView } from "@/lib/data";
import type { UnifiedV2LensReport, UnifiedV2PanelBridge } from "@/lib/unifiedInflammation";
import { IndividualLensExplorer } from "@/components/IndividualLensExplorer";
import { IndividualDashboardPlanActions } from "@/components/IndividualDashboardPlanActions";
import {
  aggregateScoreFromPanels,
  severityFromScore,
  severityLabel,
  severityColors,
  type ScoreSeverity,
} from "@/lib/panelScore";
import { ScoreGauge } from "@/components/ScoreSpeedometer";
import { LensScoreBars } from "@/components/LensScoreBars";

/**
 * One dashboard card per panel date: speedometer + lens comparison bars on dark rows.
 */
export function IndividualDashboardResultCard({
  result,
  unifiedV2,
  unifiedLensReport,
  initialLensCode,
  dateLabel,
  hasPlan,
  planRequested,
}: {
  result: PanelResultView;
  unifiedV2?: UnifiedV2PanelBridge | null;
  /** Full lens/domain/patterns when unified ingest exists (typically latest panel only). */
  unifiedLensReport?: UnifiedV2LensReport | null;
  initialLensCode?: string | null;
  dateLabel: string;
  hasPlan: boolean;
  planRequested: boolean;
}) {
  const lenses = unifiedV2?.lenses ?? [];
  const hasLegacy = result.panels.length > 0;
  const hasLenses = lenses.length > 0;

  const overallForGauge = hasLegacy
    ? aggregateScoreFromPanels(result.panels)
    : hasLenses
      ? Math.round(lenses.reduce((a, l) => a + l.score, 0) / lenses.length)
      : 0;

  const signalSeverity: ScoreSeverity = severityFromScore(overallForGauge);

  return (
    <div className="mt-2 rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-slate-300 hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-semibold text-slate-900">CoreSignals Report</p>
          <p className="mt-0.5 text-sm text-slate-600">Collected: {dateLabel || "Date pending"}</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
          <IndividualDashboardPlanActions
            panelResultId={result.id}
            hasPlan={hasPlan}
            requested={planRequested}
          />
          <Link
            href={`/app/history/${result.id}`}
            className="shrink-0 text-center text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-600 sm:text-right"
          >
            View full CoreSignals report →
          </Link>
        </div>
      </div>

      {!hasLegacy && !hasLenses ? (
        <p className="mt-6 text-sm text-slate-500">No score breakdown available for this report.</p>
      ) : (
        <div className="mt-8 space-y-10">
          {(hasLegacy || hasLenses) && (
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
              <div className="min-w-0 space-y-3">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Overall score</p>
                <p className="text-4xl font-bold tabular-nums text-slate-900">{Math.round(overallForGauge)}</p>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Signal</p>
                  <span
                    className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${severityColors[signalSeverity]}`}
                  >
                    {severityLabel(signalSeverity)}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Range</p>
                  <p className="mt-0.5 text-sm text-slate-600">0–100 scale (lower = milder pattern, higher = stronger elevation)</p>
                </div>
              </div>
              <div className="flex w-full justify-center md:justify-end">
                <ScoreGauge score={overallForGauge} />
              </div>
            </div>
          )}

          {hasLenses && !unifiedLensReport?.lenses?.length ? (
            <div className="space-y-4 border-t border-slate-100 pt-8">
              <LensScoreBars lenses={lenses} title="Lens comparison" />
            </div>
          ) : null}

          {unifiedLensReport && unifiedLensReport.lenses.length > 0 ? (
            <IndividualLensExplorer
              report={unifiedLensReport}
              panelResultId={result.id}
              initialLensCode={initialLensCode ?? null}
              integrated
              syncLensToUrl={false}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
