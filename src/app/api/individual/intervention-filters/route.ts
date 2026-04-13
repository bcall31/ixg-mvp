import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { InterventionFiltersState } from "@/lib/supplementationInterventionsCore";

function parseBody(body: unknown): Partial<InterventionFiltersState> | null {
  if (!body || typeof body !== "object") return null;
  const o = body as Record<string, unknown>;
  const out: Partial<InterventionFiltersState> = {};
  if (typeof o.oral_supplementation === "boolean") out.oral_supplementation = o.oral_supplementation;
  if (typeof o.iv_therapy === "boolean") out.iv_therapy = o.iv_therapy;
  if (typeof o.include_emerging === "boolean") out.include_emerging = o.include_emerging;
  return Object.keys(out).length ? out : null;
}

/**
 * PATCH saved modality / evidence preferences for supplementation UI (profiles.intervention_filters).
 */
export async function PATCH(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "patient") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const partial = parseBody(body);
  if (!partial) {
    return NextResponse.json({ error: "Provide at least one boolean: oral_supplementation, iv_therapy, include_emerging" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: row, error: readErr } = await supabase
    .from("profiles")
    .select("intervention_filters")
    .eq("id", appUser.id)
    .maybeSingle();

  if (readErr) {
    return NextResponse.json({ error: readErr.message }, { status: 400 });
  }

  const prev =
    row?.intervention_filters && typeof row.intervention_filters === "object"
      ? (row.intervention_filters as Record<string, unknown>)
      : {};

  const next = {
    oral_supplementation: typeof prev.oral_supplementation === "boolean" ? prev.oral_supplementation : true,
    iv_therapy: typeof prev.iv_therapy === "boolean" ? prev.iv_therapy : false,
    include_emerging: typeof prev.include_emerging === "boolean" ? prev.include_emerging : false,
    ...partial,
  };

  const { error: updErr } = await supabase
    .from("profiles")
    .update({ intervention_filters: next })
    .eq("id", appUser.id);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, intervention_filters: next });
}
