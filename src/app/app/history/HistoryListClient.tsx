"use client";

import { useState } from "react";
import Link from "next/link";
import type { PanelResultView } from "@/lib/data";
import { panelScoreFromMarkers, severityFromScore, severityLabel, severityColors } from "@/lib/panelScore";

const PANEL_LABELS: Record<number, string> = {
  1: "APX",
  2: "TAI",
  3: "WLR",
};

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function HistoryListClient({ history }: { history: PanelResultView[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  // Newest first
  const list = [...history].reverse();

  return (
    <div className="mt-6 space-y-2">
      {list.map((result) => {
        const dateLabel = formatDate(result.report_date) || formatDate(result.created_at);
        const testNames = result.panels
          .map((p) => PANEL_LABELS[p.formType] ?? p.formName)
          .filter(Boolean);
        const testsLabel = testNames.length ? testNames.join(", ") : "Panel";
        const isOpen = openId === result.id;

        return (
          <div
            key={result.id}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <button
              type="button"
              onClick={() => setOpenId(isOpen ? null : result.id)}
              className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50"
            >
              <div className="min-w-0">
                <span className="font-medium text-slate-900">{dateLabel}</span>
                <span className="mx-2 text-slate-400">·</span>
                <span className="text-slate-600">{testsLabel}</span>
              </div>
              <span
                className={`ml-2 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                aria-hidden
              >
                ▼
              </span>
            </button>
            {isOpen && (
              <div className="border-t border-slate-100 px-4 pb-4 pt-2">
                <div className="mb-3 flex flex-wrap gap-2">
                  {result.panels.map((panel) => {
                    const score = panelScoreFromMarkers(panel.markers);
                    const severity = severityFromScore(score);
                    const label = PANEL_LABELS[panel.formType] ?? panel.formName;
                    return (
                      <span
                        key={panel.formType}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium ${severityColors[severity]}`}
                      >
                        {label}: {score} ({severityLabel(severity)})
                      </span>
                    );
                  })}
                </div>
                <Link
                  href={`/app/history/${result.id}`}
                  className="inline-block rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                >
                  View full report
                </Link>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
