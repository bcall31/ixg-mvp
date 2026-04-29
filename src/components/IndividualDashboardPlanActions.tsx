"use client";

import Link from "next/link";
import { RequestPlanButton } from "@/app/app/plan/RequestPlanButton";

export function IndividualDashboardPlanActions({
  panelResultId,
  hasPlan,
  requested,
}: {
  panelResultId: string;
  hasPlan: boolean;
  requested: boolean;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-900">Provider optimization plan</p>
      <p className="text-sm text-slate-600">
        Get a personalized plan created by your provider based on your full results and health goals.
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {hasPlan ? (
          <Link
            href={`/app/plan/${panelResultId}`}
            className="rounded-lg bg-neutral-950 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800"
          >
            Open provider plan
          </Link>
        ) : requested ? (
          <span className="text-sm text-amber-800">Plan requested</span>
        ) : (
          <RequestPlanButton panelResultId={panelResultId} />
        )}
      </div>
    </div>
  );
}
