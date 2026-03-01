import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/app/history");

  const { data: tests } = await supabase
    .from("tests")
    .select("id, panel_type, collection_date, status")
    .eq("user_id", user.id)
    .order("collection_date", { ascending: false })
    .limit(20);

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">History</h1>
      <p className="mt-1 text-sm text-slate-600">
        Your past test results and trends over time.
      </p>
      {tests && tests.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {tests.map((t) => (
            <li key={t.id}>
              <Link
                href={`/app/history/${t.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/30"
              >
                <span className="font-medium text-slate-900">{t.panel_type}</span>
                <span className="mx-2 text-slate-400">·</span>
                <span className="text-slate-600">{t.collection_date}</span>
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {t.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">
          <p>No test history yet.</p>
          <p className="mt-2 text-sm">When you have results, they’ll appear here.</p>
          <Link href="/app" className="mt-4 inline-block text-brand hover:underline">
            Back to dashboard
          </Link>
        </div>
      )}
    </div>
  );
}
