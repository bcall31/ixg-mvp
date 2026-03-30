"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ProviderOptimizationInboxRow } from "@/lib/optimizationPlans";

function rowMatchesQuery(row: ProviderOptimizationInboxRow, raw: string): boolean {
  const q = raw.trim().toLowerCase();
  if (!q) return true;
  const hay = [row.title ?? "", row.individualName ?? "", row.snippet, row.dayLabel]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

export function OptimizationPlansInboxClient({ rows }: { rows: ProviderOptimizationInboxRow[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => rows.filter((r) => rowMatchesQuery(r, query)), [rows, query]);

  if (rows.length === 0) {
    return (
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">
        <p>No optimization plans yet.</p>
        <p className="mt-2 text-sm">
          When you publish a plan from an individual&apos;s panel, it will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <label htmlFor="optimization-plans-search" className="sr-only">
        Search optimization plans
      </label>
      <input
        id="optimization-plans-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by title, individual, or content…"
        autoComplete="off"
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
      />

      {filtered.length === 0 ? (
        <p className="mt-6 text-center text-sm text-slate-600">
          No plans match &quot;{query.trim()}&quot;. Try a different search.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.map((row) => {
            const headline = row.title?.trim() || "Untitled plan";
            return (
              <li key={row.planId}>
                <Link
                  href={`/app/optimization-reports/${row.panelResultId}`}
                  className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:bg-slate-50/80"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold text-slate-900">{headline}</span>
                    <span className="text-xs text-slate-500">{row.dayLabel}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{row.individualName ?? "Individual"}</p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{row.snippet}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
