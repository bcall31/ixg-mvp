import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser, getPanelResultsHistoryForUser } from "@/lib/data";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import {
  getGuidanceFlagsForResults,
  getPlanRequestFlagsForResults,
  sortPanelResultsByTestDateDesc,
} from "@/lib/optimizationPlans";
import { RequestPlanButton } from "./RequestPlanButton";
import { AutoOpenPlanLink } from "./AutoOpenPlanLink";

function formatTestDate(reportDate: string | null, createdAt: string): string {
  const raw = reportDate || createdAt;
  if (!raw) return "—";
  return new Date(raw).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ openResultId?: string }>;
}) {
  const { openResultId } = await searchParams;
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/app/plan");
  if (appUser.profile.role !== "patient") redirect("/app");

  const history = await getPanelResultsHistoryForUser(appUser.id);
  const sorted = sortPanelResultsByTestDateDesc(history);
  const flags = await getGuidanceFlagsForResults(sorted.map((r) => r.id));
  const requestFlags = await getPlanRequestFlagsForResults(appUser.id, sorted.map((r) => r.id));

  return (
    <div>
      {openResultId ? <AutoOpenPlanLink resultId={openResultId} /> : null}
      <IndividualBreadcrumbs
        items={[{ label: "Dashboard", href: "/app" }, { label: "Optimization plan" }]}
      />
      <h1 className="text-xl font-bold text-slate-900">Provider guidance</h1>
      <p className="mt-1 text-sm text-slate-600">
        Educational notes from your care team for each lab report—not medical advice or a treatment plan.
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Sorted by test date (newest first).
      </p>

      {sorted.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600 shadow-sm">
          <p>No reports yet.</p>
          <p className="mt-2 text-sm text-slate-500">
            When your provider publishes results, you can open guidance here if they add it.
          </p>
          <Link href="/app" className="mt-4 inline-block text-sm font-medium text-brand hover:underline">
            Back to dashboard
          </Link>
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Test date</th>
                <th className="px-4 py-3">Guidance</th>
                <th className="px-4 py-3 text-right">Optimization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.map((row) => {
                const has = flags.get(row.id) ?? false;
                const requested = requestFlags.get(row.id) ?? false;
                return (
                  <tr key={row.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {formatTestDate(row.report_date, row.created_at)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {has ? (
                        <span className="text-green-700">Available</span>
                      ) : requested ? (
                        <span className="text-amber-700">Requested</span>
                      ) : (
                        <span className="text-slate-400">Not yet added</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {has ? (
                        <Link
                          href={`/app/plan/${row.id}`}
                          data-plan-result-id={row.id}
                          className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-600"
                        >
                          Open
                        </Link>
                      ) : requested ? (
                        <span className="text-slate-400">Pending</span>
                      ) : (
                        <RequestPlanButton panelResultId={row.id} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Link
        href="/app/trends"
        className="mt-8 block w-full rounded-xl border border-slate-300 bg-white py-3 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Track progress →
      </Link>
    </div>
  );
}
