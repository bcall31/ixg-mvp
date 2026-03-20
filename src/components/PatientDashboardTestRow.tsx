import Link from "next/link";
import type { PanelResultView } from "@/lib/data";
import {
  panelScoreFromMarkers,
  severityFromScore,
  severityLabel,
  severityColors,
} from "@/lib/panelScore";

const PANEL_CONFIG: Record<number, { title: string }> = {
  1: { title: "APX" },
  2: { title: "TAI" },
  3: { title: "WLR" },
};

function formatCollectedDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * One primary link per lab test → full report on history.
 * Panel scores are shown for context only (not separate links).
 */
export function PatientDashboardTestRow({
  result,
  sectionLabel,
}: {
  result: PanelResultView;
  sectionLabel: string;
}) {
  const dateLabel =
    formatCollectedDate(result.report_date) || formatCollectedDate(result.created_at);

  return (
    <section>
      <h2 className="text-sm font-semibold text-slate-800">{sectionLabel}</h2>
      <Link
        href={`/app/history/${result.id}`}
        className="mt-2 block rounded-xl border border-brand-accent/25 bg-brand-accent/5 p-5 shadow-sm transition hover:border-brand-accent/45 hover:shadow-md"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-slate-900">Panel report</p>
            <p className="mt-0.5 text-sm text-slate-600">
              Collected: {dateLabel || "Date pending"}
            </p>
          </div>
          <span className="shrink-0 text-sm font-medium text-brand">View full report →</span>
        </div>

        {result.panels.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {result.panels.map((panel) => {
              const score = panelScoreFromMarkers(panel.markers);
              const severity = severityFromScore(score);
              const title =
                PANEL_CONFIG[panel.formType]?.title ??
                ((panel.formName || "").slice(0, 12) || "Panel");
              return (
                <div
                  key={panel.formType}
                  className="rounded-lg border border-slate-200/80 bg-white/70 px-3 py-2.5"
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {title}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{score}</p>
                  <span
                    className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${severityColors[severity]}`}
                  >
                    {severityLabel(severity)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">No score breakdown available for this report.</p>
        )}
      </Link>
    </section>
  );
}
