import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/data";
import type { CanonicalResult } from "@/lib/types";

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

  const { data: test } = await supabase
    .from("tests")
    .select("id, panel_type, collection_date, status")
    .eq("user_id", userId)
    .eq("partner_id", appUser.profile.partner_id)
    .order("collection_date", { ascending: false })
    .limit(1)
    .single();

  let result: CanonicalResult | null = null;
  if (test?.id) {
    const { data: row } = await supabase
      .from("results")
      .select("canonical_result")
      .eq("test_id", test.id)
      .single();
    if (row?.canonical_result) result = row.canonical_result as CanonicalResult;
  }

  const name = profile?.full_name ?? "Individual";

  return (
    <div>
      <Link href="/app/patients" className="text-sm font-medium text-brand hover:underline">
        ← Back to individuals
      </Link>
      <h1 className="mt-4 text-xl font-bold text-slate-900">{name}</h1>
      {test ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-600">
            Latest: {test.panel_type} · {test.collection_date} · {test.status}
          </p>
          {result && (
            <div className="mt-4">
              <p className="text-sm font-medium text-slate-700">Scores</p>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                {result.scores.map((s) => (
                  <li key={s.id}>
                    {s.label}: {s.value} ({s.display?.badge})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <p className="mt-6 text-slate-600">No test results for this individual yet.</p>
      )}
    </div>
  );
}
