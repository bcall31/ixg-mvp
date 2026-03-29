import { createClient } from "@/lib/supabase/server";
import type { PanelResultView } from "./data";
import { panelScoreFromMarkers, severityFromScore } from "./panelScore";
import { getInterventionsForResult, type ResultInterventions } from "./interventions";

type PanelType = "APX" | "TAI" | "WLR";

const PANEL_TYPE_FROM_FORM_TYPE: Record<number, PanelType> = {
  1: "APX",
  2: "TAI",
  3: "WLR",
};

const PATIENT_FOCUS_LABEL_BY_PANEL_TYPE: Record<PanelType, string> = {
  APX: "Stress & oxidative balance",
  TAI: "Inflammatory activity",
  WLR: "Metabolic resilience",
};

function focusLabelFromPanelScope(panelScope: unknown): string {
  const s: string[] = Array.isArray(panelScope) ? panelScope : [];
  if (!s.length) return "This test";
  const hasCross = s.includes("cross_panel");
  const types = s.filter((x): x is PanelType => x === "APX" || x === "TAI" || x === "WLR");
  if (hasCross) return "Across focus areas";
  if (types.length === 1) return PATIENT_FOCUS_LABEL_BY_PANEL_TYPE[types[0]] ?? types[0];
  if (types.length > 1) {
    return types.map((t) => PATIENT_FOCUS_LABEL_BY_PANEL_TYPE[t] ?? t).join(" · ");
  }
  return "This test";
}

const BAND_RANK: Record<string, number> = {
  s_in_range: 0,
  s_mild: 1,
  s_elevated: 2,
  s_high: 3,
};

function bandFromScore(score: number): string {
  const sev = severityFromScore(score);
  if (sev === "in_range") return "s_in_range";
  if (sev === "mild") return "s_mild";
  if (sev === "elevated") return "s_elevated";
  return "s_high";
}

function scoreToFirstSentence(summary: string): string {
  const s = summary.trim();
  if (!s) return "";
  const idx = s.indexOf(".");
  if (idx === -1) return s.length > 120 ? s.slice(0, 117) + "..." : s;
  const first = s.slice(0, idx + 1).trim();
  return first.length > 120 ? first.slice(0, 117) + "..." : first;
}

function compareBands(actualBand: string | null | undefined, minBand: string): boolean {
  if (!actualBand) return false;
  return (BAND_RANK[actualBand] ?? -1) >= (BAND_RANK[minBand] ?? -1);
}

function valueInRangeBand(v: number, band: any): boolean {
  const lowOk =
    band.low_inclusive != null
      ? v >= Number(band.low_inclusive)
      : band.low_exclusive != null
      ? v > Number(band.low_exclusive)
      : true;

  const highOk =
    band.high_inclusive != null
      ? v <= Number(band.high_inclusive)
      : band.high_exclusive != null
      ? v < Number(band.high_exclusive)
      : true;

  return lowOk && highOk;
}

