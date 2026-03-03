import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { PartnerDashboardClient } from "./PartnerDashboardClient";

export default async function ProviderDashboardPage() {
  const appUser = await getAppUser();
  if (!appUser) {
    redirect("/sign-in?next=/app/provider-dashboard");
  }
  if (appUser.profile.role !== "provider") {
    redirect("/app");
  }

  const stats = {
    partnerName: appUser.partnerName,
    totalPatients: 128,
    activePatients: 96,
    readyResults: 214,
    avgTestsPerPatient: 1.7,
    retestRate: 0.42,
    last30DayViews: 356,
  };

  const trend = [
    { month: "Jan", ready: 32, retests: 10 },
    { month: "Feb", ready: 44, retests: 14 },
    { month: "Mar", ready: 51, retests: 18 },
    { month: "Apr", ready: 62, retests: 20 },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <h1 className="text-xl font-bold text-slate-900">Provider dashboard</h1>
      <p className="mt-1 text-sm text-slate-600">
        High-level view of your program&apos;s activity. Data is illustrative while we wire up live analytics.
      </p>
      <PartnerDashboardClient stats={stats} trend={trend} />
    </div>
  );
}

