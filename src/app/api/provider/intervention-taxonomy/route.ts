import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

/** Read-only taxonomy for mapping offerings (authenticated provider or admin). */
export async function GET() {
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const supabase = await createClient();
  const [{ data: categories, error: cErr }, { data: subcategories, error: sErr }] = await Promise.all([
    supabase.from("intervention_categories").select("id, label, sort_order").order("sort_order", { ascending: true }),
    supabase
      .from("intervention_subcategories")
      .select("id, category_id, sub_id, label, sort_order")
      .order("sort_order", { ascending: true }),
  ]);

  if (cErr) {
    return NextResponse.json({ error: cErr.message }, { status: 400 });
  }
  if (sErr) {
    return NextResponse.json({ error: sErr.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    categories: categories ?? [],
    subcategories: subcategories ?? [],
  });
}
