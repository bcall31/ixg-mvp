import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_GUIDANCE_DISCLAIMER,
  PROVIDER_OPTIMIZATION_PLAN_CATEGORY_ID,
} from "@/lib/optimizationPlans";
import { OPTIMIZATION_PLAN_TITLE_MAX } from "@/lib/optimizationPlanConstants";
import { emailPatientOptimizationPlanPublished } from "@/lib/postmark/workflows";

type ItemInput = {
  category_id: string;
  subcategory_id?: string | null;
  content_md?: string;
  sort_order?: number;
};

/**
 * POST: Create a new active optimization plan for a panel result.
 * Archives any existing active plan for that panel result (versioning).
 * Body: { panel_result_id, title?, disclaimer_md?, items: ItemInput[] }
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  const role = appUser?.profile.role;
  if (!appUser || (role !== "provider" && role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "Account must belong to a partner organization" }, { status: 400 });
  }

  let body: {
    panel_result_id?: string;
    title?: string | null;
    disclaimer_md?: string | null;
    /** Single free-text plan (provider portal); stored as one intervention category row. */
    content_md?: string | null;
    items?: ItemInput[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const panelResultId = body.panel_result_id;
  if (!panelResultId || typeof panelResultId !== "string") {
    return NextResponse.json({ error: "panel_result_id is required" }, { status: 400 });
  }

  const supabase = await createClient();

  const { data: pr, error: prErr } = await supabase
    .from("panel_results")
    .select("id, user_id, report_date, created_at")
    .eq("id", panelResultId)
    .single();

  if (prErr || !pr?.user_id) {
    return NextResponse.json({ error: "Panel result not found" }, { status: 404 });
  }

  const { data: individualProfile } = await supabase
    .from("profiles")
    .select("id, partner_id")
    .eq("id", pr.user_id)
    .single();

  if (!individualProfile || individualProfile.partner_id !== partnerId) {
    return NextResponse.json(
      { error: "This result is not for a patient in your organization" },
      { status: 403 }
    );
  }

  let filteredItems: ItemInput[] = [];
  const items = Array.isArray(body.items) ? body.items : [];
  const fromGrid = items.filter(
    (i) => i.category_id && typeof i.category_id === "string" && (i.content_md ?? "").trim().length > 0
  );
  if (fromGrid.length) {
    filteredItems = fromGrid;
  } else if (typeof body.content_md === "string" && body.content_md.trim().length > 0) {
    filteredItems = [
      {
        category_id: PROVIDER_OPTIMIZATION_PLAN_CATEGORY_ID,
        content_md: body.content_md.trim(),
        sort_order: 0,
      },
    ];
  }

  if (!filteredItems.length) {
    return NextResponse.json(
      { error: "Add guidance for at least one category (non-empty content)" },
      { status: 400 }
    );
  }

  await supabase
    .from("optimization_plans")
    .update({ status: "archived", updated_at: new Date().toISOString() })
    .eq("panel_result_id", panelResultId)
    .eq("status", "active");

  const disclaimer =
    typeof body.disclaimer_md === "string" && body.disclaimer_md.trim()
      ? body.disclaimer_md.trim()
      : DEFAULT_GUIDANCE_DISCLAIMER;

  const { data: plan, error: planErr } = await supabase
    .from("optimization_plans")
    .insert({
      panel_result_id: panelResultId,
      partner_id: partnerId,
      user_id: pr.user_id,
      provider_user_id: appUser.id,
      status: "active",
      title: typeof body.title === "string" ? body.title.trim() || null : null,
      disclaimer_md: disclaimer,
    })
    .select("id")
    .single();

  if (planErr || !plan) {
    return NextResponse.json({ error: planErr?.message ?? "Failed to create plan" }, { status: 500 });
  }

  const rows = filteredItems.map((i, idx) => ({
    optimization_plan_id: plan.id,
    category_id: i.category_id,
    subcategory_id: i.subcategory_id && typeof i.subcategory_id === "string" ? i.subcategory_id : null,
    content_md: (i.content_md ?? "").trim(),
    sort_order: typeof i.sort_order === "number" ? i.sort_order : idx,
  }));

  const { error: itemsErr } = await supabase.from("optimization_plan_items").insert(rows);

  if (itemsErr) {
    await supabase.from("optimization_plans").delete().eq("id", plan.id);
    return NextResponse.json({ error: itemsErr.message }, { status: 500 });
  }

  // Best-effort patient notification for newly published guidance.
  try {
    const admin = createAdminClient();
    const dateLabel = new Date(pr.report_date || pr.created_at).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const title = "New optimization plan available";
    const bodyText = `Your provider published a new optimization plan for your ${dateLabel} test report.`;
    await admin.from("notifications").insert({
      recipient_id: pr.user_id,
      actor_id: appUser.id,
      kind: "optimization_plan_published",
      title,
      body: bodyText,
      panel_result_id: panelResultId,
    });
    await emailPatientOptimizationPlanPublished(admin, pr.user_id, {
      dateLabel,
      panelResultId,
      variant: "new",
      origin: new URL(request.url).origin,
    });
  } catch (e) {
    console.warn("Failed to create optimization plan notification or email patient", e);
  }

  return NextResponse.json({ id: plan.id });
}

