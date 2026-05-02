"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DEFAULT_ATHLETIC_CONTEXT,
  type AthleticContext,
  type AthleticLensDetailJson,
} from "@/lib/athleticPerformanceLens";

function recoveryLabel(s: AthleticLensDetailJson["recoveryState"]): string {
  switch (s) {
    case "too_early":
      return "Too early to assess (sample within 24h of hard training)";
    case "strong_recovery":
      return "Strong recovery signal";
    case "partial_recovery":
      return "Partial recovery signal";
    case "recovery_impaired":
      return "Recovery impaired pattern";
    default:
      return "Inconclusive / insufficient recovery markers";
  }
}

function zoneLabel(
  kind: "remodel" | "metabolic",
  z: AthleticLensDetailJson["remodelZone"] | AthleticLensDetailJson["metabolicZone"]
): string {
  if (!z) return "—";
  if (kind === "remodel") {
    if (z === "building") return "Building phase (TIMP1-dominant)";
    if (z === "balanced") return "Balanced repair";
    return "Breakdown exceeding repair";
  }
  if (z === "flexible") return "Flexible / oxidative";
  if (z === "mixed") return "Mixed fuel use";
  return "Glycolytic bias";
}

/**
 * Training context form + athletic framework outputs (readiness, recovery, ratios, flags).
 * When `detail` is null (e.g. row predates `detail_json`), show fallback headline + form using defaults.
 */
export function AthleticLensContextPanel({
  panelResultId,
  detail,
  compactFallback,
}: {
  panelResultId: string;
  detail: AthleticLensDetailJson | null;
  /** Shown when `detail` is null but an athletic lens row exists. */
  compactFallback?: { score: number; bandLabel: string; summaryPlain: string };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const c: AthleticContext = detail?.context ?? DEFAULT_ATHLETIC_CONTEXT;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const fd = new FormData(e.currentTarget);
    const body = {
      panel_result_id: panelResultId,
      timing: fd.get("timing"),
      athlete: fd.get("athlete"),
      phase: fd.get("phase"),
      injury: fd.get("injury"),
    };
    const res = await fetch("/api/app/athletic-lens-context", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) {
      setErr(data.error ?? "Could not save context");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {!detail && compactFallback ? (
        <div className="rounded-lg border border-slate-200 bg-amber-50/50 px-3 py-2 text-sm text-slate-800">
          Full athletic breakdown (recovery, remodeling, metabolic zones) appears after you save training
          context below, or once your report is re-ingested with the latest database migration.
        </div>
      ) : null}

      {detail?.openWindowFlag && detail.openWindowMessage ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {detail.openWindowMessage}
        </div>
      ) : null}
      {detail?.neuroinflammatoryBridge && detail.neuroinflammatoryMessage ? (
        <div className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-950">
          {detail.neuroinflammatoryMessage}
        </div>
      ) : null}
      {detail?.myokineNote ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {detail.myokineNote}
        </p>
      ) : null}

      {detail ? (
        <>
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Training readiness</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{detail.readinessScore}</p>
            <p className="mt-1 text-xs text-slate-600">
              Band: {detail.readinessBand.replace(/-/g, " ")} · Recovery: {recoveryLabel(detail.recoveryState)}
            </p>
            <p className="mt-2 text-sm text-slate-700">{detail.profileSubtitle}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
              <p className="text-xs font-medium uppercase text-slate-500">Tissue remodeling (MMP9/TIMP1)</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {detail.remodelRatio != null ? String(detail.remodelRatio) : "—"}
              </p>
              <p className="text-xs text-slate-600">{zoneLabel("remodel", detail.remodelZone)}</p>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
              <p className="text-xs font-medium uppercase text-slate-500">Metabolic (LDHA/LDHB)</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">
                {detail.metabolicLdhbRatio != null ? String(detail.metabolicLdhbRatio) : "—"}
              </p>
              <p className="text-xs text-slate-600">{zoneLabel("metabolic", detail.metabolicZone)}</p>
            </div>
          </div>
        </>
      ) : compactFallback ? (
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Athletic lens (summary)</p>
          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-bold text-slate-900">{compactFallback.score}</span>
            <span className="text-sm text-slate-600">{compactFallback.bandLabel}</span>
          </div>
          <p className="mt-3 text-sm text-slate-700">{compactFallback.summaryPlain}</p>
        </div>
      ) : null}

      <form
        key={
          detail
            ? `${detail.context.timing}-${detail.context.athlete}-${detail.context.phase}-${detail.context.injury}`
            : `${c.timing}-${c.athlete}-${c.phase}-${c.injury}`
        }
        onSubmit={save}
        className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
      >
        <p className="section-heading-sub">Training context</p>
        <p className="mt-0.5 text-xs text-slate-500">
          Used for athletic readiness timing, masters adjustment, injury handling, and contact-sport flags (April
          2026 framework).
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-slate-600">
            Sample vs last hard session
            <select
              name="timing"
              defaultValue={c.timing}
              className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
            >
              <option value="under24">Under 24h</option>
              <option value="24-48">24–48h</option>
              <option value="over48">48h+ / rest day</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Athlete type
            <select
              name="athlete"
              defaultValue={c.athlete}
              className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
            >
              <option value="endurance">Endurance</option>
              <option value="strength">Strength / power</option>
              <option value="crossfit">CrossFit / hybrid</option>
              <option value="masters">Masters (35+)</option>
              <option value="contact">Contact / collision</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Training phase
            <select
              name="phase"
              defaultValue={c.phase}
              className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
            >
              <option value="base">Base</option>
              <option value="build">Build</option>
              <option value="peak">Peak</option>
              <option value="taper">Taper</option>
              <option value="competition">Competition</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Injury status
            <select
              name="injury"
              defaultValue={c.injury}
              className="mt-1 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm"
            >
              <option value="healthy">Healthy</option>
              <option value="injured">Managing injury</option>
              <option value="rts">Return to sport</option>
            </select>
          </label>
        </div>
        {err ? <p className="mt-2 text-sm text-red-600">{err}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {busy ? "Updating…" : "Update context & recalculate"}
        </button>
      </form>
    </div>
  );
}

export function isAthleticLensDetailJson(v: unknown): v is AthleticLensDetailJson {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.readinessScore === "number" &&
    typeof o.profileTitle === "string" &&
    o.context !== null &&
    typeof o.context === "object"
  );
}
