import { redirect } from "next/navigation";
import { getAppUser, getPanelResultsHistoryForUser } from "@/lib/data";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { TrendsClient } from "./TrendsClient";

export default async function TrendsPage() {
  const appUser = await getAppUser();
  if (!appUser) return null;
  if (appUser.profile.role !== "patient") redirect("/app");

  const history = await getPanelResultsHistoryForUser(appUser.id);

  return (
    <div>
      <IndividualBreadcrumbs
        items={[{ label: "Dashboard", href: "/app" }, { label: "Trends" }]}
      />
      <h1 className="text-xl font-bold text-slate-900">Biological Trend Tracking</h1>
      <p className="mt-1 text-sm text-slate-600">
        Your progress over time for key scores. Retest periodically to see trends.
      </p>
      <TrendsClient
        history={history}
        ctaRetestUrl={appUser.partnerTheme.cta_retest_url}
      />
    </div>
  );
}