/**
 * PATCH: Update active optimization plan title and/or provider free-text body for a panel result.
 * Body: { panel_result_id, title?, content_md? }
 */
export async function PATCH(request: Request) {
  const appUser = await getAppUser();
  const role = appUser?.profile.role;
  if (!appUser || (role !== "provider" && role !== "admin")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "Account must belong to a partner organization" }, { status: 400 });
  }

  let body: { panel_result_id?: string; title?: string | null; content_md?: string | null };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const panelResultId = body.panel_result_id;
  if (!panelResultId || typeof panelResultId !== "string") {
    return NextResponse.json({ error: "panel_result_id is required" }, { status: 400 });
  }

  const hasTitle = "title" in body;
  const hasContent = "content_md" in body && typeof body.content_md === "string";
  if (!hasTitle && !hasContent) {
    return NextResponse.json({ error: "Provide title and/or content_md" }, { status: 400 });
  }

  const supabase = await createClient();

  const { data: pr } = await supabase
    .from("panel_results")
    .select("id, user_id, report_date, created_at")
    .eq("id", panelResultId)
    .maybeSingle();

  if (!pr?.user_id) {
    return NextResponse.json({ error: "Panel result not found" }, { status: 404 });
  }

  const { data: individualProfile } = await supabase
    .from("profiles")
    .select("partner_id")
    .eq("id", pr.user_id)
    .maybeSingle();

  if (!individualProfile || individualProfile.partner_id !== partnerId) {
    return NextResponse.json({ error: "This result is not for a patient in your organization" }, { status: 403 });
  }

  const { data: plan } = await supabase
    .from("optimization_plans")
    .select("id")
    .eq("panel_result_id", panelResultId)
    .eq("status", "active")
    .maybeSingle();

  if (!plan?.id) {
    return NextResponse.json({ error: "No active optimization plan for this result" }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (hasTitle) {
    const raw = typeof body.title === "string" ? body.title.trim() : "";
    const title = raw.length === 0 ? null : raw.slice(0, OPTIMIZATION_PLAN_TITLE_MAX);
    const { error: tErr } = await supabase
      .from("optimization_plans")
      .update({ title, updated_at: now })
      .eq("id", plan.id);
    if (tErr) {
      return NextResponse.json({ error: tErr.message }, { status: 500 });
    }
  }

  if (hasContent) {
    const contentMd = (body.content_md ?? "").trim();
    if (!contentMd) {
      return NextResponse.json({ error: "content_md cannot be empty" }, { status: 400 });
    }
    const { data: items } = await supabase
      .from("optimization_plan_items")
      .select("id")
      .eq("optimization_plan_id", plan.id)
      .eq("category_id", PROVIDER_OPTIMIZATION_PLAN_CATEGORY_ID)
      .order("sort_order", { ascending: true })
      .limit(1);

    const itemId = items?.[0]?.id;
    if (!itemId) {
      return NextResponse.json(
        { error: "Plan has no editable provider text block; recreate from the patient screen." },
        { status: 400 }
      );
    }

    const { error: uErr } = await supabase
      .from("optimization_plan_items")
      .update({ content_md: contentMd, updated_at: now })
      .eq("id", itemId);

    if (uErr) {
      return NextResponse.json({ error: uErr.message }, { status: 500 });
    }

    await supabase.from("optimization_plans").update({ updated_at: now }).eq("id", plan.id);
  }

  try {
    const admin = createAdminClient();
    const dateLabel = new Date(pr.report_date || pr.created_at).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    await emailPatientOptimizationPlanPublished(admin, pr.user_id, {
      dateLabel,
      panelResultId,
      variant: "updated",
      origin: new URL(request.url).origin,
    });
  } catch (e) {
    console.warn("[optimization-plans PATCH] patient email failed", e);
  }

  return NextResponse.json({ ok: true });
}
