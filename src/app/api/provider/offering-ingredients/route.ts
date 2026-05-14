import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const offeringId = new URL(request.url).searchParams.get("offering_id")?.trim() ?? "";
  if (!offeringId) return NextResponse.json({ error: "offering_id query required" }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("provider_offering_ingredients")
    .select("offering_id, ingredient_id, sort_order")
    .eq("partner_id", appUser.profile.partner_id)
    .eq("offering_id", offeringId)
    .order("sort_order", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, links: data ?? [] });
}

/** Link or unlink ingredients to an offering. */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  let body: { offering_id?: string; ingredient_id?: string; sort_order?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const offering_id = typeof body.offering_id === "string" ? body.offering_id.trim() : "";
  const ingredient_id = typeof body.ingredient_id === "string" ? body.ingredient_id.trim() : "";
  if (!offering_id || !ingredient_id) {
    return NextResponse.json({ error: "offering_id and ingredient_id required" }, { status: 400 });
  }
  const sort_order = typeof body.sort_order === "number" && Number.isFinite(body.sort_order) ? body.sort_order : 0;

  const supabase = await createClient();
  const partner_id = appUser.profile.partner_id;

  const { data: off } = await supabase
    .from("provider_offerings")
    .select("id")
    .eq("id", offering_id)
    .eq("partner_id", partner_id)
    .maybeSingle();
  if (!off) return NextResponse.json({ error: "Offering not found" }, { status: 404 });

  const { data: ing } = await supabase
    .from("provider_ingredients")
    .select("id")
    .eq("id", ingredient_id)
    .eq("partner_id", partner_id)
    .maybeSingle();
  if (!ing) return NextResponse.json({ error: "Ingredient not found" }, { status: 404 });

  const { error } = await supabase.from("provider_offering_ingredients").insert({
      partner_id,
      offering_id,
      ingredient_id,
      sort_order,
    });
  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Already linked" }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  let body: { offering_id?: string; ingredient_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const offering_id = typeof body.offering_id === "string" ? body.offering_id.trim() : "";
  const ingredient_id = typeof body.ingredient_id === "string" ? body.ingredient_id.trim() : "";
  if (!offering_id || !ingredient_id) {
    return NextResponse.json({ error: "offering_id and ingredient_id required" }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("provider_offering_ingredients")
    .delete()
    .eq("partner_id", appUser.profile.partner_id)
    .eq("offering_id", offering_id)
    .eq("ingredient_id", ingredient_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
