import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser, getPanelResultsHistoryForUser } from "@/lib/data";
import { IndividualBreadcrumbs } from "@/components/IndividualBreadcrumbs";
import { HistoryListClient } from "./HistoryListClient";

export default async function HistoryPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/app/history");
  if (appUser.profile.role !== "patient") redirect("/app");

  const history = await getPanelResultsHistoryForUser(appUser.id);

  return (
    <div>
      <IndividualBreadcrumbs
        items={[{ label: "Dashboard", href: "/app" }, { label: "History" }]}
      />
      <h1 className="text-xl font-bold text-slate-900">History</h1>
      <p className="mt-1 text-sm text-slate-600">
        Your past CoreSignals reports. Expand a date to see scores and open the full overview.
      </p>
      {history.length > 0 ? (
        <HistoryListClient history={history} />
      ) : (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600 shadow-sm">
          <p>No panel history yet.</p>
          <p className="mt-2 text-sm">
            When your provider adds results, they&apos;ll appear here.
          </p>
          <Link href="/app" className="mt-4 inline-block text-brand hover:underline">
            Back to dashboard
          </Link>
        </div>
      )}
    </div>
  );
}
