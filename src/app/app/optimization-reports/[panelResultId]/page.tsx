import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAppUser } from "@/lib/data";
import { parseDistributionMode } from "@/lib/distributionMode";
import { getActiveOptimizationPlanForPanelResult, PROVIDER_OPTIMIZATION_PLAN_CATEGORY_ID } from "@/lib/optimizationPlans";
import { ProviderOptimizationPlanDetailClient } from "./ProviderOptimizationPlanDetailClient";

export default async function ProviderOptimizationPlanDetailPage({
  params,
}: {
  params: Promise<{ panelResultId: string }>;
}) {
  const { panelResultId } = await params;
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider" || !appUser.profile.partner_id) {
    notFound();
  }

  const supabase = await createClient();
  const { data: pr } = await supabase
    .from("panel_results")
    .select("id, user_id, report_date, created_at, distribution_mode")
    .eq("id", panelResultId)
    .maybeSingle();

  if (!pr?.user_id) notFound();

  const { data: individualProfile } = await supabase
    .from("profiles")
    .select("partner_id, full_name")
    .eq("id", pr.user_id)
    .maybeSingle();

  if (!individualProfile || individualProfile.partner_id !== appUser.profile.partner_id) {
    notFound();
  }

  const plan = await getActiveOptimizationPlanForPanelResult(panelResultId);
  if (!plan) notFound();

  const providerItems = plan.items.filter((i) => i.category_id === PROVIDER_OPTIMIZATION_PLAN_CATEGORY_ID);
  const otherItems = plan.items.filter((i) => i.category_id !== PROVIDER_OPTIMIZATION_PLAN_CATEGORY_ID);
  const canEditProviderText = providerItems.length > 0;
  const initialContentMd =
    providerItems.length > 0
      ? providerItems.map((i) => i.content_md).join("\n\n").trim()
      : plan.items.map((i) => i.content_md).join("\n\n").trim();

  const d = new Date(pr.report_date || pr.created_at);
  const dayLabel = d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const individualName = individualProfile.full_name?.trim() || "Individual";
  const distributionMode = parseDistributionMode(pr.distribution_mode);

  return (
    <div>
      <Link href="/app/optimization-reports" className="text-sm font-medium text-brand hover:underline">
        ← Plan inbox
      </Link>

      {otherItems.length > 0 && providerItems.length === 0 ? (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          This plan uses category-based layout. Editing here is only available for plans created from the provider
          free-text flow. Use the admin portal or contact support.
        </p>
      ) : null}

      <div className="mt-4">
        <ProviderOptimizationPlanDetailClient
          panelResultId={panelResultId}
          individualName={individualName}
          dayLabel={dayLabel}
          distributionMode={distributionMode}
          initialTitle={plan.title ?? ""}
          initialContentMd={initialContentMd}
          disclaimerMd={plan.disclaimer_md}
          canEdit={canEditProviderText}
        />
      </div>
    </div>
  );
}
