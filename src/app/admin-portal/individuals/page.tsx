import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminIndividualsClient } from "./AdminIndividualsClient";

export default async function AdminIndividualsPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const admin = createAdminClient();
  const { data: partners } = await admin
    .from("partners")
    .select("id, name, slug")
    .order("name", { ascending: true });

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-xl font-bold text-slate-900">Individuals</h1>
      <p className="mt-1 text-sm text-slate-600">
        Create and manage individual accounts under each provider organization. Data entry and PDF upload require
        selecting the correct organization.
      </p>
      <AdminIndividualsClient partners={partners ?? []} />
    </div>
  );
}
