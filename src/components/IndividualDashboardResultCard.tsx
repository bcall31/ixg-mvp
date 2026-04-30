import Link from "next/link";
import type { PanelResultView } from "@/lib/data";
import type { PatientExperienceBundle } from "@/lib/patientExperience";
import type { UnifiedV2LensReport, UnifiedV2PanelBridge } from "@/lib/unifiedInflammation";
import { IndividualDashboardPlanActions } from "@/components/IndividualDashboardPlanActions";
import { PatientV3ExperienceSection } from "@/components/PatientV3ExperienceSection";
import {
  aggregateScoreFromPanels,
  severityFromScore,
  severityLabel,
  severityColors,
  type ScoreSeverity,
} from "@/lib/panelScore";
import { ScoreGauge } from "@/components/ScoreSpeedometer";

/**
 * One dashboard card per panel date: inflammation narrative, v3 priorities/actions, plan CTA.
 * Detailed lens/domain biology lives on /app/insights for the selected report.
 */
export function IndividualDashboardResultCard({
  result,
  unifiedV2,
  dateLabel,
  hasPlan,
  planRequested,
  scoreNarrative,
  patientBundle,
}: {
  result: PanelResultView;
  unifiedV2?: UnifiedV2PanelBridge | null;
  dateLabel: string;
  hasPlan: boolean;
  planRequested: boolean;
  /** Plain-English under the score (v3). */
  scoreNarrative?: { headline: string; means: string } | null;
  /** When migration 022 + ingest have run, shows priorities / 30-day / interventions / retest. */
  patientBundle?: PatientExperienceBundle | null;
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
          <p className="section-heading">CoreSignals Report</p>
          <p className="mt-0.5 text-sm text-slate-600">Collected: {dateLabel || "Date pending"}</p>
        </div>
        <Link
          href={`/app/history/${result.id}`}
          className="shrink-0 text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-600"
        >
          View full CoreSignals report →
        </Link>
      </div>

      {!hasLegacy && !hasLenses ? (
        <p className="mt-6 text-sm text-slate-500">No score breakdown available for this report.</p>
      ) : (
        <div className="mt-8 space-y-10">
          {(hasLegacy || hasLenses) && (
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
              <div className="min-w-0 space-y-3">
                <p className="section-heading-sub">Inflammation score</p>
                <p className="text-4xl font-bold tabular-nums text-slate-900">{Math.round(overallForGauge)}</p>
                <div>
                  <p className="section-heading-sub">Findings</p>
                  <span
                    className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${severityColors[signalSeverity]}`}
                  >
                    {severityLabel(signalSeverity)}
                  </span>
                </div>
                {scoreNarrative ? (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <p className="text-sm font-medium text-slate-900">{scoreNarrative.headline}</p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{scoreNarrative.means}</p>
                    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                      <p className="section-heading-sub m-0">What this means for you</p>
                      <Link
                        href={`/app/insights?resultId=${result.id}`}
                        className="shrink-0 text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-600"
                      >
                        Full insights for this report →
                      </Link>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      We translate these lab signals into plain language so you can focus on recovery—not jargon.
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="section-heading-sub">Range</p>
                    <p className="mt-0.5 text-sm text-slate-600">
                      0–100 scale (lower = milder pattern, higher = stronger elevation)
                    </p>
                    <p className="mt-3">
                      <Link
                        href={`/app/insights?resultId=${result.id}`}
                        className="text-sm font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-600"
                      >
                        What this may mean for you — open insights →
                      </Link>
                    </p>
                  </div>
                )}
              </div>
              <div className="flex w-full justify-center md:justify-end">
                <ScoreGauge score={overallForGauge} />
              </div>
            </div>
          )}

          {patientBundle ? <PatientV3ExperienceSection bundle={patientBundle} /> : null}

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-4">
            <IndividualDashboardPlanActions
              panelResultId={result.id}
              hasPlan={hasPlan}
              requested={planRequested}
            />
          </div>
        </div>
      )}
    </div>
  );
}
