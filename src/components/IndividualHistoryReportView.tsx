"use client";

import { Fragment, type ReactNode, useMemo, useState } from "react";
import Link from "next/link";
import type { ResultInterventions } from "@/lib/interventions";
import type { SupplementationWirePayload } from "@/lib/supplementationInterventionsCore";
import { ResultInterventionsSection } from "@/components/ResultInterventionsSection";
import { SupplementationInterventionsPanel } from "@/components/SupplementationInterventionsPanel";
import { RequestPlanButton } from "@/app/app/plan/RequestPlanButton";
import type { ScoreSeverity } from "@/lib/panelScore";
import { biomarkerRowClassName, severityColors, severityLabel } from "@/lib/panelScore";
import {
  canonicalMarkerCodeFromV1Label,
  foldThreeLevelFromFoldAndCode,
} from "@/lib/markerReferenceDistribution";

export type HistoryReportMarkerRow = {
  name: string;
  foldValue: number | null;
  referenceRange: string | null;
  focusLabel: string;
  description: string | null;
};

export type HistoryReportSignalRow = {
  text: string;
  focusLabel: string;
  /** Same report (optional lens deep link for unified patterns). */
  href?: string;
};

export type IndividualHistoryReportFullProps = {
  dateLabel: string;
  providerName: string | null;
  overallScore: number;
  overallSeverity: ScoreSeverity;
  hasLegacyMarkers: boolean;
  signalRows: HistoryReportSignalRow[];
  markerRows: HistoryReportMarkerRow[];
  interventions: ResultInterventions;
  /** Supplementation / IV education layer (migration 012); omit or null when not applicable. */
  supplementation?: SupplementationWirePayload | null;
  planHref: string;
  hasOptimizationPlan: boolean;
  panelResultId: string;
};

export type IndividualHistoryReportMarkersOnlyProps = {
  layout: "markersOnly";
  hasLegacyMarkers: boolean;
  markerRows: HistoryReportMarkerRow[];
  /** Parent supplies the disclosure; render table only (no nested &lt;details&gt;). */
  stripOuterDisclosure?: boolean;
  /** Hide the patient “What you can do” CTA (e.g. provider portal embed). */
  hidePatientInsightsCta?: boolean;
};

export type IndividualHistoryReportViewProps =
  | IndividualHistoryReportFullProps
  | IndividualHistoryReportMarkersOnlyProps;

function isMarkersOnlyLayout(
  p: IndividualHistoryReportViewProps
): p is IndividualHistoryReportMarkersOnlyProps {
  return "layout" in p && p.layout === "markersOnly";
}

function StaticSection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="section-heading">{title}</h2>
        {subtitle ? (
          <p className="mt-0.5 text-xs font-normal text-slate-500">{subtitle}</p>
        ) : null}
      </div>
      <div className="w-full min-w-0 px-4 pb-4 pt-3">{children}</div>
    </div>
  );
}

