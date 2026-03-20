import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser, getPanelResultsHistoryForUser } from "@/lib/data";
import { getInterventionsForResult } from "@/lib/interventions";
import { PatientBreadcrumbs } from "@/components/PatientBreadcrumbs";
import { ResultInterventionsSection } from "@/components/ResultInterventionsSection";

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

  const interventions = await getInterventionsForResult(
    latest,
    appUser.profile.partner_id
  );

  return (
    <div>
      <PatientBreadcrumbs
        items={[{ label: "Dashboard", href: "/app" }, { label: "Insights" }]}
      />
      <h1 className="text-xl font-bold text-slate-900">What This May Mean For You</h1>
      <p className="mt-1 text-sm text-slate-600">
        Interpretations and behavioral factors to consider based on your latest results.
      </p>
      <div className="mt-4">
        <ResultInterventionsSection data={interventions} />
      </div>
      <Link
        href="/app/plan"
        className="mt-6 block w-full rounded-xl bg-brand py-3 text-center font-medium text-white hover:opacity-90"
      >
        Build My Action Plan →
      </Link>
    </div>
  );
}