async function computeModuleScoresAndBands(result: PanelResultView) {
  const supabase = await createClient();

  const presentPanelTypes = Array.from(
    new Set(
      result.panels
        .map((p) => PANEL_TYPE_FROM_FORM_TYPE[p.formType])
        .filter(Boolean) as PanelType[]
    )
  );

  if (!presentPanelTypes.length) {
    return {
      moduleBands: new Map<string, string>(),
      moduleScores: new Map<string, number>(),
      modulePanelTypeById: new Map<string, PanelType>(),
      markerBandAny: new Map<string, Set<string>>(),
      stressRegModuleIds: new Set<string>(),
    };
  }

  // Marker values: marker_id -> foldValue
  const markerFoldById = new Map<string, number>();
  const markerFoldByIdAll = new Map<string, number>();
  for (const panel of result.panels) {
    for (const m of panel.markers) {
      if (m.id && m.foldValue != null && Number.isFinite(m.foldValue)) {
        markerFoldById.set(m.id, Number(m.foldValue));
        markerFoldByIdAll.set(m.id, Number(m.foldValue));
      }
    }
  }

  // Load all modules for the panel types we have.
  const { data: modules } = await supabase
    .from("panel_modules")
    .select("id, panel_type, module_id, range_type_id, marker_ids")
    .in("panel_type", presentPanelTypes);

  if (!modules?.length) {
    return {
      moduleBands: new Map<string, string>(),
      moduleScores: new Map<string, number>(),
      modulePanelTypeById: new Map<string, PanelType>(),
      markerBandAny: new Map<string, Set<string>>(),
      stressRegModuleIds: new Set<string>(),
    };
  }

  const rangeTypeIds = Array.from(new Set(modules.map((m: any) => m.range_type_id)));
  const { data: rangeBands } = await supabase
    .from("range_bands")
    .select(
      "range_type_id, band_id, low_inclusive, high_inclusive, low_exclusive, high_exclusive, severity_points, sort_order"
    )
    .in("range_type_id", rangeTypeIds);

  const bandsByRangeType = new Map<string, any[]>();
  for (const b of rangeBands ?? []) {
    const arr = bandsByRangeType.get(b.range_type_id) ?? [];
    arr.push(b);
    bandsByRangeType.set(b.range_type_id, arr);
  }
  for (const [k, arr] of bandsByRangeType.entries()) {
    arr.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    bandsByRangeType.set(k, arr);
  }

  // Marker band classification for marker_rules (v1 uses fc_*/ratio_* band ids).
  // We classify each marker against both canonical range types.
  const markerRangeTypeIds = ["fold_change", "ratio_ldha_ldhb"];
  const { data: markerRangeBands } = await supabase
    .from("range_bands")
    .select(
      "range_type_id, band_id, low_inclusive, high_inclusive, low_exclusive, high_exclusive, severity_points, sort_order"
    )
    .in("range_type_id", markerRangeTypeIds);

  const markerBandsByRangeType = new Map<string, any[]>();
  for (const b of markerRangeBands ?? []) {
    const arr = markerBandsByRangeType.get(b.range_type_id) ?? [];
    arr.push(b);
    markerBandsByRangeType.set(b.range_type_id, arr);
  }
  for (const [k, arr] of markerBandsByRangeType.entries()) {
    arr.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    markerBandsByRangeType.set(k, arr);
  }

  const markerBandAny = new Map<string, Set<string>>();
  for (const [markerId, v] of markerFoldByIdAll.entries()) {
    const bandSet = new Set<string>();
    for (const rangeTypeId of markerRangeTypeIds) {
      const bandsForRange = markerBandsByRangeType.get(rangeTypeId) ?? [];
      const matched = bandsForRange.find((band) => valueInRangeBand(v, band));
      if (matched?.band_id) bandSet.add(matched.band_id);
    }
    markerBandAny.set(markerId, bandSet);
  }

  const moduleScores = new Map<string, number>();
  const moduleBands = new Map<string, string>();
  const modulePanelTypeById = new Map<string, PanelType>();
  const moduleDbIdByModuleId = new Map<string, string>();

  for (const mod of modules as any[]) {
    const markerIds: string[] = Array.isArray(mod.marker_ids) ? mod.marker_ids : [];
    const rangeTypeId: string = mod.range_type_id;
    const bandsForRange = bandsByRangeType.get(rangeTypeId) ?? [];

    const values: number[] = [];
    for (const markerId of markerIds) {
      const v = markerFoldById.get(markerId);
      if (v != null && Number.isFinite(v)) values.push(v);
    }

    if (values.length === 0) {
      moduleScores.set(mod.module_id, 0);
      moduleBands.set(mod.module_id, bandFromScore(0));
      continue;
    }

    let sumPoints = 0;
    for (const v of values) {
      const matched = bandsForRange.find((band) => valueInRangeBand(v, band));
      const pts = matched ? Number(matched.severity_points) : 0;
      sumPoints += pts;
    }

    const maxPoints = values.length * 3;
    const score = Math.round((sumPoints / maxPoints) * 100);
    const clamped = Math.max(0, Math.min(100, score));

    moduleScores.set(mod.module_id, clamped);
    moduleBands.set(mod.module_id, bandFromScore(clamped));
    modulePanelTypeById.set(mod.module_id, mod.panel_type as PanelType);
    moduleDbIdByModuleId.set(mod.module_id, String(mod.id));
  }

  // Minimal cross-module support for v1.
  // We currently support: min_stress_regulation_weighted_modules.
  let stressRegModuleIds = new Set<string>();
  try {
    const { data: stressDomainRows } = await supabase
      .from("panel_module_domains")
      .select("panel_module_id, category_id")
      .in("panel_module_id", Array.from(moduleDbIdByModuleId.values()))
      .eq("category_id", "stress_regulation");

    const stressPanelModuleIds = new Set(
      (stressDomainRows ?? []).map((r: any) => String(r.panel_module_id))
    );

    stressRegModuleIds = new Set(
      Array.from(moduleDbIdByModuleId.entries())
        .filter(([, panelModuleId]) => stressPanelModuleIds.has(String(panelModuleId)))
        .map(([moduleId]) => moduleId)
    );
  } catch {
    stressRegModuleIds = new Set();
  }

  return {
    moduleBands,
    moduleScores,
    modulePanelTypeById,
    markerBandAny,
    stressRegModuleIds,
  };
}

