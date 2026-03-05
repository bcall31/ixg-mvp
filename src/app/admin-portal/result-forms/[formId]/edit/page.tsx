import { notFound, redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { ResultFormEditClient } from "./ResultFormEditClient";

interface PageProps {
  params: Promise<{ formId: string }>;
}

export default async function ResultFormEditPage({ params }: PageProps) {
  const { formId } = await params;
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const supabase = await createClient();
  const { data: form } = await supabase
    .from("report_forms")
    .select("id, name, type")
    .eq("id", formId)
    .single();

  if (!form) {
    notFound();
  }

  const { data: markers } = await supabase
    .from("markers")
    .select("id, name, description")
    .order("name", { ascending: true });

  const { data: mappings } = await supabase
    .from("marker_map")
    .select("id, marker_id, sort_order")
    .eq("report_form_id", formId)
    .order("sort_order", { ascending: true });

  return (
    <ResultFormEditClient
      form={form as { id: string; name: string; type: number }}
      markers={(markers ?? []) as { id: string; name: string; description: string | null }[]}
      initialMappings={
        (mappings ?? []) as { id: string; marker_id: string; sort_order: number }[]
      }
    />
  );
}

