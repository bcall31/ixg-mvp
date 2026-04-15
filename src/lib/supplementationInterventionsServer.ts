/**
 * Server-only supplementation loaders (uses @/lib/supabase/server → next/headers).
 * Import this only from Server Components, Route Handlers, or other server modules.
 */

import { createClient } from "@/lib/supabase/server";
import type { PanelResultView } from "@/lib/data";
import { canonicalMarkerCodeFromV1Label } from "@/lib/markerReferenceDistribution";
import {
  SUPPLEMENTATION_CONFIG_KEY,
  mergeInterventionFilters,
  foldChangeSeverityPoints,
  isElevatedForSupplementationFold,
  type SupplementationFrameworkConfig,
  type InterventionCompoundRow,
  type CompoundMarkerMappingRow,
  type SupplementationWirePayload,
  type SupplementationWireRow,
  type EvidenceGrade,
} from "@/lib/supplementationInterventionsCore";

export async function getSupplementationFrameworkConfig(): Promise<SupplementationFrameworkConfig | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("intervention_config")
    .select("config_value")
    .is("partner_id", null)
    .eq("config_key", SUPPLEMENTATION_CONFIG_KEY)
    .maybeSingle();

  if (error || !data?.config_value) return null;
  return data.config_value as SupplementationFrameworkConfig;
}

export async function getCompoundMappingsForMarkers(
  markerNames: string[]
): Promise<{ compounds: InterventionCompoundRow[]; mappings: CompoundMarkerMappingRow[] }> {
  const codes = [...new Set(markerNames.map((s) => s.trim()).filter(Boolean))];
  if (!codes.length) return { compounds: [], mappings: [] };

  const supabase = await createClient();
  const { data: mappings, error: mapErr } = await supabase
    .from("compound_marker_mappings")
    .select(
      "id, compound_code, marker_code, evidence_grade, modality, mechanism_clinical_basis, supports_marker_card, supports_top5, rank_weight, aggregation_score_formula, reference_codes"
    )
    .in("marker_code", codes)
    .order("rank_weight", { ascending: false });

  if (mapErr || !mappings?.length) {
    return { compounds: [], mappings: [] };
  }

  const compoundCodes = [...new Set(mappings.map((m) => m.compound_code as string))];
  const { data: compounds, error: cErr } = await supabase
    .from("intervention_compounds")
    .select(
      "compound_code, label, modality, category_code, default_evidence_grade, mechanism_summary, education_only, requires_disclaimer, no_dosing, discuss_with_provider, display_enabled_by_default, reference_codes"
    )
    .in("compound_code", compoundCodes);

  if (cErr) return { compounds: [], mappings: mappings as CompoundMarkerMappingRow[] };

  return {
    compounds: (compounds ?? []) as InterventionCompoundRow[],
    mappings: mappings as CompoundMarkerMappingRow[],
  };
}

/**
 * Loads DB mappings for above-reference markers on this panel (fold > 1.4) and profile filter prefs.
 */
export async function getSupplementationWirePayload(
  userId: string,
  result: PanelResultView
): Promise<SupplementationWirePayload> {
  const defaultRules = {
    default_visible_evidence_grades: ["strong", "moderate"] as EvidenceGrade[],
    optional_evidence_grades: ["emerging", "weak"] as EvidenceGrade[],
    max_top_recommendations: 5,
  };

  const supabase = await createClient();

  const [{ data: profile }, framework] = await Promise.all([
    supabase.from("profiles").select("intervention_filters").eq("id", userId).maybeSingle(),
    getSupplementationFrameworkConfig(),
  ]);

  const filters = mergeInterventionFilters(profile?.intervention_filters, framework);
  const rules = framework?.supplementation_display_rules;
  const displayRules = {
    default_visible_evidence_grades: (rules?.default_visible_evidence_grades as EvidenceGrade[] | undefined) ??
      defaultRules.default_visible_evidence_grades,
    optional_evidence_grades: (rules?.clinician_optional_evidence_grades as EvidenceGrade[] | undefined) ??
      defaultRules.optional_evidence_grades,
    max_top_recommendations:
      typeof rules?.max_top_recommendations === "number" && rules.max_top_recommendations > 0
        ? Math.min(20, rules.max_top_recommendations)
        : defaultRules.max_top_recommendations,
  };

  const elevatedMap = new Map<string, { fold_value: number; severity_points: 0 | 1 | 2 | 3 }>();
  for (const panel of result.panels) {
    for (const m of panel.markers) {
      const code = canonicalMarkerCodeFromV1Label(m.name);
      if (!code) continue;
      if (!isElevatedForSupplementationFold(m.foldValue, code)) continue;
      const fv = m.foldValue as number;
      const sev = foldChangeSeverityPoints(fv, code);
      if (sev < 1) continue;
      const prev = elevatedMap.get(code);
      if (!prev || sev > prev.severity_points) {
        elevatedMap.set(code, { fold_value: fv, severity_points: sev });
      }
    }
  }

  const elevatedMarkers = [...elevatedMap.entries()].map(([marker_code, v]) => ({
    marker_code,
    fold_value: v.fold_value,
    severity_points: v.severity_points,
  }));

  if (elevatedMarkers.length === 0) {
    return {
      hasData: false,
      displayRules: displayRules,
      filters,
      elevatedMarkers: [],
      rows: [],
    };
  }

  const markerNames = elevatedMarkers.map((e) => e.marker_code);
  const { mappings, compounds } = await getCompoundMappingsForMarkers(markerNames);
  const compoundByCode = new Map(compounds.map((c) => [c.compound_code, c]));

  const rows: SupplementationWireRow[] = [];
  for (const map of mappings) {
    const c = compoundByCode.get(map.compound_code);
    if (!c || c.display_enabled_by_default === false) continue;
    rows.push({
      marker_code: map.marker_code,
      compound_code: map.compound_code,
      label: c.label,
      modality: map.modality,
      evidence_grade: map.evidence_grade,
      rank_weight: map.rank_weight,
      mechanism_summary: c.mechanism_summary,
      mechanism_clinical_basis: map.mechanism_clinical_basis,
      supports_marker_card: map.supports_marker_card,
      supports_top5: map.supports_top5,
    });
  }

  return {
    hasData: rows.length > 0,
    displayRules,
    filters,
    elevatedMarkers,
    rows,
  };
}
