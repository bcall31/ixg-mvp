import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";

export default async function AdminPortalDashboardPage() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    redirect("/app");
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Admin dashboard</h1>
        <p className="mt-1 text-sm text-slate-600">
          Quick links to manage your program for {appUser.partnerName}.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Link
          href="/admin-portal/providers"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Providers</h2>
          <p className="mt-1 text-xs text-slate-600">
            Create and view provider accounts. Share the provider portal URL and credentials.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Providers →</p>
        </Link>

        <Link
          href="/admin-portal/result-forms"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand/40 hover:bg-slate-50"
        >
          <h2 className="text-sm font-semibold text-slate-800">Result forms</h2>
          <p className="mt-1 text-xs text-slate-600">
            Review the APX, TAI, and WLR report forms and manage how markers attach to each.
          </p>
          <p className="mt-3 text-xs font-medium text-brand">Go to Result Forms →</p>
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
