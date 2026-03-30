"use client";

import Link from "next/link";
import { useState } from "react";

export function RequestActionPlanFromProviderButton({
  panelResultId,
  hasOptimizationPlan,
  optimizationPlanRequestSent: requestSentInitially,
}: {
  panelResultId: string;
  hasOptimizationPlan: boolean;
  optimizationPlanRequestSent: boolean;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [requestSent, setRequestSent] = useState(requestSentInitially);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    if (submitting || requestSent || hasOptimizationPlan) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/individual/request-optimization-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ panel_result_id: panelResultId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        already_requested?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Could not notify your provider.");
      setRequestSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  if (hasOptimizationPlan) {
    return (
      <div className="mt-6">
        <Link
          href={`/app/plan/${panelResultId}`}
          className="block w-full rounded-xl bg-neutral-950 py-3 text-center text-sm font-medium text-white hover:bg-neutral-800"
        >
          Open optimization plan
        </Link>
      </div>
    );
  }

  if (requestSent) {
    return (
      <p className="mt-6 text-center text-sm font-medium text-amber-800">Already sent</p>
    );
  }

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={handleClick}
        disabled={submitting}
        className="block w-full rounded-xl bg-neutral-950 py-3 text-center text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
      >
        {submitting ? "Sending…" : "Request optimization plan from my provider"}
      </button>
      {error ? <p className="mt-2 text-center text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
