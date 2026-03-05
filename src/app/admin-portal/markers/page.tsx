import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { MarkersClient } from "./MarkersClient";

export default async function MarkersPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const supabase = await createClient();
  const { data: markers } = await supabase
    .from("markers")
    .select("id, name, description, reference_range")
    .order("name", { ascending: true });

  return (
    <MarkersClient
      initialMarkers={
        (markers ?? []) as {
          id: string;
          name: string;
          description: string | null;
          reference_range: string | null;
        }[]
      }
    />
  );
}