function MarkersSection({
  title,
  subtitle,
  defaultOpen,
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <summary className="accordion-dropdown-header flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <span className="section-heading-accordion">{title}</span>
          {subtitle ? (
            <p className="mt-0.5 text-xs font-normal text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        <span
          className="shrink-0 text-slate-400 transition-transform group-open:rotate-180"
          aria-hidden={true}
        >
          ▼
        </span>
      </summary>
      <div className="w-full min-w-0 border-t border-slate-100 px-4 pb-4 pt-3">{children}</div>
    </details>
  );
}

type ReportMarkersAccordionProps = {
  defaultOpen: boolean;
  hasLegacyMarkers: boolean;
  hasMarkers: boolean;
  sortedMarkerRows: HistoryReportMarkerRow[];
  onMarkerSort: (key: "name" | "foldValue" | "focusLabel") => void;
  sortIndicator: (key: "name" | "foldValue" | "focusLabel") => string;
  stripOuterDisclosure?: boolean;
};

function markersDisclosureWrap(
  stripOuterDisclosure: boolean | undefined,
  defaultOpen: boolean,
  title: string,
  subtitle: string,
  children: ReactNode
) {
  if (stripOuterDisclosure) {
    return <div className="w-full min-w-0">{children}</div>;
  }
  return (
    <MarkersSection title={title} subtitle={subtitle} defaultOpen={defaultOpen}>
      {children}
    </MarkersSection>
  );
}

function ReportMarkersAccordion({
  defaultOpen,
  hasLegacyMarkers,
  hasMarkers,
  sortedMarkerRows,
  onMarkerSort,
  sortIndicator,
  stripOuterDisclosure,
}: ReportMarkersAccordionProps) {
  const strip = stripOuterDisclosure;
  return (
    <>
      {hasLegacyMarkers ? (
        hasMarkers ? (
          markersDisclosureWrap(
            strip,
            defaultOpen,
            "Markers",
            "Biomarker fold values for this test, grouped by focus area.",
            <>
            <p className="mb-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="font-medium text-slate-700">Fold level (color):</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-sm bg-emerald-600" aria-hidden />
                Low (in range)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-sm bg-amber-500" aria-hidden />
                Med (mild elevation)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-sm bg-red-700 ring-1 ring-red-950/50" aria-hidden />
                High (elevated)
              </span>
            </p>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-left text-sm text-slate-700">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">
                      <button type="button" className="hover:text-slate-700" onClick={() => onMarkerSort("name")}>
                        Biomarker{sortIndicator("name")}
                      </button>
                    </th>
                    <th className="px-3 py-2">
                      <button
                        type="button"
                        className="hover:text-slate-700"
                        onClick={() => onMarkerSort("foldValue")}
                      >
                        Fold{sortIndicator("foldValue")}
                      </button>
                    </th>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2">
                      <button
                        type="button"
                        className="hover:text-slate-700"
                        onClick={() => onMarkerSort("focusLabel")}
                      >
                        Focus area{sortIndicator("focusLabel")}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedMarkerRows.map((m, i) => {
                    const level = foldThreeLevelFromFoldAndCode(
                      m.foldValue,
                      canonicalMarkerCodeFromV1Label(m.name)
                    );
                    const levelLabel =
                      level === "low" ? "Low" : level === "medium" ? "Med" : level === "high" ? "High" : "—";
                    const levelBadgeClass =
                      level === "high"
                        ? "text-[10px] font-semibold uppercase tracking-wide text-white drop-shadow-sm"
                        : "text-[10px] font-semibold uppercase tracking-wide text-slate-500";
                    return (
                      <Fragment key={`${m.name}-${i}`}>
                        <tr className={`border-t border-slate-100 ${biomarkerRowClassName(m.foldValue, m.name)}`}>
                          <td
                            className={`px-3 py-2 font-medium ${level === "high" ? "text-white" : "text-slate-900"}`}
                          >
                            <span className="mr-2">{m.name}</span>
                            {level ? <span className={levelBadgeClass}>{levelLabel}</span> : null}
                          </td>
                          <td
                            className={`px-3 py-2 tabular-nums ${level === "high" ? "text-red-50" : ""}`}
                          >
                            {m.foldValue != null ? String(m.foldValue) : "—"}
                          </td>
                          <td
                            className={`px-3 py-2 ${level === "high" ? "text-red-100" : "text-slate-600"}`}
                          >
                            {m.referenceRange || "—"}
                          </td>
                          <td
                            className={`px-3 py-2 ${level === "high" ? "text-red-100" : "text-slate-600"}`}
                          >
                            {m.focusLabel}
                          </td>
                        </tr>
                        {m.description?.trim() ? (
                          <tr className={`border-t border-slate-100/80 ${biomarkerRowClassName(m.foldValue, m.name)}`}>
                            <td
                              colSpan={4}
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
            </>
          )
        ) : (
          markersDisclosureWrap(
            strip,
            defaultOpen,
            "Markers",
            "Biomarker fold values for this test.",
            <p className="text-sm text-slate-600">
              No biomarker rows are recorded for this test yet. Ask your provider if you expected detailed values.
            </p>
          )
        )
      ) : (
        markersDisclosureWrap(
          strip,
          defaultOpen,
          "Markers",
          "No marker rows are available for this report.",
          <p className="text-sm text-slate-600">Ask your provider if you expected detailed marker values.</p>
        )
      )}
    </>
  );
}

export function IndividualHistoryReportView(props: IndividualHistoryReportViewProps) {
  const markerRows = props.markerRows;
  const hasLegacyMarkers = props.hasLegacyMarkers;

  const [markerSort, setMarkerSort] = useState<{
    key: "name" | "foldValue" | "focusLabel";
    direction: "asc" | "desc";
  }>({ key: "name", direction: "asc" });

  const sortedMarkerRows = useMemo(() => {
    const rows = [...markerRows];
    rows.sort((a, b) => {
      let base = 0;
      if (markerSort.key === "name") {
        base = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      } else if (markerSort.key === "focusLabel") {
        base = a.focusLabel.localeCompare(b.focusLabel, undefined, { sensitivity: "base" });
      } else {
        const av = a.foldValue;
        const bv = b.foldValue;
        if (av == null && bv == null) base = 0;
        else if (av == null) base = 1;
        else if (bv == null) base = -1;
        else base = av - bv;
      }
      return markerSort.direction === "asc" ? base : -base;
    });
    return rows;
  }, [markerRows, markerSort]);

  function onMarkerSort(key: "name" | "foldValue" | "focusLabel") {
    setMarkerSort((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === "asc" ? "desc" : "asc" };
      }
      return { key, direction: "asc" };
    });
  }

  function sortIndicator(key: "name" | "foldValue" | "focusLabel"): string {
    if (markerSort.key !== key) return "";
    return markerSort.direction === "asc" ? " ▲" : " ▼";
  }

  if (isMarkersOnlyLayout(props)) {
    const hasMarkers = markerRows.length > 0;
    return (
      <div className="w-full min-w-0 space-y-4">
        <ReportMarkersAccordion
          defaultOpen={!props.stripOuterDisclosure}
          stripOuterDisclosure={props.stripOuterDisclosure}
          hasLegacyMarkers={hasLegacyMarkers}
          hasMarkers={hasMarkers}
          sortedMarkerRows={sortedMarkerRows}
          onMarkerSort={onMarkerSort}
          sortIndicator={sortIndicator}
        />
        {!props.hidePatientInsightsCta ? (
          <Link
            href="/app/insights"
            className="inline-flex w-full items-center justify-center rounded-lg bg-neutral-950 px-4 py-3 text-sm font-medium text-white hover:bg-neutral-800"
          >
            What you can do
          </Link>
        ) : null}
      </div>
    );
  }

  const {
    dateLabel,
    providerName,
    overallScore,
    overallSeverity,
    signalRows,
    interventions,
    supplementation = null,
    planHref,
    hasOptimizationPlan,
    panelResultId,
  } = props;

  const hasSignals = signalRows.length > 0;
  const hasMarkers = markerRows.length > 0;

  return (
    <div className="w-full min-w-0 space-y-4">
      <StaticSection
        title="Overall score"
        subtitle="Single integrated score for this test date (all markers combined)."
      >
        <div className="w-full min-w-0">
          <div className="flex w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Integrated score</p>
              <p className="mt-1 text-4xl font-bold tabular-nums text-slate-900">{overallScore}</p>
            </div>
            <span
              className={`inline-flex w-fit shrink-0 rounded-full border px-3 py-1 text-sm font-medium ${severityColors[overallSeverity]}`}
            >
              {severityLabel(overallSeverity)}
            </span>
          </div>
          <div className="mt-4 w-full">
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
                  left: `${Math.min(98, Math.max(2, overallScore))}%`,
                  transform: "translate(-50%, -50%)",
                }}
                aria-hidden
              />
            </div>
            <div className="mt-1 flex w-full justify-between text-xs text-slate-500">
              <span>Low</span>
              <span>High</span>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Test date: {dateLabel}
            {providerName ? ` · ${providerName}` : ""}
          </p>
        </div>
      </StaticSection>

      <ReportMarkersAccordion
        defaultOpen={false}
        hasLegacyMarkers={hasLegacyMarkers}
        hasMarkers={hasMarkers}
        sortedMarkerRows={sortedMarkerRows}
        onMarkerSort={onMarkerSort}
        sortIndicator={sortIndicator}
      />

      {hasSignals ? (
        <StaticSection
          title="Signals"
          subtitle="Each line is a signal pattern that applied to this test (or educational guidance if no patterns fired)."
        >
          <ul className="space-y-3">
            {signalRows.map((row, i) => {
              const inner = (
                <>
                  <p className="text-sm font-semibold text-slate-900">{row.text}</p>
                  <p className="mt-1 text-xs text-slate-500">{row.focusLabel}</p>
                </>
              );
              return (
                <li
                  key={`${row.text}-${row.focusLabel}-${i}`}
                  className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-3"
                >
                  {row.href ? (
                    <Link
                      href={row.href}
                      className="-m-1 block rounded-md p-1 outline-none ring-offset-2 hover:bg-slate-100/90 focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      {inner}
                    </Link>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        </StaticSection>
      ) : null}

      {supplementation && supplementation.elevatedMarkers.length > 0 ? (
        <StaticSection
          title="Supplementation & IV therapy"
          subtitle="Educational compound references for above-reference markers — not medical advice."
        >
          {!supplementation.hasData ? (
            <p className="text-sm text-slate-600">
              We don't have educational supplement or IV therapy references in the app for these markers yet. You
              can check back after future updates, or ask your provider what might be worth discussing for your
              results.
            </p>
          ) : (
            <SupplementationInterventionsPanel payload={supplementation} variant="full" />
          )}
        </StaticSection>
      ) : null}

      <StaticSection
        title="What this may mean for you"
        subtitle="Educational suggestions based on your score band — not medical advice."
      >
        <ResultInterventionsSection hideTitle areasHeadingLevel="h3" data={interventions} />
      </StaticSection>

      <StaticSection
        title="Provider guidance"
        subtitle="Optimization plan notes from your care team, if published."
      >
        {hasOptimizationPlan ? (
          <>
            <p className="text-sm text-slate-600">
              Educational notes for this report may be available from your provider.
            </p>
            <Link
              href={planHref}
              className="mt-4 inline-flex items-center justify-center rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
            >
              Open Plan
            </Link>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600">
              Ask your provider to interpret your results and build an intervention plan.
            </p>
            <div className="mt-4">
              <RequestPlanButton
                panelResultId={panelResultId}
                className="inline-flex w-full items-center justify-center rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60 sm:w-auto"
              />
            </div>
          </>
        )}
      </StaticSection>

      <div className="flex flex-wrap gap-3 pt-2">
        <Link
          href="/app"
          className="rounded-lg bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Dashboard
        </Link>
        <Link
          href="/app/trends"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Track progress
        </Link>
        <Link
          href="/app/history"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          All history
        </Link>
      </div>
    </div>
  );
}
