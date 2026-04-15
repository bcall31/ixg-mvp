"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { OptimizationPlanSummary } from "@/lib/optimizationPlans";
import { OPTIMIZATION_PLAN_TITLE_MAX } from "@/lib/optimizationPlanConstants";
import { INTERVENTION_FRAMEWORK_OPTIONS } from "@/lib/interventionFrameworks";

type Props = {
  panelResultId: string;
  hasExistingPlan: boolean;
  existingPlanSummary: OptimizationPlanSummary | null;
  autoOpen?: boolean;
};

export function ProviderOptimizationPlanPanel({
  panelResultId,
  hasExistingPlan,
  existingPlanSummary,
  autoOpen = false,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<"manual" | "ai">("manual");
  const [planTitle, setPlanTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasAutoOpened, setHasAutoOpened] = useState(false);
  const [selectedFrameworks, setSelectedFrameworks] = useState<string[]>([]);

  const openCreate = () => {
    setPlanTitle("");
    setText("");
    setSource("manual");
    setSelectedFrameworks([]);
    setError(null);
    setOpen(true);
  };

  function toggleFramework(label: string) {
    setSelectedFrameworks((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  }

  useEffect(() => {
    if (!autoOpen || hasAutoOpened) return;
    if (!hasExistingPlan) {
      setPlanTitle("");
      setText("");
      setSource("manual");
      setSelectedFrameworks([]);
      setError(null);
      setOpen(true);
    }
    setHasAutoOpened(true);
  }, [autoOpen, hasAutoOpened, hasExistingPlan]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const runAiDraft = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/provider/optimization-plan-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          panel_result_id: panelResultId,
          ...(selectedFrameworks.length
            ? { intervention_frameworks: selectedFrameworks }
            : {}),
        }),
      });
      const data = (await res.json()) as { error?: string; content_md?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not generate draft");
      setText((data.content_md ?? "").trim());
      setSource("manual");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  const savePlan = async () => {
    if (!text.trim()) {
      setError("Add guidance text before saving.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/optimization-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          panel_result_id: panelResultId,
          title: planTitle.trim().slice(0, OPTIMIZATION_PLAN_TITLE_MAX),
          content_md: text.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not save plan");
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  if (hasExistingPlan) {
    const summary = existingPlanSummary ?? {
      title: null,
      contentMd: "An optimization plan exists, but the text could not be loaded. Refresh the page or verify database access.",
      disclaimerMd: null,
    };
    const headline = summary.title?.trim() || "Optimization plan";

    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/app/optimization-reports/${panelResultId}`}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50"
        >
          Open plan
        </Link>
        <span className="text-xs text-slate-500">{headline}</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={openCreate}
        className="rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-neutral-800"
      >
        Provide optimization plan
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain">
          <div className="flex min-h-full items-center justify-center p-4 py-8 sm:p-6">
            <button
              type="button"
              className="fixed inset-0 bg-slate-900/40"
              aria-label="Close"
              onClick={() => !busy && setOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-10 flex max-h-[min(90vh,calc(100dvh-4rem))] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            >
            <div className="shrink-0 border-b border-slate-100 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Optimization plan</h2>
              <p className="mt-1 text-sm text-slate-600">
                Write guidance manually, or generate a draft with AI and edit before saving. Titles are limited to{" "}
                {OPTIMIZATION_PLAN_TITLE_MAX} characters.
              </p>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
                  Title (optional, max {OPTIMIZATION_PLAN_TITLE_MAX} characters)
                </label>
                <input
                  type="text"
                  value={planTitle}
                  maxLength={OPTIMIZATION_PLAN_TITLE_MAX}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  disabled={busy}
                  placeholder="e.g. Follow-up after March panel"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50"
                />
                <p className="mt-1 text-xs text-slate-400">
                  {planTitle.length}/{OPTIMIZATION_PLAN_TITLE_MAX}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSource("manual")}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    source === "manual"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Manual entry
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setSource("ai")}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    source === "ai"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  Draft with AI
                </button>
              </div>

              {source === "ai" ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  <p>
                    Sends de-identified marker data for this test to the configured GPT API and pastes the reply into
                    the editor. Review and edit before saving.
                  </p>
                  <fieldset className="mt-3">
                    <legend className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Intervention frameworks (multi-select)
                    </legend>
                    <p className="mt-1 text-xs text-slate-500">
                      Choose one or more to steer the draft. Leave all unchecked for general emphasis.
                    </p>
                    <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
                      {INTERVENTION_FRAMEWORK_OPTIONS.map((label) => (
                        <li key={label}>
                          <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-800">
                            <input
                              type="checkbox"
                              checked={selectedFrameworks.includes(label)}
                              onChange={() => toggleFramework(label)}
                              disabled={busy}
                              className="mt-0.5 rounded border-slate-300"
                            />
                            <span>{label}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={runAiDraft}
                    className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {busy ? "Generating…" : "Generate draft"}
                  </button>
                </div>
              ) : null}

              <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
                Plan (Markdown supported)
              </label>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={14}
                disabled={busy}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 shadow-inner focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:bg-slate-50"
                placeholder="Priorities, lifestyle steps, education, follow-up…"
              />

              {error ? <p className="text-sm text-red-600">{error}</p> : null}
            </div>
            <div className="shrink-0 flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-white px-5 py-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={savePlan}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save plan"}
              </button>
            </div>
          </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
