"use client";

import { Fragment } from "react";
import type { PanelResultView } from "@/lib/data";
import { biomarkerRowClassName } from "@/lib/panelScore";
import {
  canonicalMarkerCodeFromV1Label,
  foldThreeLevelFromFoldAndCode,
} from "@/lib/markerReferenceDistribution";

export function IndividualPanelResults({ result }: { result: PanelResultView }) {
  const unifiedMarkers = result.panels.flatMap((panel) => panel.markers);

  const formatDate = (d: string | null) => (d ? new Date(d).toLocaleDateString() : "—");

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {/* Left: report metadata */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Report information</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-slate-500">Report date</dt>
              <dd className="font-medium text-slate-900">{formatDate(result.report_date)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Accession number</dt>
              <dd className="font-medium text-slate-900">{result.accession_number || "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Sample type</dt>
              <dd className="font-medium text-slate-900">{result.sample_type || "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Test performed</dt>
              <dd className="font-medium text-slate-900">{result.test_performed || "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Methodology</dt>
              <dd className="font-medium text-slate-900">{result.methodology || "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Provider</dt>
              <dd className="font-medium text-slate-900">{result.provider_name || "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Report published by</dt>
              <dd className="font-medium text-slate-900">{result.report_published_by || "—"}</dd>
            </div>
            {result.comments && (
              <div>
                <dt className="text-slate-500">Comments</dt>
                <dd className="mt-0.5 text-slate-700">{result.comments}</dd>
              </div>
            )}
            {result.notes && (
              <div>
                <dt className="text-slate-500">Notes</dt>
                <dd className="mt-0.5 text-slate-700">{result.notes}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Right: blood test results */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-800">Blood test results</h2>
          <p className="text-xs text-slate-600">
            Biomarker fold values and reference ranges from your integrated marker panel. Row color reflects fold level
            (low / med / high).
          </p>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="bg-neutral-950 px-4 py-2.5 text-left text-sm font-semibold text-white">Marker values</div>
            <div className="border-t border-slate-200">
              <table className="min-w-full text-left text-sm text-slate-700">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Biomarker</th>
                    <th className="px-3 py-2 font-semibold">Fold</th>
                    <th className="px-3 py-2 font-semibold">Reference range</th>
                  </tr>
                </thead>
                <tbody>
                  {unifiedMarkers.map((m, i) => {
                    const level = foldThreeLevelFromFoldAndCode(
                      m.foldValue,
                      canonicalMarkerCodeFromV1Label(m.name)
                    );
                    const levelLabel =
                      level === "low" ? "Low" : level === "medium" ? "Med" : level === "high" ? "High" : null;
                    const levelBadgeClass =
                      level === "high"
                        ? "text-[10px] font-semibold uppercase tracking-wide text-white drop-shadow-sm"
                        : "text-[10px] font-semibold uppercase tracking-wide text-slate-500";
                    return (
                    <Fragment key={`${m.id}-${i}`}>
                      <tr className={`border-t border-slate-100 ${biomarkerRowClassName(m.foldValue, m.name)}`}>
                        <td
                          className={`px-3 py-2 font-medium ${level === "high" ? "text-white" : "text-slate-900"}`}
                        >
                          <span className="mr-2">{m.name}</span>
                          {levelLabel ? <span className={levelBadgeClass}>{levelLabel}</span> : null}
                        </td>
                        <td className={`px-3 py-2 ${level === "high" ? "text-red-50" : ""}`}>
                          {m.foldValue != null ? String(m.foldValue) : "—"}
                        </td>
                        <td className={`px-3 py-2 ${level === "high" ? "text-red-100" : "text-slate-600"}`}>
                          {m.referenceRange || "—"}
                        </td>
                      </tr>
                      {m.description?.trim() ? (
                        <tr className={`border-t border-slate-100/80 ${biomarkerRowClassName(m.foldValue, m.name)}`}>
                          <td
                            colSpan={3}
                            className={`px-3 pb-3 pt-1 text-sm leading-relaxed ${
                              level === "high" ? "text-red-50" : "text-slate-800"
                            }`}
                          >
                            <span
                              className={`text-xs font-medium uppercase tracking-wide ${
                                level === "high" ? "text-red-200" : "text-slate-600"
                              }`}
                            >
                              Description{" "}
                            </span>
                            {m.description.trim()}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
