import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

function parseJson<T>(raw: unknown, field: string): T {
  if (raw == null) throw new Error(`${field} is required`);
  if (typeof raw === "object") return raw as T;
  if (typeof raw !== "string") throw new Error(`${field} must be JSON`);
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`${field}: invalid JSON`);
  }
}

/**
 * POST — create signal pattern. Admin only. Body matches signal_patterns columns (JSON fields as objects or JSON strings).
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const pattern_id = body.pattern_id;
  if (!pattern_id || typeof pattern_id !== "string") {
    return NextResponse.json({ error: "pattern_id is required" }, { status: 400 });
  }

  try {
    const row = {
      pattern_id,
      pattern_name: String(body.pattern_name ?? ""),
      panel_scope: parseJson(body.panel_scope, "panel_scope"),
      priority_tier: String(body.priority_tier ?? "important"),
      trigger_logic: parseJson(body.trigger_logic, "trigger_logic"),
      summary_plain: body.summary_plain != null ? String(body.summary_plain) : null,
      what_it_may_reflect: parseJson(body.what_it_may_reflect ?? "[]", "what_it_may_reflect"),
      common_contexts: parseJson(body.common_contexts ?? "[]", "common_contexts"),
      primary_domains: parseJson(body.primary_domains ?? "[]", "primary_domains"),
      secondary_domains: parseJson(body.secondary_domains ?? "[]", "secondary_domains"),
      education_only_categories: parseJson(body.education_only_categories ?? "[]", "education_only_categories"),
      cta_strength: body.cta_strength != null ? String(body.cta_strength) : null,
      retest_window: body.retest_window != null ? String(body.retest_window) : null,
      ui_priority: Number(body.ui_priority ?? 0),
      suppression_rules: parseJson(body.suppression_rules ?? "[]", "suppression_rules"),
      tags: parseJson(body.tags ?? "[]", "tags"),
    };

    const supabase = await createClient();
    const { error } = await supabase.from("signal_patterns").insert(row);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, pattern_id });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Invalid payload";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
