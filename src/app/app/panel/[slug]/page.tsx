import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getAppUser, getLatestPanelResultForUser, getPanelResultByIdForUser } from "@/lib/data";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { getSignalHeadlineForPanelOrInterventionsFallback } from "@/lib/signalPatterns";
import {
  panelScoreFromMarkers,
  severityFromScore,
  severityLabel,
  severityColors,
} from "@/lib/panelScore";

const SLUG_TO_TYPE: Record<string, number> = { apx: 1, tai: 2, wlr: 3 };
const PANEL_TITLES: Record<number, string> = {
  1: "Oxidative Stress Response (APX)",
  2: "Total Inflammatory Activity (TAI)",
  3: "Metabolic Efficiency (WLR)",
};
const PANEL_SHORT: Record<number, string> = { 1: "APX", 2: "TAI", 3: "WLR" };

/** Expression-style line for a marker (e.g. "High Expression ↑ 18% above reference"). */
function markerExpression(m: {
  name: string;
  foldValue: number | null;
  referenceRange: string | null;
}): string {
  if (m.foldValue == null) return `${m.name}: —`;
  const fold = m.foldValue;
  if (fold <= 0.5) return `${m.name}: Low expression`;
  if (fold <= 1.2) return `${m.name}: Within range`;
  if (fold <= 1.8) return `${m.name}: Moderately elevated ↑ ${Math.round((fold - 1) * 100)}%`;
  return `${m.name}: High expression ↑ ${Math.round((fold - 1) * 100)}% above reference`;
}

export default async function PanelDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: { resultId?: string | string[] };
}) {
  const { slug } = await params;
  const formType = SLUG_TO_TYPE[slug.toLowerCase()];
  if (!formType) notFound();

  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "patient") redirect("/app");

  let result = null as Awaited<ReturnType<typeof getLatestPanelResultForUser>>;
  try {
    result =
      searchParams?.resultId && typeof searchParams.resultId === "string"
        ? await getPanelResultByIdForUser(appUser.id, searchParams.resultId)
        : await getLatestPanelResultForUser(appUser.id);
  } catch {
    // If a specific result lookup fails for any reason, fall back to latest.
    result = await getLatestPanelResultForUser(appUser.id);
  }

  if (!result) redirect("/app");

  const panel = result.panels.find((p) => p.formType === formType);
  if (!panel) notFound();

  const score = panelScoreFromMarkers(panel.markers);
  const severity = severityFromScore(score);
  const title = PANEL_TITLES[formType] ?? panel.formName;
  const shortLabel = PANEL_SHORT[formType] ?? panel.formName.slice(0, 8);

  const resultIdParam =
    searchParams?.resultId && typeof searchParams.resultId === "string"
      ? searchParams.resultId
      : null;

  const signalHeadline = await getSignalHeadlineForPanelOrInterventionsFallback(
    result,
    appUser.profile.partner_id,
    formType
  );

  const breadcrumbItems =
    resultIdParam != null
      ? [
          { label: "Dashboard", href: "/app" },
          { label: "History", href: "/app/history" },
          { label: "CoreSignals Report", href: `/app/history/${resultIdParam}` },
          { label: shortLabel },
        ]
      : [
          { label: "Dashboard", href: "/app" },
          { label: shortLabel },
        ];

  return (
    <div className="space-y-6">
      <IndividualBreadcrumbs items={breadcrumbItems} />

      <header>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Detail for one focus area on your CoreSignals Report. Open a score from your CoreSignals Report
          overview to see markers and the signal for that same test.
        </p>
      </header>

      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <span className="text-4xl font-bold text-slate-900">{score}</span>
        <span
          className={`rounded-full border px-3 py-1.5 text-sm font-medium ${severityColors[severity]}`}
        >
          {severityLabel(severity)}
        </span>
      </div>

      {/* Horizontal gradient bar: Low → High with score marker */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
        <p className="mb-2 text-xs font-medium text-slate-500">Score scale</p>
        <div className="relative h-4 w-full overflow-hidden rounded-full">
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background:
                "linear-gradient(to right, #94a3b8 0%, #22c55e 25%, #eab308 50%, #ef4444 100%)",
            }}
          />
          <div
            className="absolute top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-slate-900 shadow-sm"
            style={{
              left: `${Math.min(98, Math.max(2, score))}%`,
              transform: "translate(-50%, -50%)",
            }}
            aria-hidden
          />
        </div>
        <div className="mt-2 flex justify-between text-xs text-slate-500">
          <span>Low</span>
          <span>High</span>
        </div>
      </div>

      {signalHeadline ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Signal</p>
          <p className="mt-1 text-sm font-semibold text-brand">{signalHeadline}</p>
        </div>
      ) : null}

      {/* Detailed markers (bulleted list) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Markers & pathways</h2>
        <ul className="mt-3 space-y-3 text-sm text-slate-700">
          {panel.markers.map((m, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-slate-400">•</span>
              <div className="min-w-0">
                <p>{markerExpression(m)}</p>
                {m.description?.trim() ? (
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{m.description.trim()}</p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-sm text-slate-600">
        Your results suggest{" "}
        {severity === "elevated" || severity === "high" ? "increased " : "low to mild "}
        inflammatory and metabolic signaling. Discuss with your provider for personalized interpretation.
      </p>

      <Link
        href="/app/insights"
        className="block w-full rounded-xl bg-neutral-950 py-3 text-center font-medium text-white hover:bg-neutral-800"
      >
        View Suggested Interventions →
      </Link>
    </div>
  );
}
