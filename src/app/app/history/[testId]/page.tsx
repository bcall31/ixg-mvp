import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import type { CanonicalResult } from "@/lib/types";
import { ScoreCard } from "@/components/ScoreCard";
import { getAppUser } from "@/lib/data";

export default async function HistoryDetailPage({
  params,
}: {
  params: Promise<{ testId: string }>;
}) {
  const { testId } = await params;
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/app/history/" + testId);

  const supabase = await createClient();
  const { data: test } = await supabase
    .from("tests")
    .select("id, user_id, panel_type, collection_date, status")
    .eq("id", testId)
    .single();

  if (!test || test.user_id !== appUser.id) {
    return (
      <div>
        <p className="text-slate-600">Test not found.</p>
        <Link href="/app/history" className="mt-4 inline-block text-brand hover:underline">
          Back to history
        </Link>
      </div>
    );
  }

  const { data: row } = await supabase
    .from("results")
    .select("canonical_result")
    .eq("test_id", testId)
    .single();

  const result = row?.canonical_result as CanonicalResult | null;

  return (
    <div>
      <Link href="/app/history" className="text-sm font-medium text-brand hover:underline">
        ← Back to history
      </Link>
      <h1 className="mt-4 text-xl font-bold text-slate-900">
        {test.panel_type} · {test.collection_date}
      </h1>
      <p className="mt-1 text-sm text-slate-500">Status: {test.status}</p>
      {result ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {result.scores.map((score) => (
            <ScoreCard
              key={score.id}
              score={score}
              partnerSlug={appUser.partnerSlug}
              hasDeepDive
            />
          ))}
        </div>
      ) : (
        <p className="mt-6 text-slate-600">Results for this test are not ready yet.</p>
      )}
    </div>
  );
}
