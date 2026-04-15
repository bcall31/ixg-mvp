/**
 * Client-safe supplementation types + pure helpers (no next/headers / Supabase server).
 * Server loaders live in `supplementationInterventionsServer.ts`.
 */

import { legacyV1SeverityPoints, severityPointsForFoldMarker } from "@/lib/markerReferenceDistribution";

export const SUPPLEMENTATION_CONFIG_KEY = "ixg_supplementation_framework" as const;

export type EvidenceGrade = "strong" | "moderate" | "emerging" | "weak";
export type SupplementModality = "oral" | "iv";

export type InterventionFiltersState = {
  oral_supplementation: boolean;
  iv_therapy: boolean;
  include_emerging: boolean;
};

export type InterventionCompoundRow = {
  compound_code: string;
  label: string;
  modality: SupplementModality;
  category_code: string;
  default_evidence_grade: EvidenceGrade;
  mechanism_summary: string | null;
  education_only: boolean;
  requires_disclaimer: boolean;
  no_dosing: boolean;
  discuss_with_provider: boolean;
  display_enabled_by_default: boolean;
  reference_codes: unknown;
};

export type CompoundMarkerMappingRow = {
  id: string;
  compound_code: string;
  marker_code: string;
  evidence_grade: EvidenceGrade;
  modality: SupplementModality;
  mechanism_clinical_basis: string | null;
  supports_marker_card: boolean;
  supports_top5: boolean;
  rank_weight: number;
  aggregation_score_formula: string | null;
  reference_codes: unknown;
};

export type SupplementationFrameworkConfig = {
  intervention_areas?: Record<string, unknown>;
  supplementation_display_rules?: {
    default_visible_evidence_grades?: string[];
    clinician_optional_evidence_grades?: string[];
    show_emerging_only_when_enabled?: boolean;
    max_top_recommendations?: number;
  };
  intervention_filters_defaults?: Partial<InterventionFiltersState>;
  compound_library?: Record<string, { label?: string; modality?: string; category?: string; evidence_grade?: string }>;
  marker_to_compounds?: Record<string, string[]>;
  aggregation?: { default_formula?: string; notes?: string };
};

const DEFAULT_FILTERS: InterventionFiltersState = {
  oral_supplementation: true,
  iv_therapy: false,
  include_emerging: false,
};

export function mergeInterventionFilters(
  stored: unknown,
  framework: SupplementationFrameworkConfig | null
): InterventionFiltersState {
  const defaults = {
    ...DEFAULT_FILTERS,
    ...(framework?.intervention_filters_defaults ?? {}),
  };
  if (!stored || typeof stored !== "object") return defaults;
  const o = stored as Record<string, unknown>;
  return {
    oral_supplementation:
      typeof o.oral_supplementation === "boolean" ? o.oral_supplementation : defaults.oral_supplementation,
    iv_therapy: typeof o.iv_therapy === "boolean" ? o.iv_therapy : defaults.iv_therapy,
    include_emerging: typeof o.include_emerging === "boolean" ? o.include_emerging : defaults.include_emerging,
  };
}

/** Per-marker April 2026 tiers when `marker_code` is set; else legacy v1 cutoffs. */
export function foldChangeSeverityPoints(
  foldValue: number | null,
  markerCode?: string | null
): 0 | 1 | 2 | 3 {
  if (foldValue == null || !Number.isFinite(foldValue)) return 0;
  if (markerCode) {
    const s = severityPointsForFoldMarker(markerCode, foldValue);
    if (s !== null) return s as 0 | 1 | 2 | 3;
  }
  return legacyV1SeverityPoints(foldValue) as 0 | 1 | 2 | 3;
}

/** Mild-or-higher elevation: same threshold as first non-zero severity point. */
export function isElevatedForSupplementationFold(
  foldValue: number | null,
  markerCode?: string | null
): boolean {
  return foldChangeSeverityPoints(foldValue, markerCode) >= 1;
}

