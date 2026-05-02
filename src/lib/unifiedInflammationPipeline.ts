/**
 * Phase B: v1 panel_results → unified_inflammation.tests + test_marker_values + scored result rows.
 * Server-only; requires SUPABASE_SERVICE_ROLE_KEY and migrations 004–008.
 */

import { createAdminClient } from "@/lib/supabase/admin";
import {
  bandForFoldValue,
  FOLD_TIER_SEVERITY_POINTS,
  foldBandsForMarker,
  getMarkerReferenceRow,
  suppressFromScoring,
  use2026MarkerReferenceDistribution,
} from "@/lib/markerReferenceDistribution";
import { catalogConfigVersionForUnifiedConfig } from "@/lib/unifiedConfigCatalog";
import {
  UNIFIED_INFLAMMATION_SCHEMA,
  ensureUnifiedInflammationSubjectForIndividual,
  resolveUnifiedTenantIdForPartner,
} from "@/lib/unifiedInflammation";
import {
  computeAthleticLensDetail,
  parseAthleticContext,
  DEFAULT_ATHLETIC_CONTEXT,
} from "@/lib/athleticPerformanceLens";
import { parseDistributionMode } from "@/lib/distributionMode";
import { syncPatientExperienceForTest } from "@/lib/patientExperienceSync";

const SCHEMA = UNIFIED_INFLAMMATION_SCHEMA;

function isMissingDetailJsonSchemaCacheError(message: string | undefined): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return m.includes("detail_json") && (m.includes("schema cache") || m.includes("could not find the"));
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s\-–—_:]/g, "")
    .replace(/β/g, "b");
}

function matchMarkerCode(
  v1Name: string,
  biomarkers: { marker_code: string; label: string }[]
): string | null {
  const n = norm(v1Name);
  for (const b of biomarkers) {
    if (norm(b.label) === n || norm(b.marker_code) === n) return b.marker_code;
  }
  return null;
}

