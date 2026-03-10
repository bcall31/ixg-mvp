import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getAppUser, getPanelResultByIdForUser } from "@/lib/data";
import { PatientDashboardCards } from "@/components/PatientDashboardCards";

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function HistoryReportPage({
  params,
}: {
  params: Promise<{ testId: string }>;
}) {
  const { testId: resultId } = await params;
  const appUser = await getAppUser();
  if (!appUser) redirect(`/sign-in?next=/app/history/${resultId}`);
  if (appUser.profile.role !== "patient") redirect("/app");

  const result = await getPanelResultByIdForUser(appUser.id, resultId);
  if (!result) notFound();

  const dateLabel =
    formatDate(result.report_date) || formatDate(result.created_at);

  return (
    <div className="space-y-8">
      <Link
        href="/app/history"
        className="text-sm font-medium text-brand hover:underline"
      >
        ← Back to history
      </Link>

      <header>
        <h1 className="text-xl font-bold text-slate-900">Report overview</h1>
        <p className="mt-1 text-sm text-slate-600">
          {dateLabel}
          {result.provider_name ? ` · ${result.provider_name}` : ""}
        </p>
      </header>

      {/* Scores (same as dashboard for this result) */}
      <section>
        <h2 className="text-sm font-semibold text-slate-800">Your scores</h2>
        <PatientDashboardCards result={result} />
      </section>

      {/* Insights (same content as Insights page) */}
      <section>
        <h2 className="text-sm font-semibold text-slate-800">
          What this may mean for you
        </h2>
        <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h3 className="font-medium text-slate-800">Recovery load</h3>
            <p className="mt-1 text-sm text-slate-600">
              Associated with high training, poor sleep, or stress. Focus on
              consistent sleep and recovery.
            </p>
          </div>
          <div>
            <h3 className="font-medium text-slate-800">Metabolic resilience</h3>
            <p className="mt-1 text-sm text-slate-600">
              Good insulin sensitivity and mitochondrial efficiency support
              overall wellness.
            </p>
          </div>
          <div>
            <h3 className="font-medium text-slate-800">Oxidative balance</h3>
            <p className="mt-1 text-sm text-slate-600">
              Moderate antioxidant response to stress. Nutrition and sleep can
              help optimize.
            </p>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Discuss with your healthcare provider for personalized guidance.
        </p>
      </section>

      {/* Plan (same content as Plan page) */}
      <section>
        <h2 className="text-sm font-semibold text-slate-800">
          Your 30-day optimization plan
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          For wellness optimization only. Not medical advice.
        </p>
        <div className="mt-3 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h3 className="text-sm font-medium text-slate-800">
              Nutrition support
            </h3>
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {[
                "Increase EPA/DHA (2–3g/day)",
                "Cruciferous vegetables 4x/week",
                "Limit refined carbs",
              ].map((item, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="text-green-600" aria-hidden>✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-medium text-slate-800">
              Lifestyle modulation
            </h3>
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {[
                "7–8 hours sleep goal",
                "2 active recovery days/week",
                "HRV tracking recommended",
              ].map((item, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="text-green-600" aria-hidden>✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-medium text-slate-800">
              Supplement categories
            </h3>
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              {[
                "Omega-3 fatty acids",
                "Curcumin phytosome",
                "Magnesium glycinate",
                "Polyphenol blend",
              ].map((item, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span className="text-green-600" aria-hidden>✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/app"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          Dashboard
        </Link>
        <Link
          href="/app/trends"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Track progress
        </Link>
      </div>
    </div>
  );
}