function evaluateTriggerLogicModuleRules(rules: any, moduleBands: Map<string, string>): boolean {
  // Backwards compatible wrapper for older calls (module-level rules only).
  // Prefer evaluateTriggerLogicModuleRulesV2 where we also have modulePanelTypeById.
  return evaluateTriggerLogicModuleRulesV2(rules, moduleBands, new Map());
}

function evaluateTriggerLogicModuleRulesV2(
  rules: any,
  moduleBands: Map<string, string>,
  modulePanelTypeById: Map<string, PanelType>
): boolean {
  const moduleScoreRules = rules?.module_score_rules ?? [];
  if (!Array.isArray(moduleScoreRules) || moduleScoreRules.length === 0) return false;

  function evalOne(rule: any): boolean {
    if (rule?.module_id && rule?.min_band) {
      return compareBands(moduleBands.get(rule.module_id), rule.min_band);
    }

    // OR containers
    if (Array.isArray(rule?.any_of)) {
      return rule.any_of.some((r: any) => evalOne(r));
    }
    if (Array.isArray(rule?.or)) {
      return rule.or.some((r: any) => evalOne(r));
    }

    // Count-based band rules
    if (rule?.min_modules_at_or_above_band) {
      const spec = rule.min_modules_at_or_above_band;
      const targetBandId = spec.band_id;
      const needCount = Number(spec.count ?? 0);
      if (!targetBandId || !Number.isFinite(needCount)) return false;

      let candidates: string[] = [];
      if (Array.isArray(spec.module_ids)) {
        candidates = spec.module_ids;
      } else if (spec.panel_scope) {
        // panel_scope here refers to module panel_type (APX/TAI/WLR)
        candidates = Array.from(modulePanelTypeById.entries())
          .filter(([, t]) => t === spec.panel_scope)
          .map(([id]) => id);
      } else {
        candidates = Array.from(moduleBands.keys());
      }

      const hitCount = candidates.filter((id) => compareBands(moduleBands.get(id), targetBandId)).length;
      return hitCount >= needCount;
    }

    if (rule?.max_modules_at_or_above_band) {
      const spec = rule.max_modules_at_or_above_band;
      const targetBandId = spec.band_id;
      const maxCount = Number(spec.count ?? 0);
      if (!targetBandId || !Number.isFinite(maxCount)) return false;

      let candidates: string[] = [];
      if (Array.isArray(spec.module_ids)) {
        candidates = spec.module_ids;
      } else if (spec.panel_scope) {
        candidates = Array.from(modulePanelTypeById.entries())
          .filter(([, t]) => t === spec.panel_scope)
          .map(([id]) => id);
      } else {
        candidates = Array.from(moduleBands.keys());
      }

      const hitCount = candidates.filter((id) => compareBands(moduleBands.get(id), targetBandId)).length;
      return hitCount <= maxCount;
    }

    return false;
  }

  // AND across listed rules
  return moduleScoreRules.every((r: any) => evalOne(r));
}

