"use client";

import Link from "next/link";
import { RequestPlanButton } from "@/app/app/plan/RequestPlanButton";

export function PatientDashboardPlanActions({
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
          className="rounded-lg border border-brand bg-brand px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
        >
          View plan
        </Link>
      ) : requested ? (
        <span className="text-sm text-amber-700">Plan requested</span>
      ) : (
        <RequestPlanButton panelResultId={panelResultId} />
      )}
    </div>
  );
}