export type SupplementationWireRow = {
  marker_code: string;
  compound_code: string;
  label: string;
  modality: SupplementModality;
  evidence_grade: EvidenceGrade;
  rank_weight: number;
  mechanism_summary: string | null;
  mechanism_clinical_basis: string | null;
  supports_marker_card: boolean;
  supports_top5: boolean;
};

export type SupplementationWirePayload = {
  hasData: boolean;
  displayRules: {
    default_visible_evidence_grades: EvidenceGrade[];
    optional_evidence_grades: EvidenceGrade[];
    max_top_recommendations: number;
  };
  filters: InterventionFiltersState;
  elevatedMarkers: { marker_code: string; fold_value: number; severity_points: 0 | 1 | 2 | 3 }[];
  rows: SupplementationWireRow[];
};

const GRADE_ORDER: EvidenceGrade[] = ["strong", "moderate", "emerging", "weak"];

function gradeRank(g: EvidenceGrade): number {
  const i = GRADE_ORDER.indexOf(g);
  return i === -1 ? 0 : i + 1;
}

export function filterSupplementationRows(
  rows: SupplementationWireRow[],
  filters: InterventionFiltersState,
  defaultGrades: EvidenceGrade[],
  optionalGrades: EvidenceGrade[]
): SupplementationWireRow[] {
  const ev = new Set<EvidenceGrade>([...defaultGrades]);
  if (filters.include_emerging) {
    for (const g of optionalGrades) {
      ev.add(g);
    }
  }
  return rows.filter((r) => {
    if (r.modality === "oral" && !filters.oral_supplementation) return false;
    if (r.modality === "iv" && !filters.iv_therapy) return false;
    if (!ev.has(r.evidence_grade)) return false;
    return true;
  });
}

export type RankedCompoundRecommendation = {
  compound_code: string;
  label: string;
  modality: SupplementModality;
  evidence_grade: EvidenceGrade;
  score: number;
  marker_codes: string[];
};

/** Full sorted list (same scoring as top N); slice for UI. */
export function buildRankedCompoundRecommendations(
  rows: SupplementationWireRow[],
  elevatedByMarker: Map<string, 0 | 1 | 2 | 3>
): RankedCompoundRecommendation[] {
  const byCompound = new Map<
    string,
    { label: string; modality: SupplementModality; evidence_grade: EvidenceGrade; score: number; markers: Set<string> }
  >();

  for (const r of rows) {
    if (!r.supports_top5) continue;
    const sev = elevatedByMarker.get(r.marker_code) ?? 0;
    if (sev < 1) continue;
    const contrib = sev * r.rank_weight;
    const prev = byCompound.get(r.compound_code);
    if (!prev) {
      byCompound.set(r.compound_code, {
        label: r.label,
        modality: r.modality,
        evidence_grade: r.evidence_grade,
        score: contrib,
        markers: new Set([r.marker_code]),
      });
    } else {
      prev.score += contrib;
      prev.markers.add(r.marker_code);
      if (gradeRank(r.evidence_grade) < gradeRank(prev.evidence_grade)) {
        prev.evidence_grade = r.evidence_grade;
      }
    }
  }

  const list = [...byCompound.entries()].map(([compound_code, v]) => ({
    compound_code,
    label: v.label,
    modality: v.modality,
    evidence_grade: v.evidence_grade,
    score: v.score,
    marker_codes: [...v.markers],
  }));

  list.sort((a, b) => b.score - a.score || b.marker_codes.length - a.marker_codes.length);
  return list;
}

export function buildTopRecommendations(
  rows: SupplementationWireRow[],
  elevatedByMarker: Map<string, 0 | 1 | 2 | 3>,
  maxN: number
): RankedCompoundRecommendation[] {
  return buildRankedCompoundRecommendations(rows, elevatedByMarker).slice(0, maxN);
}
