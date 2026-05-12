import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminProvidersClient } from "./AdminProvidersClient";

const PARTNERS_FULL_SELECT =
  "id, name, slug, logo_url, primary_color, accent_color, cta_consult_url, cta_retest_url, enabled_modules, provider_type_key";

const PARTNERS_BASE_SELECT =
  "id, name, slug, logo_url, primary_color, accent_color, cta_consult_url, cta_retest_url, enabled_modules";

export default async function AdminProvidersPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const admin = createAdminClient();

  let partners: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    primary_color: string;
    accent_color: string | null;
    cta_consult_url: string | null;
    cta_retest_url: string | null;
    enabled_modules: string[] | null;
    provider_type_key?: string | null;
  }[] = [];

  let schemaWarning: string | null = null;

  const fullPartners = await admin
    .from("partners")
    .select(PARTNERS_FULL_SELECT)
    .order("created_at", { ascending: false });

  if (fullPartners.error) {
    console.warn("[admin-portal/providers] partners select with provider_type_key failed:", fullPartners.error);
    const basic = await admin
      .from("partners")
      .select(PARTNERS_BASE_SELECT)
      .order("created_at", { ascending: false });
    if (basic.error) {
      schemaWarning = `Could not load organizations: ${basic.error.message}. Check SUPABASE_SERVICE_ROLE_KEY and that this project matches your app URL.`;
      partners = [];
    } else {
      partners = (basic.data ?? []).map((row) => ({
        ...row,
        provider_type_key: null,
      }));
      schemaWarning =
        "This database is missing `partners.provider_type_key` (run migration `031_provider_types_and_partner_type.sql`). Organizations are listed without provider type until migrations are applied.";
    }
  } else {
    partners = (fullPartners.data ?? []) as typeof partners;
  }

  const typesRes = await admin
    .from("provider_types")
    .select("key, label, sort_order, is_active")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  let providerTypes = typesRes.data ?? [];
  if (typesRes.error) {
    console.warn("[admin-portal/providers] provider_types select failed:", typesRes.error);
    providerTypes = [];
    const extra =
      "Could not load `provider_types` (run migration 031). The create form will not list types until the table exists.";
    schemaWarning = schemaWarning ? `${schemaWarning} ${extra}` : extra;
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-xl font-bold text-slate-900">Providers</h1>
      <p className="mt-1 text-sm text-slate-600">
        Manage provider organizations. Creating a provider will also create its primary provider account.
      </p>
      <AdminProvidersClient
        partners={partners}
        providerTypes={providerTypes}
        schemaWarning={schemaWarning}
      />
    </div>
  );
}
