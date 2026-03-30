import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getAppUser, getPanelResultByIdForUser } from "@/lib/data";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import {
  getActiveOptimizationPlanForPanelResult,
  DEFAULT_GUIDANCE_DISCLAIMER,
} from "@/lib/optimizationPlans";

function formatTestDate(reportDate: string | null, createdAt: string): string {
  const raw = reportDate || createdAt;
  if (!raw) return "—";
  return new Date(raw).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function PlanDetailPage({
  params,
}: {
  params: Promise<{ resultId: string }>;
}) {
  const { resultId } = await params;
  const appUser = await getAppUser();
  if (!appUser) redirect(`/sign-in?next=/app/plan/${resultId}`);
  if (appUser.profile.role !== "patient") redirect("/app");

  const result = await getPanelResultByIdForUser(appUser.id, resultId);
  if (!result) notFound();

  const plan = await getActiveOptimizationPlanForPanelResult(resultId);

  const dateLabel = formatTestDate(result.report_date, result.created_at);

  return (
    <div className="space-y-6">
      <IndividualBreadcrumbs
        items={[
          { label: "Dashboard", href: "/app" },
          { label: "Optimization plan", href: "/app/plan" },
          { label: dateLabel },
        ]}
      />

      <header>
        <h1 className="text-xl font-bold text-slate-900">
          {plan?.title?.trim() || "Provider guidance"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">Test date: {dateLabel}</p>
      </header>

      {!plan || plan.items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-600 shadow-sm">
          <p>Your provider has not added guidance for this report yet.</p>
          <Link href="/app/plan" className="mt-4 inline-block text-sm font-medium text-brand hover:underline">
            ← Back to optimization plans
          </Link>
        </div>
      ) : (
        <>
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {plan.disclaimer_md?.trim() || DEFAULT_GUIDANCE_DISCLAIMER}
          </p>

          <div className="space-y-6">
            {plan.items.map((item) => (
              <section
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h2 className="text-sm font-semibold text-slate-900">{item.category_label}</h2>
                {item.subcategory_label ? (
                  <p className="mt-0.5 text-xs text-slate-500">{item.subcategory_label}</p>
                ) : null}
                <div className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{item.content_md}</div>
              </section>
            ))}
          </div>

          <Link
            href="/app/plan"
            className="inline-block text-sm font-medium text-brand hover:underline"
          >
            ← All optimization plans
          </Link>
        </>
      )}
    </div>
  );
}
