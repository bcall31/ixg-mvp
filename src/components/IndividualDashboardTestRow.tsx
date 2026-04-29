import type { PanelResultView } from "@/lib/data";
import type { PatientExperienceBundle } from "@/lib/patientExperience";
import type { UnifiedV2LensReport, UnifiedV2PanelBridge } from "@/lib/unifiedInflammation";
import { IndividualDashboardResultCard } from "@/components/IndividualDashboardResultCard";

function formatCollectedDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * One primary card per lab test. Previous panel is collapsed by default.
 */
export function IndividualDashboardTestRow({
  result,
  sectionLabel,
  unifiedV2,
  unifiedLensReport,
  initialLensCode,
  hasPlan,
  planRequested,
  scoreNarrative,
  patientBundle,
}: {
  result: PanelResultView;
  sectionLabel: string;
  unifiedV2?: UnifiedV2PanelBridge | null;
  unifiedLensReport?: UnifiedV2LensReport | null;
  initialLensCode?: string | null;
  hasPlan: boolean;
  planRequested: boolean;
  scoreNarrative?: { headline: string; means: string } | null;
  patientBundle?: PatientExperienceBundle | null;
}) {
  const dateLabel =
    formatCollectedDate(result.report_date) || formatCollectedDate(result.created_at);

  const isPrevious = sectionLabel === "Previous panel";

  const card = (
    <IndividualDashboardResultCard
      result={result}
      unifiedV2={unifiedV2}
      unifiedLensReport={unifiedLensReport}
      initialLensCode={initialLensCode}
      dateLabel={dateLabel}
      hasPlan={hasPlan}
      planRequested={planRequested}
      scoreNarrative={scoreNarrative}
      patientBundle={patientBundle}
    />
  );

  if (isPrevious) {
    return (
      <details className="group rounded-xl border border-slate-200 bg-slate-50/40">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition hover:bg-slate-100/80">
          <span>{sectionLabel}</span>
          <span className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
            ▼
          </span>
        </summary>
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-2">{card}</div>
      </details>
    );
  }

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-800">{sectionLabel}</h2>
      {card}
    </section>
  );
}
