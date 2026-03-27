import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getAppUser, getPanelResultByIdForUser } from "@/lib/data";
import { getInterventionsForResult } from "@/lib/interventions";
import { PatientDashboardCards } from "@/components/PatientDashboardCards";
import { PatientBreadcrumbs } from "@/components/PatientBreadcrumbs";
import { ResultInterventionsSection } from "@/components/ResultInterventionsSection";
import { getSignalHeadlineForPanelOrInterventionsFallback } from "@/lib/signalPatterns";
import { getUnifiedV2LensReportForPanelResult } from "@/lib/unifiedInflammation";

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
  searchParams,
}: {
  params: Promise<{ testId: string }>;
  searchParams?: { lens?: string | string[] };
}) {
  const { testId: resultId } = await params;
  const lensParam =
    typeof searchParams?.lens === "string"
      ? searchParams.lens
      : Array.isArray(searchParams?.lens)
        ? searchParams.lens[0]
        : undefined;
  const appUser = await getAppUser();
  if (!appUser) redirect(`/sign-in?next=/app/history/${resultId}`);
  if (appUser.profile.role !== "patient") redirect("/app");

  const result = await getPanelResultByIdForUser(appUser.id, resultId);
  if (!result) notFound();

  const interventions = await getInterventionsForResult(
    result,
    appUser.profile.partner_id
  );

  const headlinesEntries = await Promise.all(
    result.panels.map(async (p) => {
      const text = await getSignalHeadlineForPanelOrInterventionsFallback(
        result,
        appUser.profile.partner_id,
        p.formType
      );
      return [p.formType, text] as const;
    })
  );
  const headlinesByFormType = Object.fromEntries(
    headlinesEntries.filter(([, t]) => Boolean(t))
  ) as Partial<Record<number, string>>;

  const dateLabel =
    formatDate(result.report_date) || formatDate(result.created_at);

  const unifiedUiEnabled = process.env.NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI === "true";
  const unifiedLensReport =
    unifiedUiEnabled && appUser.profile.role === "patient"
      ? await getUnifiedV2LensReportForPanelResult(appUser.id, appUser.profile.partner_id, result.id)
      : null;

  return (
    <div className="space-y-8">
      <PatientBreadcrumbs
        items={[
          { label: "Dashboard", href: "/app" },
          { label: "History", href: "/app/history" },
          { label: "Report overview" },
        ]}
      />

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
        <PatientDashboardCards
          result={result}
          headlinesByFormType={headlinesByFormType}
          panelResultId={result.id}
          lensReport={unifiedLensReport}
          initialLensCode={lensParam ?? null}
        />
      </section>

      <ResultInterventionsSection data={interventions} />

      <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Provider guidance</h2>
        <p className="mt-1 text-xs text-slate-500">
          Educational notes for this report, if your team has added them—not medical advice.
        </p>
        <Link
          href={`/app/plan/${result.id}`}
          className="mt-4 inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
        >
          Open optimization plan
        </Link>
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
