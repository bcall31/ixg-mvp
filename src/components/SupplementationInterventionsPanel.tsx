"use client";

import { useMemo, useState, useTransition } from "react";
import type {
  EvidenceGrade,
  InterventionFiltersState,
  RankedCompoundRecommendation,
  SupplementationWirePayload,
  SupplementationWireRow,
} from "@/lib/supplementationInterventionsCore";
import {
  buildRankedCompoundRecommendations,
  filterSupplementationRows,
} from "@/lib/supplementationInterventionsCore";

function EvidenceBadge({ grade }: { grade: EvidenceGrade }) {
  const styles: Record<EvidenceGrade, string> = {
    strong: "bg-emerald-100 text-emerald-900 border-emerald-200",
    moderate: "bg-amber-50 text-amber-900 border-amber-200",
    emerging: "bg-violet-50 text-violet-900 border-violet-200",
    weak: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${styles[grade]}`}>
      {grade}
    </span>
  );
}

function RankedRow({
  item,
  rank,
  subtle,
}: {
  item: RankedCompoundRecommendation;
  rank: number;
  subtle?: boolean;
}) {
  return (
    <li
      className={`flex flex-wrap items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
        subtle ? "border-slate-100 bg-white" : "border-slate-200 bg-slate-50/80"
      }`}
    >
      <div className="min-w-0">
        <span className="font-medium text-slate-900">
          {rank}. {item.label}
        </span>
        <span className="ml-2 text-xs text-slate-500">
          {item.modality === "oral" ? "Oral" : "IV"} · markers: {item.marker_codes.join(", ")}
        </span>
      </div>
      <EvidenceBadge grade={item.evidence_grade} />
    </li>
  );
}

export function SupplementationInterventionsPanel({
  payload,
  variant = "full",
}: {
  payload: SupplementationWirePayload;
  variant?: "full" | "compact";
}) {
  const [filters, setFilters] = useState<InterventionFiltersState>(payload.filters);
  const [isPending, startTransition] = useTransition();

  const maxN = payload.displayRules.max_top_recommendations;

  const visibleRows = useMemo(
    () =>
      filterSupplementationRows(
        payload.rows,
        filters,
        payload.displayRules.default_visible_evidence_grades,
        payload.displayRules.optional_evidence_grades
      ),
    [payload, filters]
  );

  const elevatedByMarker = useMemo(() => {
    const m = new Map<string, 0 | 1 | 2 | 3>();
    for (const e of payload.elevatedMarkers) {
      m.set(e.marker_code, e.severity_points);
    }
    return m;
  }, [payload.elevatedMarkers]);

  const rankedAll = useMemo(
    () => buildRankedCompoundRecommendations(visibleRows, elevatedByMarker),
    [visibleRows, elevatedByMarker]
  );

  const topRecommendations = useMemo(() => rankedAll.slice(0, maxN), [rankedAll, maxN]);
  const restRanked = useMemo(() => rankedAll.slice(maxN), [rankedAll, maxN]);

  const markerCardRows = useMemo(() => {
    const byMarker = new Map<string, SupplementationWireRow[]>();
    for (const r of visibleRows) {
      if (!r.supports_marker_card) continue;
      const list = byMarker.get(r.marker_code) ?? [];
      list.push(r);
      byMarker.set(r.marker_code, list);
    }
    for (const [, list] of byMarker) {
      list.sort((a, b) => b.rank_weight - a.rank_weight || a.compound_code.localeCompare(b.compound_code));
    }
    return byMarker;
  }, [visibleRows]);

  const hasBiomarkerDetail = variant === "full" && payload.elevatedMarkers.length > 0;
  const showMoreSection =
    restRanked.length > 0 || hasBiomarkerDetail || (variant === "compact" && payload.elevatedMarkers.length > 0);

  function persistFilters(next: InterventionFiltersState) {
    setFilters(next);
    startTransition(async () => {
      try {
        await fetch("/api/individual/intervention-filters", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
      } catch {
        /* non-fatal */
      }
    });
  }

  if (!payload.hasData) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-slate-600">
          Educational references only — not medical advice, no dosing. Discuss any oral supplement or IV therapy with
          a licensed clinician before use.
        </p>
        {isPending ? <span className="shrink-0 text-xs text-slate-400">Saving…</span> : null}
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Filters</p>
        <div className="mt-2 flex flex-wrap gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="rounded border-slate-300"
              checked={filters.oral_supplementation}
              onChange={(e) =>
                persistFilters({ ...filters, oral_supplementation: e.target.checked })
              }
            />
            Oral supplementation
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="rounded border-slate-300"
              checked={filters.iv_therapy}
              onChange={(e) => persistFilters({ ...filters, iv_therapy: e.target.checked })}
            />
            IV therapy
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="rounded border-slate-300"
              checked={filters.include_emerging}
              onChange={(e) =>
                persistFilters({ ...filters, include_emerging: e.target.checked })
              }
            />
            Show emerging / weak evidence
          </label>
        </div>
      </div>

      {topRecommendations.length > 0 ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Top {topRecommendations.length} across elevated markers
          </p>
          <ol className="mt-2 list-none space-y-2">
            {topRecommendations.map((t, i) => (
              <RankedRow key={t.compound_code} item={t} rank={i + 1} />
            ))}
          </ol>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          No compound references match the current modality and evidence filters. Try enabling IV therapy or emerging
          evidence (still educational only).
        </p>
      )}

      {showMoreSection ? (
        <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50">
            <span>
              {restRanked.length > 0 && hasBiomarkerDetail
                ? `More ranked compounds (${restRanked.length}) & biomarker detail`
                : restRanked.length > 0
                  ? `More ranked compounds (${restRanked.length})`
                  : variant === "compact"
                    ? "Markers & notes"
                    : "Biomarker detail"}
            </span>
            <span className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
              ▼
            </span>
          </summary>
          <div className="space-y-4 border-t border-slate-100 px-4 pb-4 pt-3">
            {restRanked.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Other ranked compounds
                </p>
                <ol className="mt-2 list-none space-y-2">
                  {restRanked.map((t, i) => (
                    <RankedRow key={t.compound_code} item={t} rank={maxN + i + 1} subtle />
                  ))}
                </ol>
              </div>
            ) : null}

            {hasBiomarkerDetail ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">By biomarker</p>
                <div className="mt-2 space-y-3">
                  {payload.elevatedMarkers.map((em) => {
                    const list = markerCardRows.get(em.marker_code) ?? [];
                    if (list.length === 0) {
                      return (
                        <div key={em.marker_code} className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-sm">
                          <span className="font-medium text-slate-900">{em.marker_code}</span>
                          <span className="ml-2 text-xs text-slate-500">fold {em.fold_value}</span>
                          <p className="mt-1 text-xs text-slate-500">
                            No mapped compounds for this marker in the library yet.
                          </p>
                        </div>
                      );
                    }
                    return (
                      <div key={em.marker_code} className="rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-sm font-semibold text-slate-900">{em.marker_code}</span>
                          <span className="text-xs text-slate-500">fold {em.fold_value}</span>
                        </div>
                        <ul className="mt-2 space-y-2">
                          {list.map((r) => (
                            <li key={`${r.compound_code}-${r.modality}`} className="text-sm text-slate-700">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-slate-800">{r.label}</span>
                                <EvidenceBadge grade={r.evidence_grade} />
                                <span className="text-[11px] uppercase text-slate-400">{r.modality}</span>
                              </div>
                              {r.mechanism_clinical_basis ? (
                                <p className="mt-0.5 text-xs leading-snug text-slate-600">{r.mechanism_clinical_basis}</p>
                              ) : r.mechanism_summary ? (
                                <p className="mt-0.5 text-xs leading-snug text-slate-600">{r.mechanism_summary}</p>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : variant === "compact" && payload.elevatedMarkers.length > 0 ? (
              <p className="text-xs text-slate-600">
                Elevated markers on this panel:{" "}
                {payload.elevatedMarkers.map((e) => `${e.marker_code} (${e.fold_value})`).join(", ")}. Open the full
                report for per-marker compound lists.
              </p>
            ) : null}
          </div>
        </details>
      ) : null}
    </div>
  );
}
