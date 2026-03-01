"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { CanonicalResult } from "@/lib/types";

/** Mock trend: prior test + current. In production this would come from API. */
function buildTrendData(result: CanonicalResult) {
  const scores = result.scores;
  const currentDate = result.test.collection_date;
  const priorDate = result.delta_summary?.prior_collection_date ?? "2025-11-01";

  const prior: Record<string, number> = {};
  scores.forEach((s) => {
    const priorVal = s.value - (s.delta_vs_prior ?? 0);
    prior[s.label] = Math.max(0, Math.min(100, priorVal));
  });
  const current: Record<string, number> = {};
  scores.forEach((s) => {
    current[s.label] = s.value;
  });

  return [
    { date: priorDate, ...prior },
    { date: currentDate, ...current },
  ];
}

export function TrendChart({
  result,
  className = "",
}: {
  result: CanonicalResult;
  className?: string;
}) {
  const data = buildTrendData(result);
  const colors = ["#2563eb", "#0d9488", "#ca8a04", "#c2410c"];

  return (
    <div className={`h-64 rounded-xl border border-slate-200 bg-white p-4 ${className}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={28} />
          <Tooltip
            formatter={(value: number) => [value, "Score"]}
            labelFormatter={(label) => `Date: ${label}`}
          />
          <Legend />
          {result.scores.map((s, i) => (
            <Line
              key={s.id}
              type="monotone"
              dataKey={s.label}
              stroke={colors[i % colors.length]}
              strokeWidth={2}
              dot={{ r: 4 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
