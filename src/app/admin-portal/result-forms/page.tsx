import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { ResultFormsClient } from "./ResultFormsClient";

export default async function ResultFormsPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const supabase = await createClient();
  const { data: forms } = await supabase
    .from("report_forms")
    .select("id, name, type")
    .order("created_at", { ascending: true });

  return (
    <ResultFormsClient
      initialForms={(forms ?? []) as { id: string; name: string; type: number }[]}
    />
  );
}

