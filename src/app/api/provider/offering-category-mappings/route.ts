import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { MAPPING_RELEVANCE } from "@/lib/customIntervention/catalog";

function validRelevance(v: string): boolean {
  return (MAPPING_RELEVANCE as readonly string[]).includes(v);
}

export async function GET(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const { searchParams } = new URL(request.url);
  const offeringId = searchParams.get("offering_id")?.trim() ?? "";

  const supabase = await createClient();
  let q = supabase
    .from("provider_offering_category_mappings")
    .select("*")
    .eq("partner_id", appUser.profile.partner_id);
  if (offeringId) q = q.eq("offering_id", offeringId);
  const { data, error } = await q.order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, mappings: data ?? [] });
}

/** Replace all category mappings for one offering. Body: { offering_id, mappings: [{ category_id, subcategory_id?, relevance?, notes_md? }] } */
export async function PUT(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  let body: { offering_id?: string; mappings?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const offering_id = typeof body.offering_id === "string" ? body.offering_id.trim() : "";
  if (!offering_id) return NextResponse.json({ error: "offering_id required" }, { status: 400 });
  if (!Array.isArray(body.mappings)) {
    return NextResponse.json({ error: "mappings array required" }, { status: 400 });
  }

  const partner_id = appUser.profile.partner_id;
  const supabase = await createClient();

  const { data: off } = await supabase
    .from("provider_offerings")
    .select("id")
    .eq("id", offering_id)
    .eq("partner_id", partner_id)
    .maybeSingle();
  if (!off) return NextResponse.json({ error: "Offering not found" }, { status: 404 });

  const rows: {
    partner_id: string;
    offering_id: string;
    category_id: string;
    subcategory_id: string | null;
    relevance: string;
    notes_md: string | null;
  }[] = [];

  for (const m of body.mappings) {
    const mm = m as Record<string, unknown>;
    const category_id = typeof mm.category_id === "string" ? mm.category_id.trim() : "";
    if (!category_id) return NextResponse.json({ error: "Each mapping needs category_id" }, { status: 400 });
    const subcategory_id =
      mm.subcategory_id === null || mm.subcategory_id === undefined
        ? null
        : typeof mm.subcategory_id === "string"
          ? mm.subcategory_id.trim() || null
          : null;
    const relevance =
      typeof mm.relevance === "string" && validRelevance(mm.relevance) ? mm.relevance : "related";
    const notes_md =
      mm.notes_md === null ? null : typeof mm.notes_md === "string" ? mm.notes_md : null;
    rows.push({ partner_id, offering_id, category_id, subcategory_id, relevance, notes_md });
  }

  const { error: delErr } = await supabase
    .from("provider_offering_category_mappings")
    .delete()
    .eq("partner_id", partner_id)
    .eq("offering_id", offering_id);
  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 });

  if (rows.length > 0) {
    const { error: insErr } = await supabase.from("provider_offering_category_mappings").insert(rows);
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
