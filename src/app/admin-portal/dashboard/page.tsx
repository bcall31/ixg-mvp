import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { ProviderDashboardClient } from "../providers/ProviderDashboardClient";
import { AdminInviteAdminSection } from "./AdminInviteAdminSection";

export default async function AdminPortalDashboardPage() {
  const appUser = await getAppUser();
  const role = appUser?.profile.role;
  if (!appUser || (role !== "admin" && role !== "provider")) {
    redirect("/app");
  }

  if (role === "provider") {
    if (!appUser.profile.partner_id) {
      return (
        <div className="mx-auto max-w-2xl px-4 py-8">
          <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
          <p className="mt-2 text-slate-600">
            Your account is not linked to a provider organization yet. Contact your administrator.
          </p>
          <ProviderDashboardClient partner={null} />
        </div>
      );
    }
    const supabase = await createClient();
    const { data: partner } = await supabase
      .from("partners")
      .select("id, name, logo_url, primary_color, accent_color, cta_consult_url, cta_retest_url, enabled_modules")
      .eq("id", appUser.profile.partner_id)
      .single();
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your company branding and account. Changes apply to your branded app.
        </p>
        <ProviderDashboardClient partner={partner} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Admin dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Quick links to manage your program for {appUser.partnerName}.
        </p>
      </div>

      <AdminInviteAdminSection currentUserId={appUser.id} />

      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href="/admin-portal/data-entry"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Data Entry</h2>
          <p className="mt-1 text-xs text-slate-600">
            Enter one unified marker panel for each test date, with fold values and sample metadata.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Data Entry →</p>
        </Link>

        <Link
          href="/admin-portal/panels"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Panels</h2>
          <p className="mt-1 text-xs text-slate-600">
            View all saved panel results, search and sort, edit metadata and marker folds, or export a PDF.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Panels →</p>
        </Link>

        <Link
          href="/admin-portal/individuals"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Individuals</h2>
          <p className="mt-1 text-xs text-slate-600">
            Create and manage individual accounts under each provider organization.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Individuals →</p>
        </Link>

        <Link
          href="/admin-portal/providers"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Providers</h2>
          <p className="mt-1 text-xs text-slate-600">
            Create and view provider accounts. Share the admin portal URL and credentials.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Providers →</p>
        </Link>

        <Link
          href="/admin-portal/markers"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Markers</h2>
          <p className="mt-1 text-xs text-slate-600">
            Manage the global marker library or import markers from the reference file.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Markers →</p>
        </Link>

        <Link
          href="/admin-portal/signals"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Signals</h2>
          <p className="mt-1 text-xs text-slate-600">
            Edit signal patterns: triggers, panel scope, summaries, and UI priority for patient headlines.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Signals →</p>
        </Link>

        <Link
          href="/admin-portal/interventions"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Interventions</h2>
          <p className="mt-1 text-xs text-slate-600">
            Intervention library for patient-facing guidance: categories, copy, imports, and partner overrides.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Interventions →</p>
        </Link>

        <Link
          href="/admin-portal/settings"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Settings</h2>
          <p className="mt-1 text-xs text-slate-600">
            Update your admin account password and other personal settings.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Settings →</p>
        </Link>
      </div>
    </div>
  );
}
