import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { ProviderDashboardClient } from "@/app/provider-portal/dashboard/ProviderDashboardClient";

export default async function ProviderSettingsPage() {
  const appUser = await getAppUser();
  if (!appUser) {
    redirect("/sign-in?next=/app/provider");
  }
  if (appUser.profile.role !== "provider") {
    redirect("/app");
  }
  if (!appUser.profile.partner_id) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-xl font-bold text-slate-900">Provider settings</h1>
        <p className="mt-2 text-slate-600">
          Your account is not linked to a provider organization yet. Contact your administrator.
        </p>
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
      <h1 className="text-xl font-bold text-slate-900">Provider settings</h1>
      <p className="mt-1 text-sm text-slate-600">
        Manage your branding, logo, and CTA links. These settings control how patients see your program.
      </p>
      <ProviderDashboardClient partner={partner} />
    </div>
  );
}

