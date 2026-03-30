import { createClient } from "@/lib/supabase/server";
import type { PanelResultView } from "@/lib/data";

export { OPTIMIZATION_PLAN_TITLE_MAX } from "@/lib/optimizationPlanConstants";

export const DEFAULT_GUIDANCE_DISCLAIMER =
  "Educational guidance only—not medical advice, diagnosis, or treatment. Discuss changes with your healthcare provider.";

/** intervention_categories.id from intervention-library seed; used for provider-authored free-text plans. */
export const PROVIDER_OPTIMIZATION_PLAN_CATEGORY_ID = "partner_services";

export type OptimizationPlanSummary = {
  title: string | null;
  contentMd: string;
  disclaimerMd: string | null;
};

export type ProviderOptimizationInboxRow = {
  planId: string;
  panelResultId: string;
  title: string | null;
  individualName: string | null;
  individualUserId: string;
  /** Calendar day label for the test (report date or panel created). */
  dayLabel: string;
  updatedAt: string;
  snippet: string;
};

function snippetFromMd(md: string, maxLen = 120): string {
  const t = md.replace(/[#*`_[\]]/g, "").replace(/\s+/g, " ").trim();
  if (t.length <= maxLen) return t;
  return `${t.slice(0, maxLen)}…`;
}

export type OptimizationPlanItemView = {
  id: string;
  category_id: string;
  category_label: string;
  subcategory_id: string | null;
  subcategory_label: string | null;
  content_md: string;
  sort_order: number;
};

export type OptimizationPlanDetailView = {
  id: string;
  panel_result_id: string;
  title: string | null;
  disclaimer_md: string | null;
  created_at: string;
  items: OptimizationPlanItemView[];
};

/** Sort key: report_date first, then created_at */
export function panelResultSortKey(r: { report_date: string | null; created_at: string }): number {
  const d = r.report_date || r.created_at;
  return new Date(d).getTime();
}

/**
 * For each panel result id, whether an active optimization plan exists.
 */
export async function getGuidanceFlagsForResults(
  resultIds: string[]
): Promise<Map<string, boolean>> {
  const map = new Map<string, boolean>();
  if (!resultIds.length) return map;
  const supabase = await createClient();
  const { data } = await supabase
    .from("optimization_plans")
    .select("panel_result_id")
    .in("panel_result_id", resultIds)
    .eq("status", "active");
  for (const id of resultIds) map.set(id, false);
  for (const row of data ?? []) {
    if (row.panel_result_id) map.set(row.panel_result_id, true);
  }
  return map;
}

/**
 * For each panel result id, whether this patient already requested a plan.
 */
export async function getPlanRequestFlagsForResults(
  individualUserId: string,
  resultIds: string[]
): Promise<Map<string, boolean>> {
  const map = new Map<string, boolean>();
  for (const id of resultIds) map.set(id, false);
  if (!resultIds.length) return map;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("panel_result_id")
    .eq("recipient_id", individualUserId)
    .eq("kind", "optimization_plan_request_submitted")
    .in("panel_result_id", resultIds);

  // If notifications schema isn't migrated yet, fail soft and keep all flags false.
  if (error) return map;

  for (const row of data ?? []) {
    if (row.panel_result_id) map.set(row.panel_result_id, true);
  }
  return map;
}

/**
 * Active plan body text per panel result (for provider portal read-only preview).
 */
export async function getActiveOptimizationPlanSummariesForPanelResults(
  resultIds: string[]
): Promise<Map<string, OptimizationPlanSummary>> {
  const map = new Map<string, OptimizationPlanSummary>();
  if (!resultIds.length) return map;

  const supabase = await createClient();
  const { data: plans } = await supabase
    .from("optimization_plans")
    .select("id, panel_result_id, title, disclaimer_md")
    .in("panel_result_id", resultIds)
    .eq("status", "active");

  if (!plans?.length) return map;

  const planIds = plans.map((p) => p.id);
  const { data: itemRows } = await supabase
    .from("optimization_plan_items")
    .select("optimization_plan_id, content_md, sort_order")
    .in("optimization_plan_id", planIds)
    .order("sort_order", { ascending: true });

  const byPlan = new Map<string, string[]>();
  for (const row of itemRows ?? []) {
    const list = byPlan.get(row.optimization_plan_id) ?? [];
    list.push((row.content_md ?? "").trim());
    byPlan.set(row.optimization_plan_id, list);
  }

  for (const plan of plans) {
    const parts = byPlan.get(plan.id) ?? [];
    const contentMd = parts.filter(Boolean).join("\n\n").trim();
    map.set(plan.panel_result_id, {
      title: plan.title ?? null,
      contentMd: contentMd || "(No guidance text yet.)",
      disclaimerMd: plan.disclaimer_md,
    });
  }

  return map;
}

/**
 * Active plan + items for a panel result (patient must own result — enforced by RLS).
 */
export async function getActiveOptimizationPlanForPanelResult(
  panelResultId: string
): Promise<OptimizationPlanDetailView | null> {
  const supabase = await createClient();
  const { data: plan } = await supabase
    .from("optimization_plans")
    .select("id, panel_result_id, title, disclaimer_md, created_at")
    .eq("panel_result_id", panelResultId)
    .eq("status", "active")
    .maybeSingle();

  if (!plan) return null;

  const { data: itemRows } = await supabase
    .from("optimization_plan_items")
    .select("id, category_id, subcategory_id, content_md, sort_order")
    .eq("optimization_plan_id", plan.id)
    .order("sort_order", { ascending: true });

  if (!itemRows?.length) {
    return {
      id: plan.id,
      panel_result_id: plan.panel_result_id,
      title: plan.title,
      disclaimer_md: plan.disclaimer_md,
      created_at: plan.created_at,
      items: [],
    };
  }

  const catIds = Array.from(new Set(itemRows.map((r) => r.category_id)));
  const subIds = Array.from(
    new Set(itemRows.map((r) => r.subcategory_id).filter(Boolean) as string[])
  );

  const { data: cats } = await supabase
    .from("intervention_categories")
    .select("id, label")
    .in("id", catIds);

  const { data: subs } = subIds.length
    ? await supabase.from("intervention_subcategories").select("id, label").in("id", subIds)
    : { data: [] as { id: string; label: string }[] };

  const catMap = new Map((cats ?? []).map((c) => [c.id, c.label]));
  const subMap = new Map((subs ?? []).map((s) => [s.id, s.label]));

  const items: OptimizationPlanItemView[] = itemRows.map((row) => ({
    id: row.id,
    category_id: row.category_id,
    category_label: catMap.get(row.category_id) ?? row.category_id,
    subcategory_id: row.subcategory_id,
    subcategory_label: row.subcategory_id ? subMap.get(row.subcategory_id) ?? null : null,
    content_md: row.content_md ?? "",
    sort_order: row.sort_order ?? 0,
  }));

  return {
    id: plan.id,
    panel_result_id: plan.panel_result_id,
    title: plan.title,
    disclaimer_md: plan.disclaimer_md,
    created_at: plan.created_at,
    items,
  };
}

export function sortPanelResultsByTestDateDesc(results: PanelResultView[]): PanelResultView[] {
  return [...results].sort((a, b) => panelResultSortKey(b) - panelResultSortKey(a));
}

/**
 * All active optimization plans for a partner (provider inbox). Newest activity first.
 */
export async function getProviderOptimizationPlanInbox(partnerId: string): Promise<ProviderOptimizationInboxRow[]> {
  const supabase = await createClient();
  const { data: plans, error } = await supabase
    .from("optimization_plans")
    .select("id, panel_result_id, title, user_id, updated_at, panel_results(report_date, created_at)")
    .eq("partner_id", partnerId)
    .eq("status", "active")
    .order("updated_at", { ascending: false });

  if (error || !plans?.length) {
    return [];
  }

  const userIds = Array.from(new Set(plans.map((p) => p.user_id as string)));
  const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", userIds);
  const nameById = new Map((profs ?? []).map((r) => [r.id as string, r.full_name as string | null]));

  const planIds = plans.map((p) => p.id as string);
  const { data: itemRows } = await supabase
    .from("optimization_plan_items")
    .select("optimization_plan_id, content_md, sort_order")
    .in("optimization_plan_id", planIds)
    .order("sort_order", { ascending: true });

  const firstContentByPlan = new Map<string, string>();
  for (const row of itemRows ?? []) {
    const pid = row.optimization_plan_id as string;
    if (!firstContentByPlan.has(pid)) {
      firstContentByPlan.set(pid, (row.content_md ?? "").trim());
    }
  }

  const rows: ProviderOptimizationInboxRow[] = [];
  for (const p of plans as Record<string, unknown>[]) {
    const planId = p.id as string;
    const panelResultId = p.panel_result_id as string;
    const uid = p.user_id as string;
    const pr = p.panel_results as { report_date: string | null; created_at: string } | null | undefined;
    const reportDate = pr?.report_date;
    const created = pr?.created_at;
    const d = new Date(reportDate || created || (p.updated_at as string));
    const dayLabel = d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const raw = firstContentByPlan.get(planId) ?? "";
    rows.push({
      planId,
      panelResultId,
      title: (p.title as string | null) ?? null,
      individualName: nameById.get(uid) ?? null,
      individualUserId: uid,
      dayLabel,
      updatedAt: p.updated_at as string,
      snippet: raw ? snippetFromMd(raw) : "—",
    });
  }

  return rows;
}
