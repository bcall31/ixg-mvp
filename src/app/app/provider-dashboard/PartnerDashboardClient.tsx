"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WellnessInterventionSettingsSection } from "./WellnessInterventionSettingsSection";

interface Stats {
  partnerName: string;
  totalIndividuals: number;
  activeIndividuals: number;
  readyResults: number;
  avgTestsPerIndividual: number;
  retestRate: number;
  last30DayViews: number;
}

interface TrendPoint {
  month: string;
  ready: number;
  retests: number;
}

export function PartnerDashboardClient({
  stats,
  trend,
  wellnessInterventionInitialSelectedIds,
}: {
  stats: Stats;
  trend: TrendPoint[];
  wellnessInterventionInitialSelectedIds: string[];
}) {
  return (
    <div className="mt-6 space-y-6">
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Active individuals</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{stats.activeIndividuals}</p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.totalIndividuals} total in your program
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Panels with results</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{stats.readyResults}</p>
          <p className="mt-1 text-xs text-slate-500">
            Avg {stats.avgTestsPerIndividual.toFixed(1)} tests / individual
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Retest engagement</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {(stats.retestRate * 100).toFixed(0)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Individuals who have completed at least 2 panels
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-brand/30 bg-white p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-slate-900">Recent program activity</p>
            <p className="text-xs text-slate-500">
              Panels marked ready and repeat tests over the last 4 months.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Last 30 days: {stats.last30DayViews} dashboard views
          </span>
        </div>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                cursor={{ fill: "rgba(148, 163, 184, 0.15)" }}
                contentStyle={{ fontSize: 12 }}
              />
              <Bar dataKey="ready" name="Panels ready" fill="#2563eb" radius={[4, 4, 0, 0]} />
              <Bar dataKey="retests" name="Retests" fill="#0d9488" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-xl border border-brand/30 bg-white p-4">
        <p className="text-sm font-medium text-slate-900">How to use this dashboard</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600">
          <li>Watch for rising retest engagement after you roll out new programs or campaigns.</li>
          <li>Use active individual count to understand how many people are currently engaged.</li>
          <li>Use panels-ready trends to plan staffing for results review or consults.</li>
        </ul>
      </section>

      <WellnessInterventionSettingsSection initialSelectedIds={wellnessInterventionInitialSelectedIds} />
    </div>
  );
}

