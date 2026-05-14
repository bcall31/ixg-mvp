import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { INGREDIENT_TYPES } from "@/lib/customIntervention/catalog";

function validIngredientType(v: string | null): boolean {
  if (v === null) return true;
  return (INGREDIENT_TYPES as readonly string[]).includes(v);
}

export async function GET() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("provider_ingredients")
    .select("*")
    .eq("partner_id", appUser.profile.partner_id)
    .order("name", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, ingredients: data ?? [] });
}

export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  let ingredient_type: string | null = null;
  if ("ingredient_type" in body) {
    if (body.ingredient_type === null) ingredient_type = null;
    else if (typeof body.ingredient_type === "string") {
      const t = body.ingredient_type.trim();
      ingredient_type = t === "" ? null : t;
      if (ingredient_type && !validIngredientType(ingredient_type)) {
        return NextResponse.json({ error: "invalid ingredient_type" }, { status: 400 });
      }
    } else {
      return NextResponse.json({ error: "ingredient_type invalid" }, { status: 400 });
    }
  }

  let aliases: string[] = [];
  if ("aliases" in body) {
    if (Array.isArray(body.aliases)) {
      aliases = body.aliases.filter((a) => typeof a === "string" && a.trim()).map((a) => (a as string).trim());
    } else if (typeof body.aliases === "string") {
      aliases = body.aliases
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  const row = {
    partner_id: appUser.profile.partner_id,
    name,
    ingredient_type,
    aliases,
    educational_description_md:
      body.educational_description_md === null
        ? null
        : typeof body.educational_description_md === "string"
          ? body.educational_description_md
          : null,
    internal_notes_md:
      body.internal_notes_md === null
        ? null
        : typeof body.internal_notes_md === "string"
          ? body.internal_notes_md
          : null,
    safety_notes_md:
      body.safety_notes_md === null
        ? null
        : typeof body.safety_notes_md === "string"
          ? body.safety_notes_md
          : null,
    patient_visible: typeof body.patient_visible === "boolean" ? body.patient_visible : false,
    do_not_show_patient: typeof body.do_not_show_patient === "boolean" ? body.do_not_show_patient : false,
    status: typeof body.status === "string" && body.status.trim() ? body.status.trim() : "active",
    updated_at: new Date().toISOString(),
  };

  const supabase = await createClient();
  const { data, error } = await supabase.from("provider_ingredients").insert(row).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, id: data?.id });
}
