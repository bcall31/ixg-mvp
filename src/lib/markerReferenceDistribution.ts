/**
 * April 2026 marker reference distribution: tier1 fixed normal limit + marker-specific p90 / p97.5.
 * Source of truth: `src/config/marker_reference_ranges_2026_04.json` (kept in sync with DB seed 015).
 */

import markerRefJson from "@/config/marker_reference_ranges_2026_04.json";

export type MarkerReferenceRow = {
  display_name: string;
  canonical_marker_code: string;
  gene_symbol: string;
  aliases: string[];
  reference_method?: string;
  reference_source_type?: string;
  reference_cohort_strength?: string;
  tier1_normal_upper_limit: number | null;
  tier2_p90_cutoff: number | null;
  tier3_p97_5_cutoff: number | null;
  max_observed?: number | null;
  sample_count?: number | null;
  reference_source_note?: string;
  suppress_from_scoring?: boolean;
};

type ReferenceFileRoot = {
  reference_ranges: {
    version: string;
    global_rules: Record<string, unknown>;
    markers: Record<string, MarkerReferenceRow>;
  };
};

const ROOT = markerRefJson as ReferenceFileRoot;
const MARKERS = ROOT.reference_ranges.markers;
const VERSION = ROOT.reference_ranges.version;

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s\-–—_:]/g, "")
    .replace(/β/g, "b");
}

const aliasToCode: Map<string, string> = (() => {
  const m = new Map<string, string>();
  for (const [code, row] of Object.entries(MARKERS)) {
    m.set(norm(code), code);
    for (const a of row.aliases ?? []) {
      m.set(norm(a), code);
    }
    m.set(norm(row.display_name), code);
    m.set(norm(row.canonical_marker_code), code);
    if (row.gene_symbol) m.set(norm(row.gene_symbol), code);
  }
  // v1 `markers.name` / lab spellings not always duplicated in JSON aliases.
  m.set("ldhaldhbratio", "LDHA_LDHB_RATIO");
  m.set("tnfalpha", "TNFA");
  m.set("il1beta", "IL1B");
  m.set("cox2", "COX2");
  return m;
})();

export function markerReferenceDistributionVersion(): string {
  return VERSION;
}

export function use2026MarkerReferenceDistribution(configJson: Record<string, unknown> | null | undefined): boolean {
  if (!configJson) return false;
  if (configJson.reference_distribution_version === "2026.04") return true;
  const rd = configJson.reference_distribution as { version?: string } | undefined;
  return rd?.version === "2026.04";
}

export function getMarkerReferenceRow(markerCode: string): MarkerReferenceRow | undefined {
  return MARKERS[markerCode];
}

/** Map v1 lab marker display name → unified canonical marker_code (e.g. IL-6 → IL6). */
export function canonicalMarkerCodeFromV1Label(label: string): string | null {
  const n = norm(label);
  return aliasToCode.get(n) ?? null;
}

export function suppressFromScoring(markerCode: string): boolean {
  return Boolean(MARKERS[markerCode]?.suppress_from_scoring);
}

export type BandRow = {
  band_id: string;
  label: string;
  low_inclusive?: number;
  high_inclusive?: number;
  low_exclusive?: number;
  high_exclusive?: number;
};

/**
 * LDHA:LDHB ratio bands — aligned with `scoring_configs.config_json.range_definitions.ratio_ldha_ldhb`
 * (seed in migration 004). Not in marker_reference_ranges JSON (ratio unit), but UI row colors use the
 * same cutoffs as unified scoring.
 */
const LDHA_LDHB_RATIO_DISPLAY_BANDS: BandRow[] = [
  { band_id: "ratio_below_window", label: "Below ref window", low_inclusive: 0, high_exclusive: 0.1 },
  { band_id: "ratio_in_range", label: "In Range", low_inclusive: 0.1, high_inclusive: 1.2 },
  { band_id: "ratio_mild", label: "Mild Shift", low_exclusive: 1.2, high_inclusive: 1.4 },
  { band_id: "ratio_moderate", label: "Moderate Shift", low_exclusive: 1.4, high_inclusive: 1.7 },
  { band_id: "ratio_high", label: "High Shift", low_exclusive: 1.7, high_inclusive: 9_999_999 },
];

/** Four bands matching JSON global_rules tier definitions. */
export function foldBandsForMarker(markerCode: string): BandRow[] | null {
  if (markerCode === "LDHA_LDHB_RATIO") {
    return LDHA_LDHB_RATIO_DISPLAY_BANDS;
  }
  const row = MARKERS[markerCode];
  if (!row || row.suppress_from_scoring) return null;
  const t1 = row.tier1_normal_upper_limit;
  const p90 = row.tier2_p90_cutoff;
  const p975 = row.tier3_p97_5_cutoff;
  if (t1 == null || p90 == null || p975 == null) return null;
  return [
    { band_id: "tier1_in_range", label: "In range", low_inclusive: 0, high_inclusive: t1 },
    { band_id: "tier2", label: "Above normal to p90", low_exclusive: t1, high_inclusive: p90 },
    { band_id: "tier3", label: "Above p90 to p97.5", low_exclusive: p90, high_inclusive: p975 },
    { band_id: "tier4", label: "Above p97.5", low_exclusive: p975, high_inclusive: 9_999_999 },
  ];
}

