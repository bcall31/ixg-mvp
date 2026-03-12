import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { InterventionsClient } from "./InterventionsClient";

export type InterventionRow = {
  id: string;
  partner_id: string | null;
  category_id: string;
  subcategory_id: string | null;
  label: string | null;
  bullets: string[];
  disclaimer_md: string | null;
  is_active: boolean;
  sort_order: number;
};

export type InterventionCategoryRow = {
  id: string;
  label: string;
  sort_order: number;
};

export type InterventionSubcategoryRow = {
  id: string;
  category_id: string;
  sub_id: string;
  label: string;
  sort_order: number;
};

export type PartnerRow = {
  id: string;
  name: string;
  slug: string;
};

export default async function InterventionsPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const supabase = await createClient();

  const [interventionsRes, categoriesRes, subcategoriesRes, partnersRes] = await Promise.all([
    supabase
      .from("interventions")
      .select("id, partner_id, category_id, subcategory_id, label, bullets, disclaimer_md, is_active, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("intervention_categories")
      .select("id, label, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("intervention_subcategories")
      .select("id, category_id, sub_id, label, sort_order")
      .order("category_id")
      .order("sort_order", { ascending: true }),
    supabase.from("partners").select("id, name, slug").order("name", { ascending: true }),
  ]);

  const interventions = (interventionsRes.data ?? []) as InterventionRow[];
  const categories = (categoriesRes.data ?? []) as InterventionCategoryRow[];
  const subcategories = (subcategoriesRes.data ?? []) as InterventionSubcategoryRow[];
  const partners = (partnersRes.data ?? []) as PartnerRow[];

  return (
    <InterventionsClient
      initialInterventions={interventions}
      categories={categories}
      subcategories={subcategories}
      partners={partners}
    />
  );
}
