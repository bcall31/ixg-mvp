/**
 * Derive a 0–100 score from panel marker fold values using the v1 scoring rubric:
 * - Classify each marker into fold-change bands with severity points 0–3
 * - Sum points and scale by max_points = marker_count * 3
 */
export function panelScoreFromMarkers(
  markers: { foldValue: number | null }[]
): number {
  const values = markers
    .map((m) => m.foldValue)
    .filter((v): v is number => v != null && Number.isFinite(v));
  if (values.length === 0) return 0;

  // Fold-change bands from the spec:
  // 0.0–1.4  -> In Range        (0 points)
  // 1.41–2.0 -> Mild Elevation  (1 point)
  // 2.01–4.0 -> Moderate        (2 points)
  // >4.0     -> High            (3 points)
  let sumPoints = 0;
  for (const v of values) {
    if (v <= 1.4) sumPoints += 0;
    else if (v <= 2.0) sumPoints += 1;
    else if (v <= 4.0) sumPoints += 2;
    else sumPoints += 3;
  }
  const maxPoints = values.length * 3;
  if (maxPoints === 0) return 0;
  const score = Math.round((sumPoints / maxPoints) * 100);
  return Math.max(0, Math.min(100, score));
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
  high: "bg-red-500",
} as const;

export type MarkerLike = { foldValue: number | null };

export function aggregateScoreFromPanels(
  panels: { markers: MarkerLike[] }[]
): number {
  const allMarkers: MarkerLike[] = [];
  for (const panel of panels) {
    allMarkers.push(...panel.markers);
  }
  return panelScoreFromMarkers(allMarkers);
}
