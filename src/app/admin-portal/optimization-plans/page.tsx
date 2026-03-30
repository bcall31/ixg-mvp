import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function AdminOptimizationPlansPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/admin-portal/optimization-plans");
  // Optimization plans are managed by providers (admins should not see or access this module).
  if (appUser.profile.role === "admin") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "provider") redirect("/app");

  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Your admin profile must be assigned to a partner to manage guidance plans.
      </div>
    );
  }

  const supabase = await createClient();

  const { data: individualProfiles } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("partner_id", partnerId)
    .eq("role", "patient");

  const individualIds = (individualProfiles ?? []).map((p) => p.id);
  const nameById = new Map((individualProfiles ?? []).map((p) => [p.id, p.full_name ?? "Individual"]));

  if (!individualIds.length) {
    return (
      <div>
        <h1 className="text-xl font-bold text-slate-900">Optimization plans</h1>
        <p className="mt-2 text-sm text-slate-600">No individuals in this organization yet.</p>
      </div>
    );
  }

  const { data: panelRowsRaw } = await supabase
    .from("panel_results")
    .select("id, user_id, report_date, created_at")
    .in("user_id", individualIds);

  const panelRows = [...(panelRowsRaw ?? [])].sort((a, b) => {
    const ta = new Date(a.report_date || a.created_at).getTime();
    const tb = new Date(b.report_date || b.created_at).getTime();
    return tb - ta;
  });

  const prIds = panelRows.map((r) => r.id);
  const { data: activePlans } = prIds.length
    ? await supabase
        .from("optimization_plans")
        .select("panel_result_id, updated_at")
        .in("panel_result_id", prIds)
        .eq("status", "active")
    : { data: [] as { panel_result_id: string; updated_at: string }[] };

  const planByPanel = new Map((activePlans ?? []).map((p) => [p.panel_result_id, p]));

  function fmt(d: string | null, fallback: string) {
    const raw = d || fallback;
    try {
      return new Date(raw).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "—";
    }
  }

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Optimization plans</h1>
      <p className="mt-1 text-sm text-slate-600">
        Provider-authored guidance per lab report (intervention categories). New versions archive the
        previous plan.
      </p>

      {!panelRows?.length ? (
        <p className="mt-6 text-sm text-slate-500">No panel results for individuals in this partner yet.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Test date</th>
                <th className="px-4 py-3">Individual</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Optimization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {panelRows.map((row) => {
                const plan = planByPanel.get(row.id);
                return (
                  <tr key={row.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {fmt(row.report_date, row.created_at)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {nameById.get(row.user_id) ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      {plan ? (
                        <span className="text-green-700">Active plan</span>
                      ) : (
                        <span className="text-slate-400">No plan</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin-portal/optimization-plans/${row.id}/edit`}
                        className="font-medium text-brand hover:underline"
                      >
                        {plan ? "Edit" : "Create"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
