import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { tryGetIxgDefaultPartnerId } from "@/lib/ixgPartner";
import { createClient } from "@/lib/supabase/server";
import { DataEntryClient } from "./DataEntryClient";

export default async function DataEntryPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const supabase = await createClient();

  // Try to include reference_range, but gracefully fall back if the column
  // hasn't been added yet so markers still load.
  const { data: markersWithRange, error: markersErr } = await supabase
    .from("markers")
    .select("id, name, description, reference_range")
    .order("name", { ascending: true });

  let markers = markersWithRange;
  if (markersErr) {
    const { data: markersFallback } = await supabase
      .from("markers")
      .select("id, name, description")
      .order("name", { ascending: true });
    markers = markersFallback as any;
  }

  const { data: mappings } = await supabase
    .from("marker_map")
    .select("id, report_form_id, marker_id, sort_order")
    .order("sort_order", { ascending: true });

  const { data: partners } = await supabase
    .from("partners")
    .select("id, name")
    .order("name", { ascending: true });

  const ixgPartnerId = tryGetIxgDefaultPartnerId() ?? null;

  return (
    <DataEntryClient
      ixgPartnerId={ixgPartnerId}
      partners={(partners ?? []) as { id: string; name: string }[]}
      markers={
        (markers ?? []) as {
          id: string;
          name: string;
          description: string | null;
          reference_range: string | null;
        }[]
      }
      mappings={
        (mappings ?? []) as {
          id: string;
          report_form_id: string;
          marker_id: string;
          sort_order: number;
        }[]
      }
    />
  );
}
