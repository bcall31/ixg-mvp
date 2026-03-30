import { redirect } from "next/navigation";
import { getAppUser, getPanelResultsHistoryForUser } from "@/lib/data";
import { getInterventionsForResult } from "@/lib/interventions";
import {
  getGuidanceFlagsForResults,
  getPlanRequestFlagsForResults,
} from "@/lib/optimizationPlans";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { ResultInterventionsSection } from "@/components/ResultInterventionsSection";
import { RequestActionPlanFromProviderButton } from "./RequestActionPlanFromProviderButton";

export default async function InsightsPage() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "patient") {
    redirect("/app");
  }

  const history = await getPanelResultsHistoryForUser(appUser.id);
  const latest = history.at(-1);

  if (!latest) {
    return (
      <div>
        <h1 className="text-xl font-bold text-slate-900">What This May Mean For You</h1>
        <p className="mt-2 text-sm text-slate-600">
          Once you have results, we&apos;ll show personalized interpretation and behavioral factors to consider here.
        </p>
      </div>
    );
  }

  const interventions = await getInterventionsForResult(latest, appUser.profile.partner_id);

  const [guidanceFlags, requestFlags] = await Promise.all([
    getGuidanceFlagsForResults([latest.id]),
    getPlanRequestFlagsForResults(appUser.id, [latest.id]),
  ]);
  const hasOptimizationPlan = guidanceFlags.get(latest.id) ?? false;
  const optimizationPlanRequestSent = requestFlags.get(latest.id) ?? false;

  return (
    <div>
      <IndividualBreadcrumbs
        items={[{ label: "Dashboard", href: "/app" }, { label: "Insights" }]}
      />
      <h1 className="text-xl font-bold text-slate-900">What This May Mean For You</h1>
      <p className="mt-1 text-sm text-slate-600">
        Interpretations and behavioral factors to consider based on your latest results.
      </p>
      <div className="mt-4">
        <ResultInterventionsSection data={interventions} />
      </div>
      <RequestActionPlanFromProviderButton
        panelResultId={latest.id}
        hasOptimizationPlan={hasOptimizationPlan}
        optimizationPlanRequestSent={optimizationPlanRequestSent}
      />
    </div>
  );
}
