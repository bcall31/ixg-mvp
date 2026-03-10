import { redirect } from "next/navigation";
import { getAppUser, getLatestPanelResultForUser } from "@/lib/data";
import { PatientDashboardCards } from "@/components/PatientDashboardCards";
import { CTABlock } from "@/components/CTABlock";
import type { ResultCTA } from "@/lib/types";

function defaultCtas(partner: { cta_consult_url?: string; cta_retest_url?: string }): ResultCTA[] {
  const ctas: ResultCTA[] = [];
  if (partner.cta_consult_url) {
    ctas.push({ id: "consult", label: "Book a consult", url: partner.cta_consult_url, type: "primary" });
  }
  if (partner.cta_retest_url) {
    ctas.push({ id: "retest", label: "Order a retest", url: partner.cta_retest_url, type: "secondary" });
  }
  if (!ctas.length) {
    ctas.push({ id: "consult", label: "Discuss with your provider", url: "#", type: "primary" });
  }
  return ctas;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  return "Good Evening";
}

function formatCollectedDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default async function AppDashboardPage() {
  const appUser = await getAppUser();
  if (!appUser) return null;

  if (appUser.profile.role === "provider") {
    redirect("/app/dashboard");
  }

  const firstName = appUser.profile.full_name?.split(/\s+/)[0] || appUser.email?.split("@")[0] || "there";
  const panelResult = appUser.profile.role === "patient" ? await getLatestPanelResultForUser(appUser.id) : null;

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {greeting()}, {firstName}
        </h1>
        {panelResult ? (
          <>
            <p className="mt-1 text-slate-600">
              Your latest results are ready
            </p>
            <p className="text-sm text-slate-500">
              Collected: {formatCollectedDate(panelResult.report_date) || formatCollectedDate(panelResult.created_at)}
            </p>
          </>
        ) : (
          <p className="mt-1 text-slate-600">
            Your results will appear here once your provider has added them.
          </p>
        )}
      </div>

      {panelResult && panelResult.panels.length > 0 ? (
        <PatientDashboardCards result={panelResult} />
      ) : (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-slate-600">You don&apos;t have any results yet.</p>
          <p className="mt-2 text-sm text-slate-500">
            When your provider adds your panel results, they&apos;ll appear here.
          </p>
        </div>
      )}

      <CTABlock
        ctas={defaultCtas(appUser.partnerTheme)}
        partner={appUser.partnerTheme}
        className="mt-10"
      />

      <p className="mt-8 text-center text-xs text-slate-400">
        These results are for informational and educational purposes. Discuss with your healthcare provider before making health decisions.
      </p>
    </>
  );
}
