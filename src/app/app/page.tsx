import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser, getLatestResult } from "@/lib/data";
import sampleResult from "@/data/sample-result.json";
import type { CanonicalResult } from "@/lib/types";
import { ResultCard } from "@/components/ResultCard";
import { CTABlock } from "@/components/CTABlock";

export default async function AppDashboardPage() {
  const appUser = await getAppUser();
  if (!appUser) return null;

  if (appUser.profile.role === "provider") {
    redirect("/app/provider-dashboard");
  }

  let result: CanonicalResult | null = await getLatestResult();
  const useFallback = !result;
  if (useFallback) result = sampleResult as CanonicalResult;
  if (!result) return null;
  const displayName = appUser.profile.full_name || appUser.email || "there";

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Hello, {displayName}</h1>
          <p className="mt-1 text-slate-600">Here are your latest results...</p>
          {result.delta_summary?.summary_md && (
            <Link
              href="/app/history"
              className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
            >
              See what&apos;s changed since your last test
              <span aria-hidden>→</span>
            </Link>
          )}
        </div>
        <button
          type="button"
          className="shrink-0 rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Notifications"
        >
          <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 6H9" />
          </svg>
        </button>
      </div>

      {useFallback && (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Showing sample results for demo. Connect Supabase and add your test data to see your own results.
        </p>
      )}

      <section className="mt-8 space-y-6">
        {result.scores.map((score) => {
          const module = result!.modules.find((m) => m.score_id === score.id);
          return (
            <ResultCard
              key={score.id}
              score={score}
              module={module}
            />
          );
        })}
      </section>

      <CTABlock
        ctas={result.ctas}
        partner={appUser.partnerTheme}
        className="mt-10"
      />

      <p className="mt-8 text-center text-xs text-slate-400">
        {result.compliance.disclaimer_md}
      </p>
    </>
  );
}
