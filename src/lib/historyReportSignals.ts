import type { UnifiedV2LensReport } from "@/lib/unifiedInflammation";
import type { HistoryReportSignalRow } from "@/components/IndividualHistoryReportView";

function firstSentence(summary: string): string {
  const s = summary.trim();
  if (!s) return "";
  const idx = s.indexOf(".");
  if (idx === -1) return s.length > 120 ? `${s.slice(0, 117)}...` : s;
  const out = s.slice(0, idx + 1).trim();
  return out.length > 120 ? `${out.slice(0, 117)}...` : out;
}

/**
 * When legacy `signal_patterns` + v1 panel routing return no rows, surface unified v2
 * `test_pattern_results` as the same "Signals" list on the report overview.
 */
export function signalRowsFromUnifiedLensReport(
  report: UnifiedV2LensReport,
  panelResultId: string
): HistoryReportSignalRow[] {
  const firstLens = report.lenses[0]?.lens_code ?? "";
  const href =
    firstLens !== ""
      ? `/app/history/${panelResultId}?lens=${encodeURIComponent(firstLens)}`
      : `/app/history/${panelResultId}`;

  return report.patterns.map((p) => {
    const summary = typeof p.summary_plain === "string" ? p.summary_plain : "";
    const short = firstSentence(summary);
    const name = typeof p.pattern_name === "string" ? p.pattern_name : "";
    const code = typeof p.pattern_code === "string" ? p.pattern_code : "";
    const text = name && short ? `${name}: ${short}` : name || short || code || "Signal pattern";
    const focusLabel =
      p.scope_type === "cross_lens"
        ? "Across focus areas"
        : p.scope_type === "domain"
          ? "Domain signal"
          : "This test";
    return { text, focusLabel, href };
  });
}
