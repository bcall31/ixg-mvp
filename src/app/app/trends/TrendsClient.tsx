"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { PanelResultView } from "@/lib/data";
import { panelScoreFromMarkers, severityFromScore, severityLabel } from "@/lib/panelScore";

const PANEL_ORDER = [
  { formType: 2, title: "TAI Score", subtitle: "Total Inflammatory Activity" },
  { formType: 3, title: "WLR Score", subtitle: "Metabolic Efficiency" },
  { formType: 1, title: "APX Score", subtitle: "Oxidative Stress Response" },
];

function formatTrendDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function buildSeries(
  history: PanelResultView[],
  formType: number
): { date: string; score: number; fullDate: string }[] {
  return history
    .map((r) => {
      const panel = r.panels.find((p) => p.formType === formType);
      if (!panel) return null;
      const date = r.report_date || r.created_at;
      const score = panelScoreFromMarkers(panel.markers);
      return {
        date: formatTrendDate(date),
        fullDate: date,
        score,
      };
    })
    .filter((x): x is { date: string; score: number; fullDate: string } => x != null);
}

function summarySentence(
  series: { date: string; score: number }[],
  formType: number
): string {
  if (series.length === 0) return "No data yet.";
  if (series.length === 1) {
    const s = series[0];
    const sev = severityFromScore(s.score);
    return `Single reading: ${s.score} (${severityLabel(sev)}).`;
  }
  const first = series[0].score;
  const last = series[series.length - 1].score;
  const diff = last - first;
  const range = [Math.min(...series.map((p) => p.score)), Math.max(...series.map((p) => p.score))];
  if (Math.abs(diff) <= 5) {
    return `Stable: ${range[0]}–${range[1]} range over ${series.length} tests.`;
  }
  if (diff > 0) {
    return `Increased: ${first} → ${last} over ${series.length} tests.`;
  }
  return `Improved: ${first} → ${last} over ${series.length} tests.`;
}

export function TrendsClient({
  history,
  ctaRetestUrl,
}: {
  history: PanelResultView[];
  ctaRetestUrl?: string;
}) {
  const [openIndex, setOpenIndex] = useState(0);

  const panelsWithData = useMemo(() => {
    return PANEL_ORDER.map((config) => {
      const series = buildSeries(history, config.formType);
      const summary = summarySentence(series, config.formType);
      return { ...config, series, summary };
    }).filter((p) => p.series.length > 0);
  }, [history]);

  if (panelsWithData.length === 0) {
    return (
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-slate-600">Trends will appear here once you have multiple results.</p>
        <p className="mt-2 text-sm text-slate-500">
          Complete another panel to compare over time.
        </p>
        <Link href="/app" className="mt-4 inline-block text-sm font-medium text-brand hover:underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-2">
      {panelsWithData.map((panel, index) => {
        const isOpen = openIndex === index;
        const hasChart = panel.series.length >= 1;
        return (
          <div
            key={panel.formType}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? -1 : index)}
              className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50"
            >
              <div>
                <span className="font-semibold text-slate-900">{panel.title}</span>
                <p className="mt-0.5 text-sm text-slate-600">{panel.summary}</p>
              </div>
              <span
                className={`ml-2 shrink-0 text-lg text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                aria-hidden
              >
                ▼
              </span>
            </button>
            {isOpen && hasChart && (
              <div className="border-t border-slate-100 px-4 pb-4 pt-2">
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={panel.series}
                      margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        width={28}
                      />
                      <Tooltip
                        formatter={(value: number) => [value, "Score"]}
                        labelFormatter={(_, payload) =>
                          payload?.[0]?.payload?.fullDate
                            ? formatTrendDate(payload[0].payload.fullDate)
                            : ""
                        }
                        contentStyle={{ fontSize: 12 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="var(--brand-primary, #2563eb)"
                        strokeWidth={2}
                        dot={{ r: 4, fill: "var(--brand-primary, #2563eb)" }}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <p className="mt-6 text-center text-sm text-slate-500">
        Your inflammatory activity and other scores over time. Retest periodically to see trends.
      </p>

      <Link
        href={ctaRetestUrl ?? "/app"}
        className="mt-6 block w-full rounded-xl bg-brand py-3 text-center font-medium text-white hover:opacity-90"
      >
        Schedule Retest Reminder
      </Link>
    </div>
  );
}