type BandRow = {
  band_id: string;
  label: string;
  low_inclusive?: number;
  high_inclusive?: number;
  low_exclusive?: number;
  high_exclusive?: number;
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

function legacyBandForValue(value: number, bands: BandRow[] | undefined): { band_id: string; label: string } | null {
  if (!bands?.length) return null;
  for (const b of bands) {
    if (valueMatchesBand(value, b)) return { band_id: b.band_id, label: b.label };
  }
  return null;
}

function severityToScore100(sev: number): number {
  const s = Math.max(0, Math.min(3, sev));
  return [12, 37, 62, 87][s] ?? 50;
}

type RangeDefs = Record<string, { bands?: BandRow[]; severity_points?: Record<string, number> }>;

function getRangeDefs(configJson: Record<string, unknown>): RangeDefs {
  const rd = configJson.range_definitions;
  return (typeof rd === "object" && rd !== null ? rd : {}) as RangeDefs;
}

type DomainScores = Record<string, number>;

function evaluateDomainScoreRules(rules: unknown, domainScores: DomainScores): boolean {
  if (!Array.isArray(rules) || rules.length === 0) return false;

  const allBelowRule = rules.find(
    (r) => typeof r === "object" && r !== null && "all_below" in (r as object)
  ) as { all_below?: number } | undefined;
  if (allBelowRule && typeof allBelowRule.all_below === "number") {
    const vals = Object.values(domainScores);
    const max = vals.length ? Math.max(...vals) : 0;
    return max < allBelowRule.all_below;
  }

  const domainRules = rules.filter(
    (r): r is { domain: string; min_score: number } =>
      typeof r === "object" &&
      r !== null &&
      typeof (r as { domain?: unknown }).domain === "string" &&
      typeof (r as { min_score?: unknown }).min_score === "number"
  );

  if (domainRules.length > 0) {
    return domainRules.every((r) => (domainScores[r.domain] ?? 0) >= r.min_score);
  }

  return false;
}

function evaluateAnyAll(
  items: unknown,
  domainScores: DomainScores,
  mode: "any" | "all"
): boolean {
  if (!Array.isArray(items)) return false;
  const checks = items.map((it) => {
    if (typeof it !== "object" || it === null) return false;
    const o = it as Record<string, unknown>;
    if (typeof o.domain === "string" && typeof o.min_score === "number") {
      return (domainScores[o.domain] ?? 0) >= o.min_score;
    }
    if (Array.isArray(o.any_of)) return evaluateAnyAll(o.any_of, domainScores, "any");
    if (Array.isArray(o.all_of)) return evaluateAnyAll(o.all_of, domainScores, "all");
    return false;
  });
  if (mode === "any") return checks.some(Boolean);
  return checks.length > 0 && checks.every(Boolean);
}

function evaluateCrossScopeRule(rule: Record<string, unknown>, domainScores: DomainScores): boolean {
  if (Array.isArray(rule.any_of) && Array.isArray(rule.and_any_of)) {
    return evaluateAnyAll(rule.any_of, domainScores, "any") && evaluateAnyAll(rule.and_any_of, domainScores, "any");
  }
  if (Array.isArray(rule.all_of)) return evaluateAnyAll(rule.all_of, domainScores, "all");
  if (Array.isArray(rule.any_of)) return evaluateAnyAll(rule.any_of, domainScores, "any");
  if (typeof rule.domain === "string" && typeof rule.min_score === "number") {
    return (domainScores[rule.domain] ?? 0) >= rule.min_score;
  }
  return false;
}

function evaluateTriggerLogic(
  logic: Record<string, unknown> | null,
  domainScores: DomainScores
): boolean {
  if (!logic) return false;
  if (
    Array.isArray(logic.domain_score_rules) &&
    evaluateDomainScoreRules(logic.domain_score_rules, domainScores)
  ) {
    return true;
  }
  if (Array.isArray(logic.cross_scope_rules)) {
    for (const r of logic.cross_scope_rules) {
      if (typeof r === "object" && r !== null && evaluateCrossScopeRule(r as Record<string, unknown>, domainScores)) {
        return true;
      }
    }
  }
  return false;
}

function scoreBandFromNormalized(score: number, configJson: Record<string, unknown>): { band_id: string; label: string } {
  const sb = configJson.score_band_definitions as
    | { normalized_0_100?: { bands?: BandRow[] } }
    | undefined;
  const bands = sb?.normalized_0_100?.bands;
  const hit = legacyBandForValue(score, bands as BandRow[] | undefined);
  return hit ?? { band_id: "score_mild", label: "Mild Elevation" };
}

/**
 * Ingest a v1 panel result: create v2 test, marker values, run scoring.
 * Idempotent per `metadata.v1_panel_result_id` (unique index + delete-and-reinsert).
 */
export async function ingestPanelResultToUnifiedTest(
  panelResultId: string
): Promise<{ ok: boolean; testId?: string; error?: string }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" };
  }

  const admin = createAdminClient();

  const { data: pr, error: prErr } = await admin
    .from("panel_results")
    .select("id, user_id, report_date, created_at, distribution_mode")
    .eq("id", panelResultId)
    .maybeSingle();

  if (prErr || !pr?.user_id) {
    return { ok: false, error: prErr?.message ?? "panel_results row not found or missing user_id" };
  }

  const userId = pr.user_id as string;

  const { data: profile } = await admin
    .from("profiles")
    .select("partner_id")
    .eq("id", userId)
    .maybeSingle();

  const partnerId = profile?.partner_id ?? null;
  const { tenantId } = await resolveUnifiedTenantIdForPartner(partnerId);

  await ensureUnifiedInflammationSubjectForIndividual(userId, partnerId);

  const { data: subject } = await admin
    .schema(SCHEMA)
    .from("subjects")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("external_subject_ref", userId)
    .maybeSingle();

  if (!subject?.id) {
    return { ok: false, error: "v2 subject not found after ensure" };
  }

  const { data: activeCfg } = await admin
    .schema(SCHEMA)
    .from("scoring_configs")
    .select("config_version, config_json")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .maybeSingle();

  const configVersion = (activeCfg?.config_version as string) ?? "2.0.0";
  const configJson = (activeCfg?.config_json ?? {}) as Record<string, unknown>;
  const catalogVersion = catalogConfigVersionForUnifiedConfig(configVersion);
  const use2026 = use2026MarkerReferenceDistribution(configJson);

  const { data: biomarkerRows } = await admin
    .schema(SCHEMA)
    .from("biomarkers")
    .select("marker_code, label, range_type")
    .eq("tenant_id", tenantId)
    .eq("config_version", catalogVersion);

  const biomarkers = (biomarkerRows ?? []) as {
    marker_code: string;
    label: string;
    range_type: string;
  }[];

  const { data: prmRows } = await admin
    .from("panel_result_markers")
    .select("marker_id, fold_value")
    .eq("panel_result_id", panelResultId);

  const markerIds = [...new Set((prmRows ?? []).map((r) => r.marker_id))];
  const { data: markerNames } = await admin.from("markers").select("id, name").in("id", markerIds);

  const idToName = new Map((markerNames ?? []).map((m) => [m.id, m.name as string]));

  const valueByCode = new Map<string, number>();
  const rawByCode = new Map<string, { v1_marker_name: string }>();

  for (const row of prmRows ?? []) {
    if (row.fold_value == null) continue;
    const name = idToName.get(row.marker_id);
    if (!name) continue;
    const code = matchMarkerCode(name, biomarkers);
    if (!code) continue;
    const v = Number(row.fold_value);
    if (!Number.isFinite(v)) continue;
    valueByCode.set(code, v);
    rawByCode.set(code, { v1_marker_name: name });
  }

  const ldha = valueByCode.get("LDHA");
  const ldhb = valueByCode.get("LDHB");
  if (ldha !== undefined && ldhb !== undefined && ldhb !== 0) {
    const ratio = ldha / ldhb;
    valueByCode.set("LDHA_LDHB_RATIO", ratio);
    rawByCode.set("LDHA_LDHB_RATIO", { v1_marker_name: "LDHA:LDHB (derived)" });
  }

  const reportedAt = pr.report_date
    ? new Date(pr.report_date as string).toISOString()
    : new Date(pr.created_at as string).toISOString();
  const collectedAt = reportedAt;

  const { data: existing } = await admin
    .schema(SCHEMA)
    .from("tests")
    .select("id")
    .eq("metadata->>v1_panel_result_id", panelResultId)
    .maybeSingle();

  if (existing?.id) {
    await admin.schema(SCHEMA).from("tests").delete().eq("id", existing.id);
  }

  const { data: insertedTest, error: testErr } = await admin
    .schema(SCHEMA)
    .from("tests")
    .insert({
      tenant_id: tenantId,
      subject_id: subject.id,
      config_version: configVersion,
      reference_version: use2026 ? "2026.04" : null,
      source_report_type: "combined",
      collected_at: collectedAt,
      reported_at: reportedAt,
      status: "scoring",
      metadata: {
        v1_panel_result_id: panelResultId,
        v1_user_id: userId,
        v1_distribution_mode: parseDistributionMode(pr.distribution_mode),
        source: "panel_results",
        athletic_context: { ...DEFAULT_ATHLETIC_CONTEXT },
      },
    })
    .select("id")
    .single();

  if (testErr || !insertedTest?.id) {
    return { ok: false, error: testErr?.message ?? "failed to create v2 test" };
  }

  const testId = insertedTest.id as string;
  const rangeDefs = getRangeDefs(configJson);

  const markerRows: {
    marker_code: string;
    value: number;
    raw_unit: string | null;
    normalized_unit_type: string;
    metadata: Record<string, unknown>;
  }[] = [];

  for (const [marker_code, val] of valueByCode) {
    const bio = biomarkers.find((b) => b.marker_code === marker_code);
    if (!bio) continue;
    const rt = bio.range_type === "ratio_ldha_ldhb" ? "ratio_ldha_ldhb" : "fold_change";
    markerRows.push({
      marker_code,
      value: val,
      raw_unit: null,
      normalized_unit_type: rt,
      metadata: { v1_marker_name: rawByCode.get(marker_code)?.v1_marker_name ?? null },
    });
  }

  if (markerRows.length > 0) {
    const { error: mvErr } = await admin.schema(SCHEMA).from("test_marker_values").insert(
      markerRows.map((m) => ({
        test_id: testId,
        marker_code: m.marker_code,
        value: m.value,
        raw_unit: m.raw_unit,
        normalized_unit_type: m.normalized_unit_type,
        metadata: m.metadata,
      }))
    );
    if (mvErr) {
      await admin.schema(SCHEMA).from("tests").delete().eq("id", testId);
      return { ok: false, error: mvErr.message };
    }
  }

  try {
    await executeUnifiedScoring(
      testId,
      tenantId,
      configVersion,
      configJson,
      valueByCode,
      biomarkers,
      rangeDefs
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "scoring failed";
    await admin.schema(SCHEMA).from("tests").update({ status: "failed", notes: msg }).eq("id", testId);
    return { ok: false, error: msg };
  }

  await admin.schema(SCHEMA).from("tests").update({ status: "final" }).eq("id", testId);

  return { ok: true, testId };
}

