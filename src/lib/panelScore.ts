/** Derive a 0–100 score from panel marker fold values (average, scaled). */
export function panelScoreFromMarkers(
  markers: { foldValue: number | null }[]
): number {
  const values = markers.map((m) => m.foldValue).filter((v): v is number => v != null && Number.isFinite(v));
  if (values.length === 0) return 50;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  // Scale fold (often 0–2 or so) to 0–100: clamp and map
  const score = Math.round(Math.min(100, Math.max(0, avg * 40)));
  return score;
}

export type ScoreSeverity = "low" | "optimal" | "moderate" | "elevated";

export function severityFromScore(score: number): ScoreSeverity {
  if (score < 25) return "low";
  if (score < 50) return "optimal";
  if (score < 75) return "moderate";
  return "elevated";
}

export function severityLabel(severity: ScoreSeverity): string {
  switch (severity) {
    case "low": return "Low";
    case "optimal": return "Optimal";
    case "moderate": return "Moderate";
    case "elevated": return "Elevated";
  }
}

export const severityColors = {
  low: "text-slate-600 bg-slate-50 border-slate-200",
  optimal: "text-green-700 bg-green-50 border-green-200",
  moderate: "text-amber-700 bg-amber-50 border-amber-200",
  elevated: "text-red-700 bg-red-50 border-red-200",
} as const;

export const severityBarColors = {
  low: "bg-slate-300",
  optimal: "bg-green-500",
  moderate: "bg-amber-500",
  elevated: "bg-red-500",
} as const;
