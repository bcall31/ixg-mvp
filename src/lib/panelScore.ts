/**
 * 0–100 panel scores from per-marker severity points (0–3), scaled to max = 3 × n markers.
 * Fold-change markers use April 2026 marker-specific percentile tiers when the label maps to a canonical code.
 */

import {
  canonicalMarkerCodeFromV1Label,
  foldThreeLevelFromFoldAndCode,
  legacyV1SeverityPoints,
  panelScoreFromSeverityPoints,
  severityPointsForFoldMarker,
} from "@/lib/markerReferenceDistribution";

export function panelScoreFromMarkers(
  markers: { foldValue: number | null; markerCode?: string | null; name?: string | null }[]
): number {
  const points: number[] = [];
  for (const m of markers) {
    if (m.foldValue == null || !Number.isFinite(m.foldValue)) continue;
    const code =
      m.markerCode ?? (m.name ? canonicalMarkerCodeFromV1Label(m.name) : null) ?? undefined;
    if (code) {
      const s = severityPointsForFoldMarker(code, m.foldValue);
      if (s === null) continue;
      points.push(s);
    } else {
      points.push(legacyV1SeverityPoints(m.foldValue));
    }
  }
  return panelScoreFromSeverityPoints(points);
}

export type ScoreSeverity = "in_range" | "mild" | "elevated" | "high";

export function severityFromScore(score: number): ScoreSeverity {
  if (score <= 24) return "in_range";
  if (score <= 49) return "mild";
  if (score <= 74) return "elevated";
  return "high";
}

export function severityLabel(severity: ScoreSeverity): string {
  switch (severity) {
    case "in_range":
      return "In Range / Low Signal";
    case "mild":
      return "Mild Elevation";
    case "elevated":
      return "Elevated Pattern";
    case "high":
      return "Highly Elevated Pattern";
  }
}

export const severityColors = {
  in_range: "text-slate-600 bg-slate-50 border-slate-200",
  mild: "text-amber-700 bg-amber-50 border-amber-200",
  elevated: "text-orange-700 bg-orange-50 border-orange-200",
  high: "text-red-700 bg-red-50 border-red-200",
} as const;

export const severityBarColors = {
  in_range: "bg-slate-300",
  mild: "bg-amber-400",
  elevated: "bg-orange-500",
  high: "bg-red-700",
} as const;

export type MarkerLike = { foldValue: number | null; name?: string };

export type FoldThreeLevel = "low" | "medium" | "high";

/** Legacy 3-bin UI when no marker identity (≤1.4 / 1.41–4 / >4). */
export function foldThreeLevelFromFoldValue(fold: number | null): FoldThreeLevel | null {
  return foldThreeLevelFromFoldAndCode(fold, null);
}

/**
 * Marker table rows. “High” uses a deep opaque fill so elevated rows read clearly red (not pink/washed).
 */
export const foldThreeLevelRowClass: Record<FoldThreeLevel, string> = {
  low: "border-l-[4px] border-l-emerald-600 bg-emerald-100",
  medium: "border-l-[4px] border-l-amber-500 bg-amber-100",
  high: "border-l-[6px] border-l-red-900 bg-red-700",
};

/** Table row classes for biomarker lines; pass marker display name when available for 2026.04 tiers. */
export function biomarkerRowClassName(fold: number | null, markerName?: string | null): string {
  const code = markerName ? canonicalMarkerCodeFromV1Label(markerName) : null;
  const level = foldThreeLevelFromFoldAndCode(fold, code);
  if (!level) return "border-l-[4px] border-l-slate-200 bg-slate-50/40";
  return foldThreeLevelRowClass[level];
}

export function aggregateScoreFromPanels(
  panels: { markers: MarkerLike[] }[]
): number {
  const allMarkers: { foldValue: number | null; name?: string }[] = [];
  for (const panel of panels) {
    allMarkers.push(...panel.markers);
  }
  return panelScoreFromMarkers(allMarkers);
}