/**
 * After patient updates `tests.metadata.athletic_context`, recompute athletic lens row only
 * (readiness / profiles per athletic performance framework PDF).
 */
export async function recalculateAthleticLensForTestId(testId: string): Promise<{ ok: boolean; error?: string }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" };
  }
  const admin = createAdminClient();
  const { data: test, error: tErr } = await admin
    .schema(SCHEMA)
    .from("tests")
    .select("id, tenant_id, subject_id, config_version, metadata")
    .eq("id", testId)
    .maybeSingle();
  if (tErr || !test) return { ok: false, error: tErr?.message ?? "test not found" };

  const configVersion = test.config_version as string;
  const { data: activeCfg } = await admin
    .schema(SCHEMA)
    .from("scoring_configs")
    .select("config_json")
    .eq("tenant_id", test.tenant_id as string)
    .eq("config_version", configVersion)
    .maybeSingle();
  const configJson = (activeCfg?.config_json ?? {}) as Record<string, unknown>;
  const use2026 = use2026MarkerReferenceDistribution(configJson);
  const catalogVersion = catalogConfigVersionForUnifiedConfig(configVersion);

  const { data: mvRows } = await admin
    .schema(SCHEMA)
    .from("test_marker_values")
    .select("marker_code, value")
    .eq("test_id", testId);

  const valueByCode = new Map<string, number>();
  for (const r of mvRows ?? []) {
    const row = r as { marker_code: string; value: number };
    if (row.value != null && Number.isFinite(Number(row.value))) {
      valueByCode.set(row.marker_code, Number(row.value));
    }
  }

  const meta = (test.metadata ?? {}) as Record<string, unknown>;
  const ctx = parseAthleticContext(meta.athletic_context);
  const athletic = computeAthleticLensDetail(valueByCode, ctx, use2026);
  const band = scoreBandFromNormalized(athletic.readinessScore, configJson);

  const { data: apLens } = await admin
    .schema(SCHEMA)
    .from("lenses")
    .select("id")
    .eq("tenant_id", test.tenant_id as string)
    .eq("config_version", catalogVersion)
    .eq("lens_code", "athletic_performance")
    .maybeSingle();

  const { data: ldRows } = apLens?.id
    ? await admin
        .schema(SCHEMA)
        .from("lens_domains")
        .select("domain_id, weight")
        .eq("lens_id", apLens.id as string)
    : { data: [] as { domain_id: string; weight: number }[] };

  const { data: domRows } = await admin
    .schema(SCHEMA)
    .from("domains")
    .select("id, domain_code")
    .eq("tenant_id", test.tenant_id as string)
    .eq("config_version", catalogVersion);

  const domainIdToCode = new Map(
    (domRows ?? []).map((d) => [(d as { id: string }).id, (d as { domain_code: string }).domain_code])
  );
  const weights = (ldRows ?? [])
    .map((r) => {
      const row = r as { domain_id: string; weight: number };
      const dc = domainIdToCode.get(row.domain_id);
      return dc ? { domain_code: dc, weight: Number(row.weight) } : null;
    })
    .filter(Boolean) as { domain_code: string; weight: number }[];

  await admin
    .schema(SCHEMA)
    .from("test_lens_results")
    .delete()
    .eq("test_id", testId)
    .eq("lens_code", "athletic_performance");

  const { error: insErr } = await admin.schema(SCHEMA).from("test_lens_results").insert({
    test_id: testId,
    lens_code: "athletic_performance",
    score: athletic.readinessScore,
    band_id: band.band_id,
    summary_plain: athletic.profileTitle,
    included_domain_codes: weights.map((w) => w.domain_code),
    recommended_category_codes: [],
    primary_pattern_codes: [],
    secondary_pattern_codes: [],
    supporting_pattern_codes: [],
    detail_json: athletic as unknown as Record<string, unknown>,
  });
  if (insErr) return { ok: false, error: insErr.message };
  return { ok: true };
}

