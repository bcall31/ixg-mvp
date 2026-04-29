"use client";

import { useState } from "react";

import { capturePosthogEvent } from "@/lib/posthog/capture";
import { PosthogEvents } from "@/lib/posthog/events";

export function RequestPlanButton({
  panelResultId,
  className,
}: {
  panelResultId: string;
  className?: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRequest() {
    if (submitting || requested) return;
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

      if (!res.ok) {
        throw new Error(data.error ?? "Could not send request.");
      }
      capturePosthogEvent(PosthogEvents.OPTIMIZATION_PLAN_REQUESTED, {
        panel_result_id: panelResultId,
        already_requested: Boolean(data.already_requested),
      });
      setRequested(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send request.");
    } finally {
      setSubmitting(false);
    }
  }

  if (requested) {
    return <span className="text-xs font-medium text-emerald-800">Request sent</span>;
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleRequest}
        disabled={submitting}
        className={
          className ??
          "rounded-lg bg-neutral-950 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
        }
      >
        {submitting ? "Sending…" : "Request a Provider Optimization Plan"}
      </button>
      {error ? <span className="text-xs text-red-600">{error}</span> : null}
    </div>
  );
}