function evaluateTriggerLogicMarkerRules(rules: any, markerBandAny: Map<string, Set<string>>): boolean {
  const markerRules = rules?.marker_rules ?? [];
  if (!Array.isArray(markerRules) || markerRules.length === 0) return true;

  function evalMarkerRule(rule: any): boolean {
    const minBand = rule?.min_band_any;
    if (!minBand) return false;
    const minCount = Number(rule?.min_count ?? 1);

    let candidateIds: string[] = [];
    if (Array.isArray(rule?.any_marker_ids)) candidateIds = rule.any_marker_ids;
    else if (rule?.marker_id) candidateIds = [rule.marker_id];
    else if (Array.isArray(rule?.marker_ids)) candidateIds = rule.marker_ids;
    else return false;

    const hitCount = candidateIds.filter((id) => {
      const bandSet = markerBandAny.get(id);
      return bandSet ? bandSet.has(minBand) : false;
    }).length;

    return hitCount >= minCount;
  }

  // AND across listed marker rules
  return markerRules.every((r: any) => evalMarkerRule(r));
}

function sortByHeadlinePriority(patternId: string, order: string[], uiPriority: number | null | undefined) {
  const idx = order.indexOf(patternId);
  return { idx: idx === -1 ? 9999 : idx, uiPriority: uiPriority ?? 9999 };
}

/** Default from docs (v1 config) — shared by result-level and per-panel headlines. */
const HEADLINE_PRIORITY_ORDER = [
  "SP-003",
  "SP-205",
  "SP-305",
  "SP-402",
  "SP-401",
  "SP-101",
  "SP-201",
  "SP-202",
  "SP-204",
  "SP-303",
  "SP-405",
];

function orderedHeadlineCandidates(triggered: any[]): any[] {
  if (!triggered.length) return [];
  const suppressed = new Set<string>();
  for (const p of triggered) {
    const suppressionRules: string[] = Array.isArray(p.suppression_rules) ? p.suppression_rules : [];
    for (const x of suppressionRules) suppressed.add(x);
  }
  return triggered
    .filter((p) => !suppressed.has(p.pattern_id))
    .sort((a, b) => {
      const A = sortByHeadlinePriority(a.pattern_id, HEADLINE_PRIORITY_ORDER, a.ui_priority);
      const B = sortByHeadlinePriority(b.pattern_id, HEADLINE_PRIORITY_ORDER, b.ui_priority);
      return A.idx - B.idx || A.uiPriority - B.uiPriority;
    });
}

function sortTriggeredByHeadlinePriority(triggered: any[]): any[] {
  return [...triggered].sort((a, b) => {
    const A = sortByHeadlinePriority(a.pattern_id, HEADLINE_PRIORITY_ORDER, a.ui_priority);
    const B = sortByHeadlinePriority(b.pattern_id, HEADLINE_PRIORITY_ORDER, b.ui_priority);
    return A.idx - B.idx || A.uiPriority - B.uiPriority;
  });
}

function formatPatternHeadline(p: any): string | undefined {
  const summary = typeof p.summary_plain === "string" ? p.summary_plain : "";
  const short = scoreToFirstSentence(summary);
  const name = typeof p.pattern_name === "string" ? p.pattern_name : "";
  if (name && short) return `${name}: ${short}`;
  if (name) return name;
  return short || undefined;
}

/**
 * Pick one headline string from an already-filtered triggered pattern list
 * (suppression + priority order).
 */
function pickHeadlineFromTriggered(triggered: any[]): string | undefined {
  if (!triggered.length) return undefined;
  const headline =
    orderedHeadlineCandidates(triggered)[0] ?? sortTriggeredByHeadlinePriority(triggered)[0];
  if (!headline) return undefined;
  return formatPatternHeadline(headline);
}

export type SignalDisplayRow = { text: string; focusLabel: string };