async function executeUnifiedScoring(
  testId: string,
  tenantId: string,
  configVersion: string,
  configJson: Record<string, unknown>,
  valueByCode: Map<string, number>,
  biomarkers: { marker_code: string; label: string; range_type: string }[],
  rangeDefs: RangeDefs
): Promise<void> {
  const admin = createAdminClient();
  const use2026 = use2026MarkerReferenceDistribution(configJson);
  const catalogVersion = catalogConfigVersionForUnifiedConfig(configVersion);

  const { data: testMetaRow } = await admin
    .schema(SCHEMA)
    .from("tests")
    .select("metadata")
    .eq("id", testId)
    .maybeSingle();
  const athleticCtx = parseAthleticContext(
    (testMetaRow?.metadata as Record<string, unknown> | null)?.athletic_context
  );

  const markerSeverity = new Map<string, number>();
  const markerBandId = new Map<string, string>();

  for (const [code, value] of valueByCode) {
    const bio = biomarkers.find((b) => b.marker_code === code);
    if (!bio) continue;
    if (bio.range_type === "ratio_ldha_ldhb") {
      const def = rangeDefs.ratio_ldha_ldhb;
      const bands = def?.bands as BandRow[] | undefined;
      const picked = legacyBandForValue(value, bands);
      if (!picked) continue;
      const sevMap = def?.severity_points ?? {};
      const sev = typeof sevMap[picked.band_id] === "number" ? (sevMap[picked.band_id] as number) : 0;
      markerSeverity.set(code, sev);
      markerBandId.set(code, picked.band_id);
      continue;
    }
    if (use2026 && suppressFromScoring(code)) {
      continue;
    }
    if (use2026) {
      const bands = foldBandsForMarker(code);
      if (bands?.length) {
        const picked = bandForFoldValue(value, bands);
        if (!picked) continue;
        const sev = FOLD_TIER_SEVERITY_POINTS[picked.band_id] ?? 0;
        markerSeverity.set(code, sev);
        markerBandId.set(code, picked.band_id);
        continue;
      }
    }
    const def = rangeDefs.fold_change;
    const bands = def?.bands as BandRow[] | undefined;
    const sevMap = def?.severity_points ?? {};
    const picked = legacyBandForValue(value, bands);
    if (!picked) continue;
    const sev = typeof sevMap[picked.band_id] === "number" ? (sevMap[picked.band_id] as number) : 0;
    markerSeverity.set(code, sev);
    markerBandId.set(code, picked.band_id);
  }

  const mrRows: Record<string, unknown>[] = [];

  for (const [code, value] of valueByCode) {
    const bio = biomarkers.find((b) => b.marker_code === code);
    if (!bio) continue;
    const rt = bio.range_type === "ratio_ldha_ldhb" ? "ratio_ldha_ldhb" : "fold_change";
    const refRow = getMarkerReferenceRow(code);
    const provenance = {
      reference_version: use2026 ? "2026.04" : null,
      tier_method: use2026 ? (refRow?.reference_method ?? "fixed_normal_plus_empirical_percentiles") : null,
      reference_cohort_strength: refRow?.reference_cohort_strength ?? null,
      sample_count: refRow?.sample_count ?? null,
    };

    if (bio.range_type === "ratio_ldha_ldhb") {
      const def = rangeDefs.ratio_ldha_ldhb;
      const bands = def?.bands as BandRow[] | undefined;
      const picked = legacyBandForValue(value, bands);
      const sev = markerSeverity.get(code) ?? 0;
      mrRows.push({
        marker_code: code,
        value,
        range_type: rt,
        range_band_id: picked?.band_id ?? "unknown",
        severity_points: sev,
        in_reference_range: sev === 0,
        ...provenance,
      });
      continue;
    }

    if (use2026 && suppressFromScoring(code)) {
      mrRows.push({
        marker_code: code,
        value,
        range_type: rt,
        range_band_id: "suppressed_insufficient_reference",
        severity_points: 0,
        in_reference_range: true,
        reference_version: "2026.04",
        tier_method: "insufficient_data",
        reference_cohort_strength: refRow?.reference_cohort_strength ?? "insufficient",
        sample_count: refRow?.sample_count ?? null,
      });
      continue;
    }

    if (use2026) {
      const bands = foldBandsForMarker(code);
      if (bands?.length) {
        const picked = bandForFoldValue(value, bands);
        const sev = markerSeverity.get(code) ?? 0;
        mrRows.push({
          marker_code: code,
          value,
          range_type: rt,
          range_band_id: picked?.band_id ?? "unknown",
          severity_points: sev,
          in_reference_range: sev === 0,
          ...provenance,
        });
        continue;
      }
    }

    const def = rangeDefs.fold_change;
    const bands = def?.bands as BandRow[] | undefined;
    const picked = legacyBandForValue(value, bands);
    const sev = markerSeverity.get(code) ?? 0;
    mrRows.push({
      marker_code: code,
      value,
      range_type: rt,
      range_band_id: picked?.band_id ?? "unknown",
      severity_points: sev,
      in_reference_range: sev === 0,
      ...provenance,
    });
  }

  if (mrRows.length > 0) {
    const { error } = await admin.schema(SCHEMA).from("test_marker_results").insert(
      mrRows.map((r) => ({ test_id: testId, ...r }))
    );
    if (error) throw new Error(error.message);
  }

  const { data: dmRows } = await admin
    .schema(SCHEMA)
    .from("domain_modules")
    .select("id, module_code, domain_id")
    .eq("tenant_id", tenantId)
    .eq("config_version", catalogVersion);

  const modules = (dmRows ?? []) as { id: string; module_code: string; domain_id: string }[];
  const domainUuid = [...new Set(modules.map((m) => m.domain_id))];
  const { data: domRows } =
    domainUuid.length > 0
      ? await admin
          .schema(SCHEMA)
          .from("domains")
          .select("id, domain_code")
          .in("id", domainUuid)
      : { data: [] as { id: string; domain_code: string }[] };

  const domainIdToCode = new Map((domRows ?? []).map((d) => [d.id as string, d.domain_code as string]));

  let mbRows: { module_id: string; biomarker_id: string }[] = [];
  if (modules.length > 0) {
    const { data } = await admin
      .schema(SCHEMA)
      .from("module_biomarkers")
      .select("module_id, biomarker_id")
      .in(
        "module_id",
        modules.map((m) => m.id)
      );
    mbRows = (data ?? []) as { module_id: string; biomarker_id: string }[];
  }

  const bioIds = [...new Set(mbRows.map((r) => r.biomarker_id))];
  const { data: bioRows } =
    bioIds.length > 0
      ? await admin
          .schema(SCHEMA)
          .from("biomarkers")
          .select("id, marker_code")
          .in("id", bioIds)
      : { data: [] as { id: string; marker_code: string }[] };

  const bioIdToCode = new Map((bioRows ?? []).map((b) => [b.id as string, b.marker_code as string]));

  const modToMarkers = new Map<string, string[]>();
  for (const row of mbRows) {
    const code = bioIdToCode.get(row.biomarker_id as string);
    if (!code) continue;
    const list = modToMarkers.get(row.module_id as string) ?? [];
    list.push(code);
    modToMarkers.set(row.module_id as string, list);
  }

  const moduleScores = new Map<string, number>();
  for (const m of modules) {
    const codes = modToMarkers.get(m.id) ?? [];
    const scores: number[] = [];
    for (const c of codes) {
      const sev = markerSeverity.get(c);
      if (sev === undefined) continue;
      scores.push(severityToScore100(sev));
    }
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    moduleScores.set(m.module_code, avg);

    const domainCode = domainIdToCode.get(m.domain_id) ?? "";

    const { error: modErr } = await admin.schema(SCHEMA).from("test_module_results").insert({
      test_id: testId,
      module_code: m.module_code,
      domain_code: domainCode,
      score: avg,
      band_id: scoreBandFromNormalized(avg, configJson).band_id,
      contributing_marker_codes: codes.filter((c) => markerSeverity.has(c)),
    });
    if (modErr) throw new Error(modErr.message);
  }

  const domainToModules = new Map<string, string[]>();
  for (const m of modules) {
    const dc = domainIdToCode.get(m.domain_id);
    if (!dc) continue;
    const list = domainToModules.get(dc) ?? [];
    list.push(m.module_code);
    domainToModules.set(dc, list);
  }

  const domainScores: DomainScores = {};
  for (const [dc, modCodes] of domainToModules) {
    const avg =
      modCodes.length > 0
        ? Math.round(modCodes.reduce((s, mc) => s + (moduleScores.get(mc) ?? 0), 0) / modCodes.length)
        : 0;
    domainScores[dc] = avg;
  }

  const { data: domainMeta } = await admin
    .schema(SCHEMA)
    .from("domains")
    .select("domain_code, label")
    .eq("tenant_id", tenantId)
    .eq("config_version", catalogVersion);

  const domLabel = new Map((domainMeta ?? []).map((d) => [d.domain_code as string, d.label as string]));

  for (const [domain_code, score] of Object.entries(domainScores)) {
    const band = scoreBandFromNormalized(score, configJson);
    const mods = domainToModules.get(domain_code) ?? [];
    const { error: dErr } = await admin.schema(SCHEMA).from("test_domain_results").insert({
      test_id: testId,
      domain_code,
      score,
      band_id: band.band_id,
      label: domLabel.get(domain_code) ?? domain_code,
      module_codes: mods,
      marker_codes: [...valueByCode.keys()],
      triggered_marker_codes: [...markerBandId.keys()].filter((c) => (markerSeverity.get(c) ?? 0) > 0),
      recommended_category_codes: [],
    });
    if (dErr) throw new Error(dErr.message);
  }

  const { data: lensList } = await admin
    .schema(SCHEMA)
    .from("lenses")
    .select("id, lens_code, label")
    .eq("tenant_id", tenantId)
    .eq("config_version", catalogVersion);

  const lensIds = (lensList ?? []).map((l) => l.id as string);
  const { data: ldRows } =
    lensIds.length > 0
      ? await admin
          .schema(SCHEMA)
          .from("lens_domains")
          .select("lens_id, domain_id, weight")
          .in("lens_id", lensIds)
      : { data: [] as { lens_id: string; domain_id: string; weight: number }[] };

  const domainIdToCodeFull = new Map((domRows ?? []).map((d) => [d.id as string, d.domain_code as string]));

  const lensWeights = new Map<string, { domain_code: string; weight: number }[]>();
  for (const row of ldRows ?? []) {
    const r = row as { lens_id: string; domain_id: string; weight: number };
    const lc = (lensList ?? []).find((l) => l.id === r.lens_id)?.lens_code as string | undefined;
    const dc = domainIdToCodeFull.get(r.domain_id);
    if (!lc || !dc) continue;
    const list = lensWeights.get(lc) ?? [];
    list.push({ domain_code: dc, weight: Number(r.weight) });
    lensWeights.set(lc, list);
  }

  for (const lens of lensList ?? []) {
    const lc = lens.lens_code as string;
    const weights = lensWeights.get(lc) ?? [];

    if (lc === "athletic_performance") {
      const athletic = computeAthleticLensDetail(valueByCode, athleticCtx, use2026);
      const band = scoreBandFromNormalized(athletic.readinessScore, configJson);
      const baseLensInsert = {
        test_id: testId,
        lens_code: lc,
        score: athletic.readinessScore,
        band_id: band.band_id,
        summary_plain: athletic.profileTitle,
        included_domain_codes: weights.map((w) => w.domain_code),
        recommended_category_codes: [],
        primary_pattern_codes: [],
        secondary_pattern_codes: [],
        supporting_pattern_codes: [],
      };
      const withDetail = {
        ...baseLensInsert,
        detail_json: athletic as unknown as Record<string, unknown>,
      };

      const firstInsert = await admin.schema(SCHEMA).from("test_lens_results").insert(withDetail);
      if (firstInsert.error && isMissingDetailJsonSchemaCacheError(firstInsert.error.message)) {
        // Fallback for environments where DB has/just added column but PostgREST cache has not reloaded yet.
        const retryInsert = await admin.schema(SCHEMA).from("test_lens_results").insert(baseLensInsert);
        if (retryInsert.error) throw new Error(retryInsert.error.message);
      } else if (firstInsert.error) {
        throw new Error(firstInsert.error.message);
      }
      continue;
    }

    let sum = 0;
    let wsum = 0;
    for (const { domain_code, weight } of weights) {
      const ds = domainScores[domain_code];
      if (ds === undefined) continue;
      sum += ds * weight;
      wsum += weight;
    }
    const lensScore = wsum > 0 ? Math.round(sum / wsum) : 0;
    const band = scoreBandFromNormalized(lensScore, configJson);
    const { error: lErr } = await admin.schema(SCHEMA).from("test_lens_results").insert({
      test_id: testId,
      lens_code: lc,
      score: lensScore,
      band_id: band.band_id,
      summary_plain: (lens.label as string) ?? lc,
      included_domain_codes: weights.map((w) => w.domain_code),
      recommended_category_codes: [],
      primary_pattern_codes: [],
      secondary_pattern_codes: [],
      supporting_pattern_codes: [],
    });
    if (lErr) throw new Error(lErr.message);
  }

  const { data: patterns } = await admin
    .schema(SCHEMA)
    .from("signal_patterns")
    .select(
      "pattern_code, pattern_name, scope_type, trigger_logic, cta_strength, summary_plain, what_it_may_reflect, retest_window, ui_priority"
    )
    .eq("tenant_id", tenantId)
    .eq("config_version", catalogVersion)
    .order("ui_priority", { ascending: true });

  if (valueByCode.size > 0) {
    for (const p of patterns ?? []) {
      const logic = p.trigger_logic as Record<string, unknown> | null;
      if (!evaluateTriggerLogic(logic, domainScores)) continue;
      const raw = p.cta_strength as string;
      const strength = raw === "strong" || raw === "medium" ? raw : "light";
      const { error: pErr } = await admin.schema(SCHEMA).from("test_pattern_results").insert({
        test_id: testId,
        pattern_code: p.pattern_code as string,
        pattern_name: p.pattern_name as string,
        scope_type: p.scope_type as string,
        triggered: true,
        strength,
        summary_plain: p.summary_plain as string,
        what_it_may_reflect: (p.what_it_may_reflect as string[]) ?? [],
        recommended_category_codes: [],
        retest_window: (p.retest_window as string) ?? null,
      });
      if (pErr) throw new Error(pErr.message);
    }
  }

  const { data: legacyPanels } = await admin
    .schema(SCHEMA)
    .from("legacy_panel_views")
    .select("id, panel_code, panel_label")
    .eq("tenant_id", tenantId)
    .eq("config_version", catalogVersion);

  for (const pv of legacyPanels ?? []) {
    const { data: pDomLinks } = await admin
      .schema(SCHEMA)
      .from("legacy_panel_domains")
      .select("domain_id")
      .eq("panel_view_id", pv.id);

    const dcs: string[] = [];
    for (const link of pDomLinks ?? []) {
      const dc = domainIdToCode.get((link as { domain_id: string }).domain_id);
      if (dc) dcs.push(dc);
    }
    const vals = dcs.map((d) => domainScores[d]).filter((v) => v !== undefined) as number[];
    const panelScore = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    const band = scoreBandFromNormalized(panelScore, configJson);
    const { error: lpErr } = await admin.schema(SCHEMA).from("test_legacy_panel_results").insert({
      test_id: testId,
      panel_code: pv.panel_code as string,
      panel_label: pv.panel_label as string,
      score: panelScore,
      band_id: band.band_id,
    });
    if (lpErr) throw new Error(lpErr.message);
  }

  try {
    const pe = await syncPatientExperienceForTest(testId);
    if (!pe.ok) {
      console.warn("[executeUnifiedScoring] patient experience:", pe.error);
    }
  } catch (e) {
    console.warn("[executeUnifiedScoring] patient experience:", e);
  }
}
