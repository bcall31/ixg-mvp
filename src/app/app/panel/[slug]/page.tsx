import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getAppUser, getLatestPanelResultForUser } from "@/lib/data";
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

/** Expression-style line for a marker (e.g. "High Expression ↑ 18% above reference"). */
function markerExpression(m: { name: string; foldValue: number | null; referenceRange: string | null }): string {
  if (m.foldValue == null) return `${m.name}: —`;
  const fold = m.foldValue;
  if (fold <= 0.5) return `${m.name}: Low expression`;
  if (fold <= 1.2) return `${m.name}: Within range`;
  if (fold <= 1.8) return `${m.name}: Moderately elevated ↑ ${Math.round((fold - 1) * 100)}%`;
  return `${m.name}: High expression ↑ ${Math.round((fold - 1) * 100)}% above reference`;
}

export default async function PanelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const formType = SLUG_TO_TYPE[slug.toLowerCase()];
  if (!formType) notFound();

  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "patient") redirect("/app");

  const result = await getLatestPanelResultForUser(appUser.id);
  if (!result) redirect("/app");

  const panel = result.panels.find((p) => p.formType === formType);
  if (!panel) notFound();

  const score = panelScoreFromMarkers(panel.markers);
  const severity = severityFromScore(score);
  const title = PANEL_TITLES[formType] ?? panel.formName;

  return (
    <div className="space-y-6">
      <Link href="/app" className="text-sm font-medium text-brand hover:underline">
        ← Back to Dashboard
      </Link>

      <h1 className="text-xl font-bold text-slate-900">{title}</h1>

      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <span className="text-4xl font-bold text-slate-900">{score}</span>
        <span className={`rounded-full border px-3 py-1.5 text-sm font-medium ${severityColors[severity]}`}>
          {severityLabel(severity)}
        </span>
      </div>

      {/* Horizontal gradient bar: Low → High with score marker */}
      <div className="rounded-xl border border-brand-accent/30 bg-brand-accent/10 p-4 shadow-sm">
        <p className="mb-2 text-xs font-medium text-slate-500">Score scale</p>
        <div className="relative h-4 w-full overflow-hidden rounded-full">
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: "linear-gradient(to right, #94a3b8 0%, #22c55e 25%, #eab308 50%, #ef4444 100%)",
            }}
          />
          <div
            className="absolute top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-slate-900 shadow-sm"
            style={{ left: `${Math.min(98, Math.max(2, score))}%`, transform: "translate(-50%, -50%)" }}
            aria-hidden
          />
        </div>
        <div className="mt-2 flex justify-between text-xs text-slate-500">
          <span>Low</span>
          <span>High</span>
        </div>
      </div>

      {/* Detailed markers (bulleted list) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Markers & pathways</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-700">
          {panel.markers.map((m, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-slate-400">•</span>
              <span>{markerExpression(m)}</span>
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
        className="block w-full rounded-xl bg-brand py-3 text-center font-medium text-white hover:opacity-90"
      >
        View Suggested Interventions →
      </Link>
    </div>
  );
}
