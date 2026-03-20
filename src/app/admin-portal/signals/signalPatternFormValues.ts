/** Shared form shape + mappers — must stay in a non–client module so server pages can import them. */

export type SignalPatternFormValues = {
  pattern_id: string;
  pattern_name: string;
  panel_scope: string;
  priority_tier: string;
  trigger_logic: string;
  summary_plain: string;
  what_it_may_reflect: string;
  common_contexts: string;
  primary_domains: string;
  secondary_domains: string;
  education_only_categories: string;
  cta_strength: string;
  retest_window: string;
  ui_priority: string;
  suppression_rules: string;
  tags: string;
};

export function emptySignalPatternForm(): SignalPatternFormValues {
  return {
    pattern_id: "",
    pattern_name: "",
    panel_scope: '["APX"]',
    priority_tier: "important",
    trigger_logic: JSON.stringify(
      { module_score_rules: [], marker_rules: [], cross_module_rules: [] },
      null,
      2
    ),
    summary_plain: "",
    what_it_may_reflect: "[]",
    common_contexts: "[]",
    primary_domains: "[]",
    secondary_domains: "[]",
    education_only_categories: "[]",
    cta_strength: "light",
    retest_window: "8-12_weeks",
    ui_priority: "50",
    suppression_rules: "[]",
    tags: "[]",
  };
}

export function rowToFormValues(row: Record<string, unknown>): SignalPatternFormValues {
  const j = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v ?? null, null, 2));
  return {
    pattern_id: String(row.pattern_id ?? ""),
    pattern_name: String(row.pattern_name ?? ""),
    panel_scope: j(row.panel_scope),
    priority_tier: String(row.priority_tier ?? ""),
    trigger_logic: j(row.trigger_logic),
    summary_plain: row.summary_plain != null ? String(row.summary_plain) : "",
    what_it_may_reflect: j(row.what_it_may_reflect),
    common_contexts: j(row.common_contexts),
    primary_domains: j(row.primary_domains),
    secondary_domains: j(row.secondary_domains),
    education_only_categories: j(row.education_only_categories),
    cta_strength: row.cta_strength != null ? String(row.cta_strength) : "",
    retest_window: row.retest_window != null ? String(row.retest_window) : "",
    ui_priority: String(row.ui_priority ?? 0),
    suppression_rules: j(row.suppression_rules),
    tags: j(row.tags),
  };
}
