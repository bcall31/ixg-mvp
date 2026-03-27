import type { PanelResultView } from "@/lib/data";
import type { UnifiedV2PanelBridge } from "@/lib/unifiedInflammation";
import { PatientDashboardResultCard } from "@/components/PatientDashboardResultCard";

function formatCollectedDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * One primary card per lab test → link to full report in card header.
 * Scores live in a white subpanel; lens rows show score + band only.
 */
export function PatientDashboardTestRow({
  result,
  sectionLabel,
  unifiedV2,
  hasPlan,
  planRequested,
}: {
  result: PanelResultView;
  sectionLabel: string;
  unifiedV2?: UnifiedV2PanelBridge | null;
  hasPlan: boolean;
  planRequested: boolean;
}) {
  const dateLabel =
    formatCollectedDate(result.report_date) || formatCollectedDate(result.created_at);

  return (
    <section>
      <h2 className="text-sm font-semibold text-slate-800">{sectionLabel}</h2>
      <PatientDashboardResultCard
        result={result}
        unifiedV2={unifiedV2}
        dateLabel={dateLabel}
        hasPlan={hasPlan}
        planRequested={planRequested}
      />
    </section>
  );
}
