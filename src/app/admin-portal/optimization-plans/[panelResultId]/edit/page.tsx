import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import {
  getActiveOptimizationPlanForPanelResult,
  DEFAULT_GUIDANCE_DISCLAIMER,
} from "@/lib/optimizationPlans";
import { OptimizationPlanEditorClient } from "./OptimizationPlanEditorClient";

export default async function EditOptimizationPlanPage({
  params,
}: {
  params: Promise<{ panelResultId: string }>;
}) {
  const { panelResultId } = await params;
  const appUser = await getAppUser();
  if (!appUser) redirect(`/sign-in?next=/admin-portal/optimization-plans/${panelResultId}/edit`);
  // Optimization plans are managed by providers (admins should not see or access this module).
  if (appUser.profile.role === "admin") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "provider") redirect("/app");

  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
        Assign your provider user to a partner first.
      </div>
    );
  }

  const supabase = await createClient();

  const { data: pr } = await supabase
    .from("panel_results")
    .select("id, user_id, report_date, created_at")
    .eq("id", panelResultId)
    .single();

  if (!pr?.user_id) notFound();

  const { data: individualProfile } = await supabase
    .from("profiles")
    .select("full_name, partner_id")
    .eq("id", pr.user_id)
    .single();

  if (!individualProfile || individualProfile.partner_id !== partnerId) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        This panel result is not for an individual in your organization.
      </div>
    );
  }

  const [{ data: categories }, { data: subcategories }, existingPlan] = await Promise.all([
    supabase.from("intervention_categories").select("id, label, sort_order").order("sort_order"),
    supabase.from("intervention_subcategories").select("id, category_id, sub_id, label, sort_order"),
    getActiveOptimizationPlanForPanelResult(panelResultId),
  ]);

  const dateLabel = new Date(pr.report_date || pr.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const initialByCategory: Record<string, { content_md: string; subcategory_id: string | null }> =
    {};
  if (existingPlan) {
    for (const it of existingPlan.items) {
      initialByCategory[it.category_id] = {
        content_md: it.content_md,
        subcategory_id: it.subcategory_id,
      };
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin-portal/optimization-plans"
        className="text-sm font-medium text-brand hover:underline"
      >
        ← All plans
      </Link>

      <div>
        <h1 className="text-xl font-bold text-slate-900">Edit optimization plan</h1>
        <p className="mt-1 text-sm text-slate-600">
          {individualProfile.full_name ?? "Individual"} · Test date {dateLabel}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Saving creates a new active version and archives the previous one. Use intervention
          categories only; keep content educational (no dosing or treatment claims).
        </p>
      </div>

      <OptimizationPlanEditorClient
        panelResultId={panelResultId}
        categories={(categories ?? []).map((c) => ({ id: c.id, label: c.label }))}
        subcategories={
          (subcategories ?? []).map((s) => ({
            id: s.id,
            category_id: s.category_id,
            label: s.label,
          }))
        }
        defaultDisclaimer={existingPlan?.disclaimer_md?.trim() || DEFAULT_GUIDANCE_DISCLAIMER}
        initialTitle={existingPlan?.title ?? ""}
        initialByCategory={initialByCategory}
      />
    </div>
  );
}
