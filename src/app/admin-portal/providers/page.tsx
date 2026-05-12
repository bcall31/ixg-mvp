import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminProvidersClient } from "./AdminProvidersClient";

export default async function AdminProvidersPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const admin = createAdminClient();
  const [{ data: partners }, { data: providerTypes }] = await Promise.all([
    admin
    .from("partners")
    .select(
      "id, name, slug, logo_url, primary_color, accent_color, cta_consult_url, cta_retest_url, enabled_modules, provider_type_key"
    )
    .order("created_at", { ascending: false }),
    admin
      .from("provider_types")
      .select("key, label, sort_order, is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-xl font-bold text-slate-900">Providers</h1>
      <p className="mt-1 text-sm text-slate-600">
        Manage provider organizations. Creating a provider will also create its primary provider account.
      </p>
      <AdminProvidersClient partners={partners ?? []} providerTypes={providerTypes ?? []} />
    </div>
  );
}

