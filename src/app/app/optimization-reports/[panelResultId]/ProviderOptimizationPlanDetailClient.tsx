"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DistributionModeProviderBadge } from "@/components/DistributionModeProviderBadge";
import type { DistributionMode } from "@/lib/distributionMode";
import { OPTIMIZATION_PLAN_TITLE_MAX } from "@/lib/optimizationPlanConstants";

type Props = {
  panelResultId: string;
  individualName: string;
  dayLabel: string;
  distributionMode: DistributionMode;
  initialTitle: string;
  initialContentMd: string;
  disclaimerMd: string | null;
  /** False when the plan was built with category grid (admin) only — no partner_services row to PATCH. */
  canEdit: boolean;
};

export function ProviderOptimizationPlanDetailClient({
  panelResultId,
  individualName,
  dayLabel,
  distributionMode,
  initialTitle,
  initialContentMd,
  disclaimerMd,
  canEdit,
}: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContentMd);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(initialTitle);
    setContent(initialContentMd);
  }, [initialTitle, initialContentMd]);

  async function save() {
    if (!content.trim()) {
      setError("Plan text cannot be empty.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/optimization-plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          panel_result_id: panelResultId,
          title: title.trim().slice(0, OPTIMIZATION_PLAN_TITLE_MAX),
          content_md: content.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      setEditing(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">
            {title.trim() || "Untitled plan"}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm text-slate-600">
              {individualName} · {dayLabel}
            </p>
            <DistributionModeProviderBadge mode={distributionMode} />
          </div>
        </div>
        {!editing && canEdit ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
          >
            Edit
          </button>
        ) : null}
        {editing ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setTitle(initialTitle);
                setContent(initialContentMd);
                setError(null);
                setEditing(false);
              }}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void save()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        ) : null}
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {disclaimerMd ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{disclaimerMd}</p>
      ) : null}

      {editing ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
              Title (max {OPTIMIZATION_PLAN_TITLE_MAX} characters)
            </label>
            <input
              type="text"
              value={title}
              maxLength={OPTIMIZATION_PLAN_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              placeholder="Short label for this plan"
            />
            <p className="mt-1 text-xs text-slate-400">
              {title.length}/{OPTIMIZATION_PLAN_TITLE_MAX}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
              Plan (Markdown supported)
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={16}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{content}</div>
        </div>
      )}

      <p className="text-xs text-slate-500">
        <Link href="/app/individuals" className="text-brand hover:underline">
          Individuals
        </Link>{" "}
        — create a new plan from a test result row (not from this inbox).
      </p>
    </div>
  );
}