export const FOLD_TIER_SEVERITY_POINTS: Record<string, number> = {
  tier1_in_range: 0,
  tier2: 1,
  tier3: 2,
  tier4: 3,
  ratio_below_window: 0,
  ratio_in_range: 0,
  ratio_mild: 1,
  ratio_moderate: 2,
  ratio_high: 3,
};

function valueMatchesBand(value: number, b: BandRow): boolean {
  if (b.low_inclusive !== undefined && b.high_inclusive !== undefined) {
    return value >= b.low_inclusive && value <= b.high_inclusive;
  }
  if (b.low_exclusive !== undefined && b.high_inclusive !== undefined) {
    return value > b.low_exclusive && value <= b.high_inclusive;
  }
  if (b.low_exclusive !== undefined && b.high_exclusive !== undefined) {
    return value > b.low_exclusive && value < b.high_exclusive;
  }
  if (b.low_inclusive !== undefined && b.high_exclusive !== undefined) {
    return value >= b.low_inclusive && value < b.high_exclusive;
  }
  return false;
}

export function bandForFoldValue(value: number, bands: BandRow[] | null | undefined): BandRow | null {
  if (!bands?.length) return null;
  for (const b of bands) {
    if (valueMatchesBand(value, b)) return b;
  }
  return null;
}

/** Severity 0–3 for fold-change (2026.04 JSON) and LDHA:LDHB ratio (config-aligned bands). */
export function severityPointsForFoldMarker(markerCode: string, fold: number | null): number | null {
  if (fold == null || !Number.isFinite(fold)) return null;
  if (suppressFromScoring(markerCode)) return null;
  const bands = foldBandsForMarker(markerCode);
  if (!bands) return null;
  const picked = bandForFoldValue(fold, bands);
  if (!picked) return null;
  const sev = FOLD_TIER_SEVERITY_POINTS[picked.band_id];
  return typeof sev === "number" ? sev : null;
}

/**
 * Legacy v1 aggregate (fixed 1.4 / 2 / 4 cutoffs) when marker identity is unknown.
 * @deprecated for labeled markers — prefer severityPointsForFoldMarker + panelScoreFromSeverityPoints.
 */
export function legacyV1SeverityPoints(fold: number): number {
  if (fold <= 1.4) return 0;
  if (fold <= 2.0) return 1;
  if (fold <= 4.0) return 2;
  return 3;
}

export function panelScoreFromSeverityPoints(points: number[], maxPerMarker = 3): number {
  if (points.length === 0) return 0;
  const sum = points.reduce((a, b) => a + b, 0);
  const max = points.length * maxPerMarker;
  return Math.max(0, Math.min(100, Math.round((sum / max) * 100)));
}

/**
 * Table row color only: fixed fold bins when we cannot use 2026 marker-specific tiers
 * (unknown label, suppressed marker, or no matching band). Not used for unified scoring.
 */
export function foldThreeLevelLegacyVisualBins(fold: number): "low" | "medium" | "high" {
  if (fold <= 1.4) return "low";
  if (fold <= 4.0) return "medium";
  return "high";
}

/** UI: map 2026 tier band_id to coarse row tone (3 levels). */
export function foldThreeLevelFromFoldAndCode(
  fold: number | null,
  markerCode: string | null | undefined
): "low" | "medium" | "high" | null {
  if (fold == null || !Number.isFinite(fold)) return null;
  if (!markerCode) {
    return foldThreeLevelLegacyVisualBins(fold);
  }
  // Scoring skips these markers; row color still uses coarse bins so high folds are not a blank row.
  if (suppressFromScoring(markerCode)) {
    return foldThreeLevelLegacyVisualBins(fold);
  }
  const bands = foldBandsForMarker(markerCode);
  const picked = bands ? bandForFoldValue(fold, bands) : null;
  if (!picked) {
    return foldThreeLevelLegacyVisualBins(fold);
  }
  if (picked.band_id.startsWith("ratio_")) {
    if (picked.band_id === "ratio_in_range" || picked.band_id === "ratio_below_window") return "low";
    if (picked.band_id === "ratio_mild") return "medium";
    // Moderate + high shift: use red row tone (same as fold tier3+4).
    return "high";
  }
  if (picked.band_id === "tier1_in_range") return "low";
  if (picked.band_id === "tier2") return "medium";
  // p90–p97.5 and above p97.5: red row (tier3 was previously amber, so almost everything looked yellow).
  if (picked.band_id === "tier3" || picked.band_id === "tier4") return "high";
  return "high";
}
