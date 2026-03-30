import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAppUser, getProviderPanelResultsHistoryForIndividual } from "@/lib/data";
import {
  getActiveOptimizationPlanSummariesForPanelResults,
  getGuidanceFlagsForResults,
} from "@/lib/optimizationPlans";
import { aggregateScoreFromPanels, severityColors, severityFromScore, severityLabel } from "@/lib/panelScore";
import { ProviderOptimizationPlanPanel } from "./ProviderOptimizationPlanPanel";

export default async function PatientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ openResultId?: string }>;
}) {
  const { userId } = await params;
  const { openResultId } = await searchParams;
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();

  const name = profile?.full_name ?? "Individual";
  const history = await getProviderPanelResultsHistoryForIndividual(
    userId,
    appUser.profile.partner_id
  );
  const displayHistory = [...history].reverse(); // newest first

  const resultIds = displayHistory.map((r) => r.id);
  const guidanceFlags = await getGuidanceFlagsForResults(resultIds);
  const planSummaries = await getActiveOptimizationPlanSummariesForPanelResults(resultIds);

  return (
    <div>
      <Link href="/app/individuals" className="text-sm font-medium text-brand hover:underline">
        ← Back to individuals
      </Link>
      <h1 className="mt-4 text-xl font-bold text-slate-900">{name}</h1>
      {history.length > 0 ? (
        <div className="mt-6 space-y-2">
          {displayHistory.map((result) => {
            const dateLabel = result.report_date
              ? new Date(result.report_date).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : new Date(result.created_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                });

            const overallScore = aggregateScoreFromPanels(result.panels);
            const overallSeverity = severityFromScore(overallScore);

            return (
              <details
                key={result.id}
                open={openResultId === result.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50">
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900">{dateLabel}</span>
                    <span className="mx-2 text-slate-400">·</span>
                    <span className="text-slate-600">
                      Overall score: {overallScore} ({severityLabel(overallSeverity)})
                    </span>
                  </div>
                  <span className="ml-2 shrink-0 text-slate-400" aria-hidden>
                    ▼
                  </span>
                </summary>

                <div className="border-t border-slate-100 px-4 pb-4 pt-2">
                  <div className="mb-3 flex flex-wrap gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${severityColors[overallSeverity]}`}
                    >
                      Overall: {overallScore} ({severityLabel(overallSeverity)})
                    </span>
                  </div>

                  {result.panels.length === 0 ? (
                    <p className="text-sm text-slate-600">No score breakdown available.</p>
                  ) : null}

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <ProviderOptimizationPlanPanel
                      panelResultId={result.id}
                      hasExistingPlan={guidanceFlags.get(result.id) ?? false}
                      existingPlanSummary={planSummaries.get(result.id) ?? null}
                      autoOpen={openResultId === result.id}
                    />
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      ) : (
        <p className="mt-6 text-slate-600">No test results for this individual yet.</p>
      )}
    </div>
  );
}
