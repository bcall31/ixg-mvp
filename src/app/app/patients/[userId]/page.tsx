import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAppUser, getProviderPanelResultsHistoryForPatient } from "@/lib/data";
import { panelScoreFromMarkers, severityColors, severityFromScore, severityLabel } from "@/lib/panelScore";

const PANEL_LABELS: Record<number, string> = {
  1: "APX",
  2: "TAI",
  3: "WLR",
};

export default async function PatientDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();

  const name = profile?.full_name ?? "Individual";
  const history = await getProviderPanelResultsHistoryForPatient(
    userId,
    appUser.profile.partner_id
  );
  const displayHistory = [...history].reverse(); // newest first

  return (
    <div>
      <Link href="/app/patients" className="text-sm font-medium text-brand hover:underline">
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

            const testNames = result.panels
              .map((p) => PANEL_LABELS[p.formType] ?? p.formName)
              .filter(Boolean);
            const testsLabel = testNames.length ? testNames.join(", ") : "Panel";

            return (
              <details
                key={result.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-left transition-colors hover:bg-slate-50">
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900">{dateLabel}</span>
                    <span className="mx-2 text-slate-400">·</span>
                    <span className="text-slate-600">{testsLabel}</span>
                  </div>
                  <span className="ml-2 shrink-0 text-slate-400" aria-hidden>
                    ▼
                  </span>
                </summary>

                <div className="border-t border-slate-100 px-4 pb-4 pt-2">
                  <div className="mb-3 flex flex-wrap gap-2">
                    {result.panels.map((panel) => {
                      const score = panelScoreFromMarkers(panel.markers);
                      const severity = severityFromScore(score);
                      const label = PANEL_LABELS[panel.formType] ?? panel.formName;

                      return (
                        <span
                          key={panel.formType}
                          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${severityColors[severity]}`}
                        >
                          {label}: {score} ({severityLabel(severity)})
                        </span>
                      );
                    })}
                  </div>

                  {result.panels.length === 0 ? (
                    <p className="text-sm text-slate-600">No score breakdown available.</p>
                  ) : null}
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
