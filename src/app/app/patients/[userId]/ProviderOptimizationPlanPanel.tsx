"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { OptimizationPlanSummary } from "@/lib/optimizationPlans";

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
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasAutoOpened, setHasAutoOpened] = useState(false);

  const openReadonly = () => {
    setError(null);
    setOpen(true);
  };

  const openCreate = () => {
    setText("");
    setSource("manual");
    setError(null);
    setOpen(true);
  };

  useEffect(() => {
    if (!autoOpen || hasAutoOpened) return;
    if (hasExistingPlan) {
      openReadonly();
    } else {
      openCreate();
    }
    setHasAutoOpened(true);
  }, [autoOpen, hasAutoOpened, hasExistingPlan]);

  const runAiDraft = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/provider/optimization-plan-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ panel_result_id: panelResultId }),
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
        body: JSON.stringify({ panel_result_id: panelResultId, content_md: text.trim() }),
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
      contentMd: "An optimization plan exists, but the text could not be loaded. Refresh the page or verify database access.",
      disclaimerMd: null,
    };

    return (
      <>
        <button
          type="button"
          onClick={openReadonly}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50"
        >
          View optimization plan
        </button>
        {open ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <button
              type="button"
              className="absolute inset-0 bg-slate-900/40"
              aria-label="Close"
              onClick={() => setOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-10 max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            >
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Optimization plan</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Read-only preview. Editing will be available in a later update.
                </p>
              </div>
              <div className="max-h-[55vh] overflow-y-auto px-5 py-4">
                {summary.disclaimerMd ? (
                  <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {summary.disclaimerMd}
                  </p>
                ) : null}
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {summary.contentMd}
                </div>
              </div>
              <div className="flex justify-end border-t border-slate-100 px-5 py-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={openCreate}
        className="rounded-lg border border-brand bg-brand px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:opacity-95"
      >
        Provide optimization plan
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/40"
            aria-label="Close"
            onClick={() => !busy && setOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Optimization plan</h2>
              <p className="mt-1 text-sm text-slate-600">
                Write guidance manually, or generate a draft with AI and edit before saving.
              </p>
            </div>
            <div className="space-y-3 px-5 py-4">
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
                    Sends de-identified marker data for this test to the configured GPT API and pastes
                    the reply into the editor. Review and edit before saving.
                  </p>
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
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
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
      ) : null}
    </>
  );
}
