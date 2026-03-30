"use client";

import { severityFromScore, type ScoreSeverity } from "@/lib/panelScore";

type LensLike = { lens_code: string; label: string; score: number; band_id: string };

function formatBand(bandId: string): string {
  return bandId.replace(/_/g, " ");
}

/** Solid fill color by score band (aligned with overall score / gauge semantics). */
const SEVERITY_BAR_CLASS: Record<ScoreSeverity, string> = {
  in_range: "bg-emerald-500",
  mild: "bg-amber-400",
  elevated: "bg-orange-500",
  high: "bg-red-500",
};

/**
 * Horizontal comparison bars for lens scores (0–100). Optional selection for lens explorer.
 */
export function LensScoreBars({
  lenses,
  title,
  selectedCode,
  onSelectCode,
}: {
  lenses: LensLike[];
  title: string;
  selectedCode?: string | null;
  onSelectCode?: (code: string) => void;
}) {
  const interactive = typeof onSelectCode === "function";

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium uppercase tracking-wide text-black">{title}</p>
      <ul className="space-y-3" role={interactive ? "tablist" : undefined}>
        {lenses.map((l) => {
          const pct = Math.min(100, Math.max(0, l.score));
          const isOn = selectedCode === l.lens_code;
          const shortLabel = l.label.length > 48 ? `${l.label.slice(0, 46)}…` : l.label;
          return (
            <li key={l.lens_code}>
              {interactive ? (
                <button
                  type="button"
                  role="tab"
                  aria-selected={isOn}
                  onClick={() => onSelectCode?.(l.lens_code)}
                  className={`w-full rounded-lg border px-3 py-2.5 text-left text-black transition ${
                    isOn
                      ? "border-slate-400 bg-slate-50 ring-2 ring-slate-200"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/90"
                  }`}
                >
                  <LensBarRow shortLabel={shortLabel} pct={pct} bandId={l.band_id} />
                </button>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-black shadow-sm">
                  <LensBarRow shortLabel={shortLabel} pct={pct} bandId={l.band_id} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LensBarRow({
  shortLabel,
  pct,
  bandId,
}: {
  shortLabel: string;
  pct: number;
  bandId: string;
}) {
  const severity = severityFromScore(Math.round(pct));
  const barFillClass = SEVERITY_BAR_CLASS[severity];

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 text-sm font-medium text-black">{shortLabel}</span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-black">{Math.round(pct)}</span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${barFillClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] text-black">{formatBand(bandId)}</p>
    </>
  );
}