function signalDisplayDedupeKey(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * All triggered signal patterns for this test (after suppression), ordered by priority.
 * Falls back to intervention line items when no patterns fire.
 */
export async function getSignalDisplayRowsForPanelResult(
  result: PanelResultView,
  partnerId: string | null,
  cachedInterventions?: ResultInterventions
): Promise<SignalDisplayRow[]> {
  try {
    const triggered = await getTriggeredSignalPatternsForResult(result);
    let candidates = orderedHeadlineCandidates(triggered);
    if (!candidates.length && triggered.length) {
      candidates = sortTriggeredByHeadlinePriority(triggered);
    }
    const rows: SignalDisplayRow[] = [];
    const seenPatternIds = new Set<string>();
    const seenDisplayKeys = new Set<string>();
    for (const p of candidates) {
      const pid = p.pattern_id != null ? String(p.pattern_id).trim() : "";
      if (pid && seenPatternIds.has(pid)) continue;
      const textRaw = formatPatternHeadline(p);
      if (!textRaw) continue;
      const text = textRaw.trim();
      const displayKey = signalDisplayDedupeKey(text);
      if (seenDisplayKeys.has(displayKey)) continue;
      if (pid) seenPatternIds.add(pid);
      seenDisplayKeys.add(displayKey);
      rows.push({ text, focusLabel: focusLabelFromPanelScope(p.panel_scope) });
    }
    if (rows.length) return rows;
  } catch {
    // fall through
  }

  const interventions = cachedInterventions ?? (await getInterventionsForResult(result, partnerId));
  const seenDisplayKeys = new Set<string>();
  const out: SignalDisplayRow[] = [];
  for (const i of interventions.items) {
    const text = (i.label ?? i.category_label)?.trim();
    if (!text) continue;
    const displayKey = signalDisplayDedupeKey(text);
    if (seenDisplayKeys.has(displayKey)) continue;
    seenDisplayKeys.add(displayKey);
    out.push({
      text,
      focusLabel: i.category_label?.trim() || "Your score band",
    });
  }
  return out;
}

async function getCategoryIdsForPanelType(panelType: PanelType): Promise<Set<string>> {
  const supabase = await createClient();
  const { data: mods } = await supabase.from("panel_modules").select("id").eq("panel_type", panelType);
  if (!mods?.length) return new Set();
  const ids = mods.map((m: any) => String(m.id));
  const { data: doms } = await supabase
    .from("panel_module_domains")
    .select("category_id")
    .in("panel_module_id", ids);
  return new Set((doms ?? []).map((d: any) => d.category_id).filter(Boolean));
}

/**
 * Headline for one panel (formType): patterns scoped to that panel type, or cross-panel
 * attached only to the first present panel in APX → TAI → WLR order.
 * Falls back to first intervention whose category maps to a module on that panel.
 */
export async function getSignalPatternHeadlineForPanel(
  result: PanelResultView,
  partnerId: string | null,
  formType: number
): Promise<string | undefined> {
  const panelType = PANEL_TYPE_FROM_FORM_TYPE[formType];
  if (!panelType) return undefined;

  try {
    const triggered = await getTriggeredSignalPatternsForResult(result);
    const presentTypes = Array.from(
      new Set(
        result.panels
          .map((p) => PANEL_TYPE_FROM_FORM_TYPE[p.formType])
          .filter(Boolean) as PanelType[]
      )
    );
    const order: PanelType[] = ["APX", "TAI", "WLR"];
    const firstCrossHost = order.find((t) => presentTypes.includes(t)) ?? presentTypes[0];

    const scoped = triggered.filter((p: any) => {
      const s: string[] = Array.isArray(p.panel_scope) ? p.panel_scope : [];
      if (s.includes(panelType)) return true;
      if (s.includes("cross_panel") && firstCrossHost === panelType) return true;
      return false;
    });

    const fromPattern = pickHeadlineFromTriggered(scoped);
    if (fromPattern) return fromPattern;

    const categories = await getCategoryIdsForPanelType(panelType);
    const interventions = await getInterventionsForResult(result, partnerId);
    const item = interventions.items.find((i) => categories.has(i.category_id));
    return item?.label ?? item?.category_label;
  } catch {
    return undefined;
  }
}

export async function getSignalHeadlineForPanelOrInterventionsFallback(
  result: PanelResultView,
  partnerId: string | null,
  formType: number
): Promise<string | undefined> {
  const h = await getSignalPatternHeadlineForPanel(result, partnerId, formType);
  if (h) return h;
  const interventions = await getInterventionsForResult(result, partnerId);
  return interventions.items[0]?.label ?? interventions.items[0]?.category_label ?? undefined;
}

async function getTriggeredSignalPatternsForResult(result: PanelResultView) {
  const supabase = await createClient();

  const {
    moduleBands,
    modulePanelTypeById,
    markerBandAny,
    stressRegModuleIds,
  } = await computeModuleScoresAndBands(result);

  // Load patterns
  const { data: patterns } = await supabase
    .from("signal_patterns")
    .select(
      "pattern_id, pattern_name, panel_scope, priority_tier, ui_priority, trigger_logic, summary_plain, suppression_rules"
    );

  if (!patterns?.length) return [];

  // Present panel types for scope filtering
  const presentPanelTypes = Array.from(
    new Set(
      result.panels
        .map((p) => PANEL_TYPE_FROM_FORM_TYPE[p.formType])
        .filter(Boolean) as PanelType[]
    )
  );

  const triggered: any[] = [];
  for (const p of patterns as any[]) {
    const panelScope: string[] = Array.isArray(p.panel_scope) ? p.panel_scope : [];

    const relevant =
      panelScope.includes("cross_panel") || panelScope.some((t) => presentPanelTypes.includes(t as PanelType));
    if (!relevant) continue;

    const moduleOk =
      p.trigger_logic?.module_score_rules?.length
        ? evaluateTriggerLogicModuleRulesV2(p.trigger_logic, moduleBands, modulePanelTypeById)
        : true;
    const markerOk = evaluateTriggerLogicMarkerRules(p.trigger_logic, markerBandAny);
    const crossRules = p.trigger_logic?.cross_module_rules;
    const crossOk = evaluateTriggerLogicCrossRules(crossRules, moduleBands, stressRegModuleIds);

    if (moduleOk && markerOk && crossOk) triggered.push(p);
  }

  return triggered;
}

function evaluateTriggerLogicCrossRules(
  crossRules: any,
  moduleBands: Map<string, string>,
  stressRegModuleIds: Set<string>
): boolean {
  const rulesArr = crossRules ?? [];
  if (!Array.isArray(rulesArr) || rulesArr.length === 0) return true;

  for (const r of rulesArr) {
    if (typeof r?.min_stress_regulation_weighted_modules === "number") {
      const minCount = Number(r.min_stress_regulation_weighted_modules);
      const hitCount = Array.from(stressRegModuleIds).filter((moduleId) => {
        const band = moduleBands.get(moduleId);
        return (BAND_RANK[band ?? ""] ?? 0) >= BAND_RANK["s_mild"];
      }).length;
      if (hitCount < minCount) return false;
      continue;
    }
    // Unknown cross-module rules not implemented yet.
    return false;
  }

  return true;
}

/** Returns a single headline string for the pattern engine (or undefined if no patterns trigger). */
export async function getSignalPatternHeadlineForResult(
  result: PanelResultView,
  _partnerId: string | null
): Promise<string | undefined> {
  try {
    const triggered = await getTriggeredSignalPatternsForResult(result);
    return pickHeadlineFromTriggered(triggered);
  } catch {
    // If signal pattern tables aren't in place yet, don't break the patient flow.
    // Callers can use an interventions-based fallback.
    return undefined;
  }
}

/** Convenience: headline with interventions fallback so the UI doesn't go blank. */
async function getSignalHeadlineOrInterventionsFallback(result: PanelResultView, partnerId: string | null) {
  const headline = await getSignalPatternHeadlineForResult(result, partnerId);
  if (headline) return headline;

  const interventions = await getInterventionsForResult(result, partnerId);
  return interventions.items[0]?.label ?? interventions.items[0]?.category_label ?? undefined;
}

