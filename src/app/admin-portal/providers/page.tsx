import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { AdminDashboardClient } from "../dashboard/AdminDashboardClient";

export default async function AdminProvidersPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const supabase = await createClient();
  const { data: providers } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("partner_id", appUser.profile.partner_id)
    .eq("role", "provider")
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-xl font-bold text-slate-900">Providers</h1>
      <p className="mt-1 text-sm text-slate-600">
        Create and review provider accounts for {appUser.partnerName}. Share the admin portal URL and credentials
        with new providers.
      </p>
      <AdminDashboardClient partnerName={appUser.partnerName} providers={providers ?? []} />
    </div>
  );
}

