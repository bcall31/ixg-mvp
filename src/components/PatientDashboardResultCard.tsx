import Link from "next/link";
import type { PanelResultView } from "@/lib/data";
import type { UnifiedV2PanelBridge } from "@/lib/unifiedInflammation";
import { PatientDashboardPlanActions } from "@/components/PatientDashboardPlanActions";
import {
  aggregateScoreFromPanels,
  severityFromScore,
  severityLabel,
  severityColors,
} from "@/lib/panelScore";

/**
 * One dashboard card per panel date: white subpanel with legacy scores + lens scores (no expand).
 */
export function PatientDashboardResultCard({
  result,
  unifiedV2,
  dateLabel,
  hasPlan,
  planRequested,
}: {
  result: PanelResultView;
  unifiedV2?: UnifiedV2PanelBridge | null;
  dateLabel: string;
  hasPlan: boolean;
  planRequested: boolean;
}) {
  const lenses = unifiedV2?.lenses ?? [];
  const hasLegacy = result.panels.length > 0;
  const hasLenses = lenses.length > 0;

  return (
    <div className="mt-2 rounded-xl border border-brand-accent/25 bg-brand-accent/5 p-5 shadow-sm transition hover:border-brand-accent/45 hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">Panel report</p>
          <p className="mt-0.5 text-sm text-slate-600">
            Collected: {dateLabel || "Date pending"}
          </p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
          <PatientDashboardPlanActions
            panelResultId={result.id}
            hasPlan={hasPlan}
            requested={planRequested}
          />
          <Link
            href={`/app/history/${result.id}`}
            className="shrink-0 text-center text-sm font-medium text-brand hover:underline sm:text-right"
          >
            View full report →
          </Link>
        </div>
      </div>

      {!hasLegacy && !hasLenses ? (
        <p className="mt-4 text-sm text-slate-500">No score breakdown available for this report.</p>
      ) : (
        <div className="mt-4 rounded-lg border border-slate-200/90 bg-white p-4 shadow-sm">
          {hasLegacy && (
            <div className="flex justify-center">
              <div className="flex w-full max-w-[14rem] flex-col items-center text-center">
                {(() => {
                  const score = aggregateScoreFromPanels(result.panels);
                  const severity = severityFromScore(score);
                  return (
                    <>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Overall score</p>
                      <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{score}</p>
                      <span
                        className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${severityColors[severity]}`}
                      >
                        {severityLabel(severity)}
                      </span>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {hasLenses && (
            <div className={hasLegacy ? "mt-4 border-t border-slate-100 pt-3" : ""}>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                Interpretation focus
              </p>
              <ul className="space-y-2">
                {lenses.map((l) => {
                  const label =
                    l.label.length > 44 ? `${l.label.slice(0, 42)}…` : l.label;
                  return (
                    <li
                      key={l.lens_code}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2.5"
                    >
                      <span className="min-w-0 text-sm font-medium text-slate-800">{label}</span>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className="text-lg font-semibold text-slate-900">{l.score}</span>
                        <span className="ml-2 text-xs text-slate-500">
                          {l.band_id.replace(/_/g, " ")}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
