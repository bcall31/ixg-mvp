import { createClient } from "@/lib/supabase/server";
import type { PanelResultView } from "./data";
import { panelScoreFromMarkers, severityFromScore } from "./panelScore";

export interface InterventionItem {
  id: string;
  category_id: string;
  category_label: string;
  label: string | null;
  bullets: string[];
  disclaimer_md: string | null;
}

export interface ResultInterventions {
  items: InterventionItem[];
}

export type GetInterventionsOptions = {
  /** When provided (including empty), only categories in this allowlist remain after routing. Null = no filter. */
  allowedCategoryIds?: string[] | null;
};

/** Compute interventions for a given result and partner using score bands and band rules. */
export async function getInterventionsForResult(
  result: PanelResultView,
  partnerId: string | null,
  options?: GetInterventionsOptions
): Promise<ResultInterventions> {
  const supabase = await createClient();

  // 1) Compute highest severity band across all panels for routing rules
  const panelScores = result.panels.map((p) => panelScoreFromMarkers(p.markers));
  if (!panelScores.length) {
    return { items: [] };
  }
  const severities = panelScores.map((s) => severityFromScore(s));
  // Order severities from lowest to highest
  const severityRank: Record<string, number> = {
    in_range: 0,
    mild: 1,
    elevated: 2,
    high: 3,
  };
  let maxSeverity: keyof typeof severityRank = "in_range";
  for (const sev of severities) {
    if (severityRank[sev] > severityRank[maxSeverity]) {
      maxSeverity = sev;
    }
  }

  // Map severity to score_band_id (s_in_range, s_mild, s_elevated, s_high)
  const bandId =
    maxSeverity === "in_range"
      ? "s_in_range"
      : maxSeverity === "mild"
      ? "s_mild"
      : maxSeverity === "elevated"
      ? "s_elevated"
      : "s_high";

  // 2) Load band rule + categories
  const { data: bandRules } = await supabase
    .from("band_intervention_rules")
    .select("id, max_categories_to_show")
    .eq("score_band_id", bandId)
    .limit(1);

  if (!bandRules || !bandRules.length) {
    return { items: [] };
  }
  const rule = bandRules[0];

  const { data: bandCategories } = await supabase
    .from("band_rule_categories")
    .select("category_id, sort_order")
    .eq("band_rule_id", rule.id)
    .order("sort_order", { ascending: true });

  if (!bandCategories || !bandCategories.length) {
    return { items: [] };
  }

  const maxCategories =
    typeof rule.max_categories_to_show === "number" && rule.max_categories_to_show > 0
      ? rule.max_categories_to_show
      : bandCategories.length;

  let selectedCategoryIds = bandCategories
    .slice(0, maxCategories)
    .map((c) => c.category_id);

  const allowed = options?.allowedCategoryIds;
  if (allowed !== undefined && allowed !== null) {
    const allow = new Set(allowed);
    selectedCategoryIds = selectedCategoryIds.filter((id) => allow.has(id));
  }

  if (!selectedCategoryIds.length) {
    return { items: [] };
  }

  // 3) Load category labels
  const { data: categories } = await supabase
    .from("intervention_categories")
    .select("id, label")
    .in("id", selectedCategoryIds);

  const categoryLabelMap = new Map<string, string>(
    (categories ?? []).map((c) => [c.id, c.label])
  );

  // 4) Load interventions (partner overrides + global)
  const orConditions = [
    { partner_id: null },
  ] as { partner_id: string | null }[];
  if (partnerId) {
    orConditions.push({ partner_id: partnerId });
  }

  const { data: rows } = await supabase
    .from("interventions")
    .select("id, partner_id, category_id, label, bullets, disclaimer_md, sort_order, is_active")
    .in("category_id", selectedCategoryIds)
    .or(orConditions.map((c) =>
      c.partner_id === null ? "partner_id.is.null" : `partner_id.eq.${c.partner_id}`
    ).join(","))
    .eq("is_active", true)
    .order("category_id", { ascending: true })
    .order("partner_id", { ascending: true })
    .order("sort_order", { ascending: true });

  if (!rows || !rows.length) {
    return { items: [] };
  }

  // 5) Apply partner overrides: if a partner-specific row exists for a given (category_id, label),
  // prefer it over global. Simplified merge: prefer partner rows by (category_id, sort_order).
  const seen = new Map<string, InterventionItem>();
  for (const row of rows) {
    const key = `${row.category_id}:${row.id}`;
    if (row.partner_id && seen.has(key)) {
      // override existing global
      seen.delete(key);
    }
    if (!seen.has(key)) {
      seen.set(key, {
        id: row.id,
        category_id: row.category_id,
        category_label: categoryLabelMap.get(row.category_id) ?? row.category_id,
        label: row.label,
        bullets: Array.isArray(row.bullets) ? row.bullets.filter((b): b is string => typeof b === "string" && b.trim().length > 0) : [],
        disclaimer_md: row.disclaimer_md,
      });
    }
  }

  return { items: Array.from(seen.values()) };
}

/**
 * Intervention library rows for a fixed category list (education topics), ignoring score-band disclosure.
 */
export async function getInterventionsForCategoryIds(
  result: PanelResultView,
  partnerId: string | null,
  categoryIds: string[]
): Promise<ResultInterventions> {
  if (!result.panels.length || !categoryIds.length) {
    return { items: [] };
  }

  const supabase = await createClient();

  const { data: categories } = await supabase
    .from("intervention_categories")
    .select("id, label")
    .in("id", categoryIds);

  const categoryLabelMap = new Map<string, string>(
    (categories ?? []).map((c) => [c.id, c.label])
  );

  const orConditions = [{ partner_id: null }] as { partner_id: string | null }[];
  if (partnerId) {
    orConditions.push({ partner_id: partnerId });
  }

  const { data: rows } = await supabase
    .from("interventions")
    .select("id, partner_id, category_id, label, bullets, disclaimer_md, sort_order, is_active")
    .in("category_id", categoryIds)
    .or(
      orConditions
        .map((c) => (c.partner_id === null ? "partner_id.is.null" : `partner_id.eq.${c.partner_id}`))
        .join(",")
    )
    .eq("is_active", true)
    .order("category_id", { ascending: true })
    .order("partner_id", { ascending: true })
    .order("sort_order", { ascending: true });

  if (!rows || !rows.length) {
    return { items: [] };
  }

  const seen = new Map<string, InterventionItem>();
  for (const row of rows) {
    const key = `${row.category_id}:${row.id}`;
    if (row.partner_id && seen.has(key)) {
      seen.delete(key);
    }
    if (!seen.has(key)) {
      seen.set(key, {
        id: row.id,
        category_id: row.category_id,
        category_label: categoryLabelMap.get(row.category_id) ?? row.category_id,
        label: row.label,
        bullets: Array.isArray(row.bullets)
          ? row.bullets.filter((b): b is string => typeof b === "string" && b.trim().length > 0)
          : [],
        disclaimer_md: row.disclaimer_md,
      });
    }
  }

  return { items: Array.from(seen.values()) };
}

