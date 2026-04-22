"use client";

import Link from "next/link";
import type { PanelResultView } from "@/lib/data";
import type { UnifiedV2LensReport } from "@/lib/unifiedInflammation";
import { IndividualLensExplorer } from "@/components/IndividualLensExplorer";
import {
  panelScoreFromMarkers,
  severityFromScore,
  severityLabel,
  severityColors,
} from "@/lib/panelScore";

const PANEL_CONFIG: Record<
  number,
  { title: string; slug: string; description: string }
> = {
  1: {
    title: "Oxidative Stress Response (APX)",
    slug: "apx",
    description: "Antioxidant and oxidative stress markers.",
  },
  2: {
    title: "Total Inflammatory Activity (TAI)",
    slug: "tai",
    description: "Your inflammatory signaling summary.",
  },
  3: {
    title: "Metabolic Efficiency (WLR)",
    slug: "wlr",
    description: "Weight loss resilience and metabolic markers.",
  },
};

interface IndividualDashboardCardsProps {
  result: PanelResultView;
  /** When false, panels render as static summary cards (not links). */
  clickable?: boolean;
  /** Optional href to use for all cards (e.g. history detail for this result). */
  overrideHref?: string;
  /** Optional headline shown inside the main panel card (below score + bar). */
  headline?: string;
  /** If provided, only show `headline` on this panel formType (e.g. main module). */
  mainFormType?: number;
  /** Per-panel headlines (e.g. from signal patterns). Overrides `headline`/`mainFormType` when set for that formType. */
  headlinesByFormType?: Partial<Record<number, string>>;
  /** When provided, panel links go to `/app/panel/{slug}?resultId=...` */
  panelResultId?: string;
  /** Unified inflammation lens report (same panel; nested under scores when present). */
  lensReport?: UnifiedV2LensReport | null;
  initialLensCode?: string | null;
}

export function IndividualDashboardCards({
  result,
  clickable = true,
  overrideHref,
  headline,
  mainFormType,
  headlinesByFormType,
  panelResultId,
  lensReport,
  initialLensCode,
}: IndividualDashboardCardsProps) {
  return (
    <div className="mt-6 space-y-4">
      {result.panels.map((panel) => {
        const score = panelScoreFromMarkers(panel.markers);
        const severity = severityFromScore(score);
        const config = PANEL_CONFIG[panel.formType] ?? {
          title: panel.formName,
          slug: String(panel.formType),
          description: "",
        };
        const baseHref = overrideHref ?? `/app/panel/${config.slug}`;
        const href =
          !overrideHref && panelResultId
            ? `${baseHref}?resultId=${encodeURIComponent(panelResultId)}`
            : baseHref;

        const content = (
          <>
            <h3 className="font-semibold text-slate-900">{config.title}</h3>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-3xl font-bold text-slate-900">{score}</span>
              <span
                className={`rounded-full border px-3 py-1 text-sm font-medium ${severityColors[severity]}`}
              >
                {severityLabel(severity)}
              </span>
            </div>
            {/* Score scale: Low → High gradient with marker */}
            <div className="mt-3">
              <div className="relative h-3 w-full overflow-hidden rounded-full">
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    background:
                      "linear-gradient(to right, #94a3b8 0%, #22c55e 25%, #eab308 50%, #ef4444 100%)",
                  }}
                />
                <div
                  className="absolute top-1/2 h-4 w-1 -translate-y-1/2 rounded-full bg-slate-900 shadow-sm"
                  style={{
                    left: `${Math.min(98, Math.max(2, score))}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                  aria-hidden
                />
              </div>
              <div className="mt-1 flex justify-between text-xs text-slate-500">
                <span>Low</span>
                <span>High</span>
              </div>
            </div>
            {(() => {
              const perPanel = headlinesByFormType?.[panel.formType];
              const legacy =
                headline && (mainFormType == null || panel.formType === mainFormType)
                  ? headline
                  : undefined;
              const text = perPanel ?? legacy;
              return text ? (
                <p className="mt-2 text-sm font-semibold text-brand">{text}</p>
              ) : null;
            })()}
            {clickable && <p className="mt-2 text-sm text-slate-500">View details →</p>}
          </>
        );

        return (
          clickable ? (
            <Link
              key={panel.formType}
              href={href}
              className="block rounded-xl border border-brand/20 bg-brand/5 p-5 shadow-sm transition hover:border-brand/40 hover:shadow-md"
            >
              {content}
            </Link>
          ) : (
            <div
              key={panel.formType}
              className="block rounded-xl border border-brand/20 bg-brand/5 p-5 shadow-sm"
            >
              {content}
            </div>
          )
        );
      })}

      {lensReport && lensReport.lenses.length > 0 && (
        <IndividualLensExplorer
          report={lensReport}
          panelResultId={panelResultId ?? result.id}
          initialLensCode={initialLensCode}
          integrated
        />
      )}
    </div>
  );
}
