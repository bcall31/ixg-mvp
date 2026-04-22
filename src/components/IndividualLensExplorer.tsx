"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { UnifiedV2LensReport, UnifiedV2PatternRow } from "@/lib/unifiedInflammation";
import { LensScoreBars } from "@/components/LensScoreBars";
import {
  AthleticLensContextPanel,
  isAthleticLensDetailJson,
} from "@/components/AthleticLensContextPanel";

function formatBandId(bandId: string): string {
  return bandId.replace(/_/g, " ");
}

function patternVisibleForLens(p: UnifiedV2PatternRow, lensCode: string): boolean {
  if (p.scope_type === "cross_lens") return true;
  const logic = p.trigger_logic as { scope_ids?: string[] } | null;
  if (p.scope_type === "lens") {
    return Array.isArray(logic?.scope_ids) && logic.scope_ids.includes(lensCode);
  }
  if (p.scope_type === "domain") return true;
  return false;
}

function stripMdLight(s: string): string {
  return s.replace(/\*\*/g, "").replace(/#{1,6}\s?/g, "").trim();
}

/**
 * Lens selection via horizontal comparison bars; domains and patterns follow selected lens.
 */
export function IndividualLensExplorer({
  report,
  panelResultId,
  initialLensCode,
  integrated = true,
  showTitle = true,
  syncLensToUrl = true,
}: {
  report: UnifiedV2LensReport;
  /** Required for athletic lens training context + `detail_json` refresh. */
  panelResultId?: string | null;
  initialLensCode?: string | null;
  integrated?: boolean;
  showTitle?: boolean;
  /** When false, lens selection stays in component state (e.g. dashboard); no `?lens=` URL updates. */
  syncLensToUrl?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const firstLens = report.lenses[0]?.lens_code ?? "";
  const resolvedInitial =
    initialLensCode && report.lenses.some((l) => l.lens_code === initialLensCode)
      ? initialLensCode
      : firstLens;

  const [selected, setSelected] = useState(resolvedInitial);

  useEffect(() => {
    setSelected(resolvedInitial);
  }, [resolvedInitial]);

  const active = report.lenses.find((l) => l.lens_code === selected) ?? report.lenses[0];

  const domains = useMemo(() => {
    if (!active) return [];
    return active.included_domain_codes
      .map((code) => report.domainsByCode[code])
      .filter(Boolean);
  }, [active, report.domainsByCode]);

  const patterns = useMemo(() => {
    if (!active) return [];
    return report.patterns.filter((p) => patternVisibleForLens(p, active.lens_code));
  }, [active, report.patterns]);

  function selectLens(code: string) {
    setSelected(code);
    if (!syncLensToUrl) return;
    const params = new URLSearchParams();
    params.set("lens", code);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  if (report.lenses.length === 0) {
    return null;
  }

  const shell = integrated
    ? "mt-4 border-t border-slate-200/80 pt-4"
    : "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";

  const barLenses = report.lenses.map((l) => ({
    lens_code: l.lens_code,
    label: l.label,
    score: l.score,
    band_id: l.band_id,
  }));

  return (
    <div className={shell}>
      {showTitle ? (
        <>
          <p className="text-sm font-semibold text-slate-800">How we read your inflammation</p>
          <p className="mt-1 text-xs text-slate-500">
            Same lab data as above—compare lenses below, then read domains for the selected view (education
            only).
          </p>
        </>
      ) : null}

      <div className={showTitle ? "mt-4" : ""}>
        <LensScoreBars
          title="Lens comparison"
          lenses={barLenses}
          selectedCode={selected}
          onSelectCode={selectLens}
        />
      </div>

      {active && (
        <div className="mt-6 space-y-4">
          {active.lens_code === "athletic_performance" && panelResultId ? (
            <AthleticLensContextPanel
              panelResultId={panelResultId}
              detail={
                active.detail_json && isAthleticLensDetailJson(active.detail_json)
                  ? active.detail_json
                  : null
              }
              compactFallback={{
                score: active.score,
                bandLabel: formatBandId(active.band_id),
                summaryPlain: active.summary_plain,
              }}
            />
          ) : (
            <div className="rounded-lg border border-slate-100 bg-slate-50/90 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">This focus</p>
              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-bold text-slate-900">{active.score}</span>
                <span className="text-sm text-slate-600">{formatBandId(active.band_id)}</span>
              </div>
              {active.description_md ? (
                <p className="mt-3 text-sm leading-relaxed text-slate-700">
                  {stripMdLight(active.description_md)}
                </p>
              ) : null}
              <p className="mt-3 text-sm text-slate-700">{active.summary_plain}</p>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Domains in this focus
            </h3>
            {domains.length > 0 ? (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {domains.map((d) => (
                  <li
                    key={d.domain_code}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-3 shadow-sm"
                  >
                    <p className="text-sm font-medium text-slate-900">{d.label}</p>
                    <p className="mt-1 text-2xl font-semibold text-slate-800">{d.score}</p>
                    <p className="text-xs text-slate-500">{formatBandId(d.band_id)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                No domain breakdown is linked to this lens for this report.
              </p>
            )}
          </div>

          {patterns.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Signal patterns (this lens)
              </h3>
              <ul className="mt-2 space-y-2">
                {patterns.map((p) => (
                  <li
                    key={p.pattern_code}
                    className="rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2 text-sm text-slate-800"
                  >
                    <span className="font-medium">{p.pattern_name}</span>
                    <span className="text-slate-600"> — {p.summary_plain}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
