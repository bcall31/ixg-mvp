"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Chart as ChartJS,
  LineElement,
  CategoryScale,
  LinearScale,
  PointElement,
  Tooltip as ChartTooltip,
  Legend,
  Filler,
} from "chart.js";
import type { PanelResultView } from "@/lib/data";
import { aggregateScoreFromPanels, severityFromScore, severityLabel } from "@/lib/panelScore";

const LineChartJs = dynamic(
  () => import("react-chartjs-2").then((m) => m.Line as any),
  { ssr: false }
) as unknown as React.ComponentType<any>;

ChartJS.register(
  LineElement,
  CategoryScale,
  LinearScale,
  PointElement,
  ChartTooltip,
  Legend,
  Filler
);

function formatTrendDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function buildSeries(history: PanelResultView[]): { date: string; score: number; fullDate: string }[] {
  return history
    .map((r) => {
      if (!r.panels.length) return null;
      const date = r.report_date || r.created_at;
      const score = aggregateScoreFromPanels(r.panels);
      return {
        date: formatTrendDate(date),
        fullDate: date,
        score,
      };
    })
    .filter((x): x is { date: string; score: number; fullDate: string } => x != null);
}

function summarySentence(series: { date: string; score: number }[]): string {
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
  const [open, setOpen] = useState(true);
  const series = useMemo(() => buildSeries(history), [history]);
  const summary = useMemo(() => summarySentence(series), [series]);
  const hasAnyData = series.length > 0;

  if (!hasAnyData) {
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
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50"
        >
          <div>
            <span className="font-semibold text-slate-900">Overall score trend</span>
            <p className="mt-0.5 text-sm text-slate-600">{summary}</p>
          </div>
          <span
            className={`ml-2 shrink-0 text-lg text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          >
            ▼
          </span>
        </button>
        {open && (
          <div className="border-t border-slate-100 px-4 pb-4 pt-2">
            <div className="h-48">
              <LineChartJs
                data={{
                  labels: series.map((p) => p.date),
                  datasets: [
                    {
                      label: "Overall score",
                      data: series.map((p) => p.score),
                      borderColor: "rgba(37, 99, 235, 1)",
                      backgroundColor: "rgba(37, 99, 235, 0.15)",
                      fill: true,
                      tension: 0.35,
                      pointRadius: 4,
                      pointHoverRadius: 5,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  animation: {
                    duration: 700,
                    easing: "easeOutQuart",
                  },
                  scales: {
                    x: {
                      grid: {
                        display: false,
                      },
                      ticks: {
                        font: { size: 11 },
                      },
                    },
                    y: {
                      min: -5,
                      max: 100,
                      grid: {
                        color: "#e2e8f0",
                      },
                      ticks: {
                        font: { size: 11 },
                        stepSize: 25,
                        callback: (value: any) => (value < 0 ? "" : value),
                      },
                    },
                  },
                  plugins: {
                    legend: {
                      display: false,
                    },
                    tooltip: {
                      callbacks: {
                        label: (ctx: any) => `Score: ${ctx.parsed.y}`,
                        title: (items: any[]) => {
                          const fullDate = series[items[0].dataIndex]?.fullDate;
                          return fullDate ? formatTrendDate(fullDate) : items[0].label ?? "";
                        },
                      },
                    },
                  },
                }}
              />
            </div>
          </div>
        )}
      </div>

      <p className="mt-6 text-center text-sm text-slate-500">
        Your integrated biomarker score over time. Retest periodically to track trend direction.
      </p>

      <Link
        href={ctaRetestUrl ?? "/app"}
        className="mt-6 block w-full rounded-xl bg-neutral-950 py-3 text-center font-medium text-white hover:bg-neutral-800"
      >
        Schedule Retest
      </Link>
    </div>
  );
}
