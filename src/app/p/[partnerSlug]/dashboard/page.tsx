import Link from "next/link";
import { getPartnerBySlug } from "@/lib/partners";
import { PartnerHeader } from "@/components/PartnerHeader";
import sampleResult from "@/data/sample-result.json";
import type { CanonicalResult, ResultScore } from "@/lib/types";
import { ScoreCard } from "@/components/ScoreCard";
import { DeltaSummary } from "@/components/DeltaSummary";
import { TrendChart } from "@/components/TrendChart";
import { CTABlock } from "@/components/CTABlock";

const result = sampleResult as CanonicalResult;

function sortScoresByFocus(scores: ResultScore[], focusIds: string[]): ResultScore[] {
  if (!focusIds.length) return scores;
  const ordered = focusIds
    .map((id) => scores.find((s) => s.id === id))
    .filter(Boolean) as ResultScore[];
  const rest = scores.filter((s) => !focusIds.includes(s.id));
  return [...ordered, ...rest];
}

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ partnerSlug: string }>;
  searchParams: Promise<{ focus?: string }>;
}) {
  const { partnerSlug } = await params;
  const { focus } = await searchParams;
  const partner = getPartnerBySlug(partnerSlug);
  if (!partner) return null;

  const focusIds = focus ? focus.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const scoresToShow = sortScoresByFocus(result.scores, focusIds);

  return (
    <>
      <PartnerHeader partnerSlug={partnerSlug} appName={partner.app_name} logoUrl={partner.logo_url} />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-xl font-bold text-slate-900">Your results</h1>
        <p className="mt-1 text-sm text-slate-500">
          Panel: {result.test.panel_type} · Collected {result.test.collection_date}
        </p>

        {result.delta_summary?.summary_md && (
          <DeltaSummary summary={result.delta_summary.summary_md} className="mt-6" />
        )}

        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Module scores
          </h2>
          {focusIds.length > 0 && (
            <p className="mt-1 text-sm text-slate-600">
              Focus mode: showing your selected areas first.{" "}
              <Link href={`/p/${partnerSlug}/dashboard`} className="text-brand hover:underline">
                Clear focus
              </Link>
            </p>
          )}
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {scoresToShow.map((score) => (
              <ScoreCard
                key={score.id}
                score={score}
                partnerSlug={partnerSlug}
                hasDeepDive
              />
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Trend over time
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Single results can vary. Repeat testing helps distinguish short-term shifts from sustained patterns.
          </p>
          <TrendChart result={result} className="mt-4" />
        </section>

        <CTABlock
          ctas={result.ctas}
          partnerSlug={partnerSlug}
          partner={partner}
          className="mt-10"
        />

        <p className="mt-8 text-center text-xs text-slate-400">
          {result.compliance.disclaimer_md}
        </p>
      </main>
    </>
  );
}
