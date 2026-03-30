import Link from "next/link";
import { getAppUser } from "@/lib/data";
import { getProviderOptimizationPlanInbox } from "@/lib/optimizationPlans";
import { OptimizationPlansInboxClient } from "./OptimizationPlansInboxClient";

export default async function ProviderOptimizationReportsInboxPage() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider" || !appUser.profile.partner_id) {
    return null;
  }

  const rows = await getProviderOptimizationPlanInbox(appUser.profile.partner_id);

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Optimization Plans</h1>
      <p className="mt-1 text-sm text-slate-600">
        Published optimization plans for your individuals. Open a row to read or edit. New plans are created from an
        individual&apos;s test result on the{" "}
        <Link href="/app/individuals" className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-600">
          Individuals
        </Link>{" "}
        screen.
      </p>

      <OptimizationPlansInboxClient rows={rows} />
    </div>
  );
}
