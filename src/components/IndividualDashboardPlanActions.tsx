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
    <div className="flex flex-wrap items-center justify-end gap-2">
      {hasPlan ? (
        <Link
          href={`/app/plan/${panelResultId}`}
          className="rounded-lg bg-neutral-950 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Open Plan
        </Link>
      ) : requested ? (
        <span className="text-sm text-amber-800">Plan requested</span>
      ) : (
        <RequestPlanButton panelResultId={panelResultId} />
      )}
    </div>
  );
}
