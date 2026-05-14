import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { INGREDIENT_TYPES } from "@/lib/customIntervention/catalog";

function validIngredientType(v: string | null): boolean {
  if (v === null) return true;
  return (INGREDIENT_TYPES as readonly string[]).includes(v);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ ingredientId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const { ingredientId } = await params;
  if (!ingredientId) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
    }
    updates.name = body.name.trim();
  }
  if ("ingredient_type" in body) {
    if (body.ingredient_type === null) updates.ingredient_type = null;
    else if (typeof body.ingredient_type === "string") {
      const t = body.ingredient_type.trim();
      updates.ingredient_type = t === "" ? null : t;
      if (updates.ingredient_type && !validIngredientType(updates.ingredient_type as string)) {
        return NextResponse.json({ error: "invalid ingredient_type" }, { status: 400 });
      }
    } else return NextResponse.json({ error: "ingredient_type invalid" }, { status: 400 });
  }
  if ("aliases" in body) {
    if (!Array.isArray(body.aliases)) {
      return NextResponse.json({ error: "aliases must be array" }, { status: 400 });
    }
    updates.aliases = body.aliases.filter((a) => typeof a === "string" && a.trim()).map((a) => (a as string).trim());
  }
  for (const key of ["educational_description_md", "internal_notes_md", "safety_notes_md"] as const) {
    if (key in body) {
      if (body[key] === null) updates[key] = null;
      else if (typeof body[key] === "string") updates[key] = body[key];
      else return NextResponse.json({ error: `${key} invalid` }, { status: 400 });
    }
  }
  if ("patient_visible" in body) {
    if (typeof body.patient_visible !== "boolean") {
      return NextResponse.json({ error: "patient_visible must be boolean" }, { status: 400 });
    }
    updates.patient_visible = body.patient_visible;
  }
  if ("do_not_show_patient" in body) {
    if (typeof body.do_not_show_patient !== "boolean") {
      return NextResponse.json({ error: "do_not_show_patient must be boolean" }, { status: 400 });
    }
    updates.do_not_show_patient = body.do_not_show_patient;
  }
  if ("status" in body) {
    if (typeof body.status !== "string" || !body.status.trim()) {
      return NextResponse.json({ error: "status invalid" }, { status: 400 });
    }
    updates.status = body.status.trim();
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields" }, { status: 400 });
  }
  updates.updated_at = new Date().toISOString();

  const supabase = await createClient();
  const { error } = await supabase
    .from("provider_ingredients")
    .update(updates)
    .eq("id", ingredientId)
    .eq("partner_id", appUser.profile.partner_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ ingredientId: string }> }) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "provider") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  if (!appUser.profile.partner_id) {
    return NextResponse.json({ error: "No partner organization" }, { status: 400 });
  }
  const { ingredientId } = await params;
  if (!ingredientId) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const supabase = await createClient();
  const { error } = await supabase
    .from("provider_ingredients")
    .delete()
    .eq("id", ingredientId)
    .eq("partner_id", appUser.profile.partner_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
