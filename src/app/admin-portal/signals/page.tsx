import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function AdminSignalsPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/admin-portal/signals");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("signal_patterns")
    .select("pattern_id, pattern_name, priority_tier, ui_priority, panel_scope")
    .order("pattern_id", { ascending: true });

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        Could not load signal patterns: {error.message}. Ensure signal_pattern_library.sql has been applied.
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Signal patterns</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage headline / education patterns used by the signal engine. Changes affect live patient
            copy when patterns match scores.
          </p>
        </div>
        <Link
          href="/admin-portal/signals/new"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          New pattern
        </Link>
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Tier</th>
              <th className="px-4 py-3">UI priority</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(rows ?? []).map((r) => (
              <tr key={r.pattern_id} className="hover:bg-slate-50/80">
                <td className="px-4 py-3 font-mono text-xs text-slate-800">{r.pattern_id}</td>
                <td className="px-4 py-3 text-slate-700">{r.pattern_name}</td>
                <td className="px-4 py-3 text-slate-600">{r.priority_tier}</td>
                <td className="px-4 py-3 text-slate-600">{r.ui_priority}</td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/admin-portal/signals/${encodeURIComponent(r.pattern_id)}`}
                    className="font-medium text-brand hover:underline"
                  >
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
