/**
 * Unified Inflammation v2 — read helpers (schema `unified_inflammation`).
 *
 * Prerequisites:
 * - Migrations 004 + 005 + 013 applied (013 enables RLS; `anon` no longer reads this schema)
 * - PostgREST exposes `unified_inflammation` (dashboard or `expose-unified-inflammation-api.sql`)
 * - Admin snapshot: `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (recommended; same project as URL/anon key)
 *
 * v1 app code continues to use `public.*` tables; this module is for gradual adoption.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { catalogConfigVersionForUnifiedConfig } from "@/lib/unifiedConfigCatalog";

export const UNIFIED_INFLAMMATION_SCHEMA = "unified_inflammation" as const;

/** Default tenant id from seed in `004_unified_inflammation_v2.sql` */
export const DEFAULT_UNIFIED_TENANT_ID = "tenant_ixg";

export type UnifiedScoringConfigRow = {
  id: string;
  tenant_id: string;
  config_version: string;
  is_active: boolean;
  interpretation_tier: string;
  config_json: Record<string, unknown>;
};

export type UnifiedInflammationAdminSnapshot = {
  /** False if schema not exposed in API or migrations not applied */
  schemaReachable: boolean;
  errorMessage?: string;
  /** PostgREST / Supabase error code when present (e.g. PGRST106) */
  errorCode?: string;
  /** How the admin page connected: service_role recommended */
  connectionHint?: "service_role" | "missing_service_role";
  /** How we chose the tenant id */
  tenantSource?: "partner_tenant_map" | "default";
  tenant: { id: string; name: string } | null;
  activeConfig: UnifiedScoringConfigRow | null;
  counts: {
    biomarkers: number;
    domains: number;
    lenses: number;
    signalPatterns: number;
  } | null;
  lensesPreview?: { lens_code: string; label: string; ui_priority: number }[];
  domainsPreview?: { domain_code: string; label: string }[];
  /** When service role: rows in public.partner_tenant_map (migration 006) */
  partnerTenantMapRows?: { partner_id: string; tenant_id: string }[];
  /** When service role: count of v2 subjects for this tenant */
  subjectsCountForTenant?: number;
};

/**
 * Resolve v2 tenant id for a partner: `partner_tenant_map` (migration 006) or `tenant_ixg`.
 * Safe if `partner_tenant_map` is missing (falls back to default).
 */
export async function resolveUnifiedTenantIdForPartner(
  partnerId: string | null
): Promise<{ tenantId: string; source: "partner_tenant_map" | "default" }> {
  if (!partnerId) {
    return { tenantId: DEFAULT_UNIFIED_TENANT_ID, source: "default" };
  }

  const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminClient()
    : await createClient();
  const { data, error } = await supabase
    .from("partner_tenant_map")
    .select("tenant_id")
    .eq("partner_id", partnerId)
    .maybeSingle();

  if (error) {
    console.warn("[unifiedInflammation] partner_tenant_map:", error.message);
    return { tenantId: DEFAULT_UNIFIED_TENANT_ID, source: "default" };
  }

  if (data?.tenant_id) {
    return { tenantId: data.tenant_id, source: "partner_tenant_map" };
  }

  return { tenantId: DEFAULT_UNIFIED_TENANT_ID, source: "default" };
}

/**
 * Ensure a v2 subject row exists for this auth user (patients).
 * `external_subject_ref` = `auth.users.id` (text); `tenant_id` from partner → tenant resolution.
 * Requires `SUPABASE_SERVICE_ROLE_KEY` and migration 007 (INSERT on subjects for service_role).
 */
export async function ensureUnifiedInflammationSubjectForIndividual(
  authUserId: string,
  partnerId: string | null
): Promise<{ ok: boolean; skipped?: string; error?: string }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, skipped: "missing_service_role" };
  }

  const { tenantId } = await resolveUnifiedTenantIdForPartner(partnerId);
  const admin = createAdminClient();

  const { error } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("subjects")
    .upsert(
      {
        tenant_id: tenantId,
        external_subject_ref: authUserId,
        demographics: {},
      },
      { onConflict: "tenant_id,external_subject_ref" }
    );

  if (error) {
    const msg = error.message;
    console.warn("[unifiedInflammation] ensureUnifiedInflammationSubjectForIndividual:", msg);
    if (msg.includes("Invalid schema") || (error as { code?: string }).code === "PGRST106") {
      console.warn(
        "[unifiedInflammation] Fix: expose schema `unified_inflammation` to PostgREST — Supabase Dashboard → Settings → API → Exposed schemas, or run `supabase/scripts/expose-unified-inflammation-api.sql`. Requires migration 004 applied."
      );
    }
    if (msg.includes("permission denied for schema unified_inflammation")) {
      console.warn(
        "[unifiedInflammation] Fix: grant schema USAGE to service_role — apply migration `011_unified_inflammation_service_role_schema_usage.sql`, or run: GRANT USAGE ON SCHEMA unified_inflammation TO service_role; (and run `expose-unified-inflammation-api.sql` which includes this grant)."
      );
    }
    return { ok: false, error: msg };
  }

  return { ok: true };
}

/** Active scoring config for a tenant (e.g. tenant_ixg), or null if none / schema not exposed. */
export async function getActiveUnifiedScoringConfig(
  tenantId: string
): Promise<UnifiedScoringConfigRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("scoring_configs")
    .select("id, tenant_id, config_version, is_active, interpretation_tier, config_json")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    console.warn("[unifiedInflammation] getActiveUnifiedScoringConfig:", error.message);
    return null;
  }
  return data as UnifiedScoringConfigRow | null;
}

async function getSupabaseForAdminSnapshot(): Promise<{
  client: SupabaseClient;
  connectionHint: NonNullable<UnifiedInflammationAdminSnapshot["connectionHint"]>;
}> {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { client: createAdminClient(), connectionHint: "service_role" };
  }
  return { client: await createClient(), connectionHint: "missing_service_role" };
}

async function fetchActiveConfigForSnapshot(
  supabase: SupabaseClient,
  tenantId: string
): Promise<UnifiedScoringConfigRow | null> {
  const { data, error } = await supabase
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("scoring_configs")
    .select("id, tenant_id, config_version, is_active, interpretation_tier, config_json")
    .eq("tenant_id", tenantId)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    console.warn("[unifiedInflammation] fetchActiveConfigForSnapshot:", error.message);
    return null;
  }
  return data as UnifiedScoringConfigRow | null;
}

/**
 * Snapshot for admin UI: tenant row, active config, and row counts.
 * Prefers **service role** when `SUPABASE_SERVICE_ROLE_KEY` is set (bypasses RLS).
 */
export async function getUnifiedInflammationAdminSnapshot(
  tenantId: string = DEFAULT_UNIFIED_TENANT_ID,
  options?: { tenantSource?: UnifiedInflammationAdminSnapshot["tenantSource"] }
): Promise<UnifiedInflammationAdminSnapshot> {
  const tenantSource = options?.tenantSource ?? "default";
  const { client: supabase, connectionHint } = await getSupabaseForAdminSnapshot();

  const { data: tenant, error: tenantErr } = await supabase
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("tenants")
    .select("id, name")
    .eq("id", tenantId)
    .maybeSingle();

  if (tenantErr) {
    return {
      schemaReachable: false,
      errorMessage: tenantErr.message,
      errorCode: (tenantErr as { code?: string }).code,
      connectionHint,
      tenantSource,
      tenant: null,
      activeConfig: null,
      counts: null,
    };
  }

  const activeConfig = await fetchActiveConfigForSnapshot(supabase, tenantId);
  const configVersion = activeConfig?.config_version ?? "2.0.0";
  const catalogVersion = catalogConfigVersionForUnifiedConfig(configVersion);

  const [bio, dom, lens, sig] = await Promise.all([
    supabase
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("biomarkers")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("config_version", catalogVersion),
    supabase
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("domains")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("config_version", catalogVersion),
    supabase
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("lenses")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("config_version", catalogVersion),
    supabase
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("signal_patterns")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("config_version", catalogVersion),
  ]);

  const countErr = bio.error ?? dom.error ?? lens.error ?? sig.error;
  if (countErr) {
    return {
      schemaReachable: true,
      errorMessage: countErr.message,
      errorCode: (countErr as { code?: string }).code,
      connectionHint,
      tenantSource,
      tenant: tenant as { id: string; name: string } | null,
      activeConfig,
      counts: null,
    };
  }

  const [lensesRes, domainsRes] = await Promise.all([
    supabase
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("lenses")
      .select("lens_code, label, ui_priority")
      .eq("tenant_id", tenantId)
      .eq("config_version", catalogVersion)
      .order("ui_priority", { ascending: true })
      .limit(24),
    supabase
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("domains")
      .select("domain_code, label")
      .eq("tenant_id", tenantId)
      .eq("config_version", catalogVersion)
      .order("domain_code", { ascending: true })
      .limit(24),
  ]);

  const lensesPreview =
    !lensesRes.error && lensesRes.data
      ? (lensesRes.data as { lens_code: string; label: string; ui_priority: number }[])
      : undefined;
  const domainsPreview =
    !domainsRes.error && domainsRes.data
      ? (domainsRes.data as { domain_code: string; label: string }[])
      : undefined;

  let partnerTenantMapRows: { partner_id: string; tenant_id: string }[] | undefined;
  let subjectsCountForTenant: number | undefined;
  if (connectionHint === "service_role") {
    const { data: mapData } = await supabase
      .from("partner_tenant_map")
      .select("partner_id, tenant_id")
      .order("tenant_id", { ascending: true });
    if (mapData?.length) {
      partnerTenantMapRows = mapData as { partner_id: string; tenant_id: string }[];
    }
    const { count: subCount, error: subErr } = await supabase
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("subjects")
      .select("*", { count: "exact", head: true })
      .eq("tenant_id", tenantId);
    if (!subErr) {
      subjectsCountForTenant = subCount ?? 0;
    }
  }

  return {
    schemaReachable: true,
    connectionHint,
    tenantSource,
    tenant: tenant as { id: string; name: string } | null,
    activeConfig,
    counts: {
      biomarkers: bio.count ?? 0,
      domains: dom.count ?? 0,
      lenses: lens.count ?? 0,
      signalPatterns: sig.count ?? 0,
    },
    lensesPreview,
    domainsPreview,
    partnerTenantMapRows,
    subjectsCountForTenant,
  };
}

/** Phase C: v2 lens rows for v1 panel result ids (server-only; service role). */
export type UnifiedV2LensRow = {
  lens_code: string;
  label: string;
  score: number;
  band_id: string;
  summary_plain: string;
};

export type UnifiedV2PanelBridge = {
  panelResultId: string;
  testId: string;
  lenses: UnifiedV2LensRow[];
};

/**
 * Map v1 `panel_results.id` → v2 `tests` + `test_lens_results` when ingest has run.
 */
export async function getUnifiedV2BridgeForPanelResults(
  individualUserId: string,
  partnerId: string | null,
  panelResultIds: string[]
): Promise<Map<string, UnifiedV2PanelBridge>> {
  const out = new Map<string, UnifiedV2PanelBridge>();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || panelResultIds.length === 0) {
    return out;
  }

  const admin = createAdminClient();
  const { tenantId } = await resolveUnifiedTenantIdForPartner(partnerId);

  const { data: subject } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("subjects")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("external_subject_ref", individualUserId)
    .maybeSingle();

  if (!subject?.id) return out;

  const { data: tests } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("tests")
    .select("id, metadata, status")
    .eq("subject_id", subject.id)
    .eq("status", "final");

  const byPanel = new Map<string, string>();
  for (const t of tests ?? []) {
    const meta = t.metadata as { v1_panel_result_id?: string } | null;
    const prId = meta?.v1_panel_result_id;
    if (prId && panelResultIds.includes(prId)) {
      byPanel.set(prId, t.id as string);
    }
  }

  for (const prId of panelResultIds) {
    const testId = byPanel.get(prId);
    if (!testId) continue;

    const { data: testRow } = await admin
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("tests")
      .select("config_version")
      .eq("id", testId)
      .maybeSingle();

    const configVersion = testRow?.config_version as string | undefined;
    const catalogVersion = configVersion ? catalogConfigVersionForUnifiedConfig(configVersion) : undefined;

    const labelByCode = new Map<string, string>();
    const priorityByCode = new Map<string, number>();
    if (catalogVersion) {
      const { data: lensCatalog } = await admin
        .schema(UNIFIED_INFLAMMATION_SCHEMA)
        .from("lenses")
        .select("lens_code, label, ui_priority")
        .eq("tenant_id", tenantId)
        .eq("config_version", catalogVersion);

      for (const lc of lensCatalog ?? []) {
        const code = lc.lens_code as string;
        labelByCode.set(code, lc.label as string);
        priorityByCode.set(code, Number(lc.ui_priority));
      }
    }

    const { data: lensRows } = await admin
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("test_lens_results")
      .select("lens_code, score, band_id, summary_plain")
      .eq("test_id", testId);

    const mapped =
      (lensRows ?? []).map((r) => {
        const code = r.lens_code as string;
        return {
          lens_code: code,
          label: labelByCode.get(code) ?? code,
          score: r.score as number,
          band_id: r.band_id as string,
          summary_plain: r.summary_plain as string,
          _prio: priorityByCode.get(code) ?? 100,
        };
      }) ?? [];

    mapped.sort((a, b) => a._prio - b._prio);

    out.set(prId, {
      panelResultId: prId,
      testId,
      lenses: mapped.map(({ _prio: _p, ...rest }) => rest),
    });
  }

  return out;
}

/** Full v2 lens report for one panel (history page): catalog labels + domain rows + patterns. */
export type UnifiedV2DomainRow = {
  domain_code: string;
  label: string;
  score: number;
  band_id: string;
};

export type UnifiedV2LensTab = {
  lens_code: string;
  label: string;
  description_md: string | null;
  ui_priority: number;
  score: number;
  band_id: string;
  summary_plain: string;
  included_domain_codes: string[];
  /** Present for `athletic_performance` when migration `021` applied and ingest ran with framework. */
  detail_json?: Record<string, unknown> | null;
};

export type UnifiedV2PatternRow = {
  pattern_code: string;
  pattern_name: string;
  summary_plain: string;
  scope_type: string;
  trigger_logic: unknown;
};

export type UnifiedV2LensReport = {
  testId: string;
  lenses: UnifiedV2LensTab[];
  domainsByCode: Record<string, UnifiedV2DomainRow>;
  patterns: UnifiedV2PatternRow[];
};

/**
 * Patient report: lenses (ordered by ui_priority) with scores + domain rows for filtering by lens.
 */
export async function getUnifiedV2LensReportForPanelResult(
  individualUserId: string,
  partnerId: string | null,
  panelResultId: string
): Promise<UnifiedV2LensReport | null> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  const admin = createAdminClient();
  const { tenantId } = await resolveUnifiedTenantIdForPartner(partnerId);

  const { data: subject } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("subjects")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("external_subject_ref", individualUserId)
    .maybeSingle();

  if (!subject?.id) return null;

  const { data: test } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("tests")
    .select("id, config_version, status")
    .eq("subject_id", subject.id)
    .eq("status", "final")
    .eq("metadata->>v1_panel_result_id", panelResultId)
    .maybeSingle();

  if (!test?.id) return null;

  const testId = test.id as string;
  const configVersion = test.config_version as string;
  const catalogVersion = catalogConfigVersionForUnifiedConfig(configVersion);

  const { data: lensCatalog } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("lenses")
    .select("lens_code, label, description_md, ui_priority")
    .eq("tenant_id", tenantId)
    .eq("config_version", catalogVersion)
    .order("ui_priority", { ascending: true });

  const { data: lensResults } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("test_lens_results")
    .select("lens_code, score, band_id, summary_plain, included_domain_codes, detail_json")
    .eq("test_id", testId);

  const lrMap = new Map((lensResults ?? []).map((r) => [r.lens_code as string, r]));

  const lenses: UnifiedV2LensTab[] = [];
  for (const lc of lensCatalog ?? []) {
    const code = lc.lens_code as string;
    const row = lrMap.get(code);
    if (!row) continue;
    lenses.push({
      lens_code: code,
      label: lc.label as string,
      description_md: (lc.description_md as string) ?? null,
      ui_priority: Number(lc.ui_priority),
      score: row.score as number,
      band_id: row.band_id as string,
      summary_plain: row.summary_plain as string,
      included_domain_codes: (row.included_domain_codes as string[]) ?? [],
      detail_json: (row as { detail_json?: unknown }).detail_json as Record<string, unknown> | null | undefined,
    });
  }

  const { data: domainRows } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("test_domain_results")
    .select("domain_code, label, score, band_id")
    .eq("test_id", testId);

  const domainsByCode: Record<string, UnifiedV2DomainRow> = {};
  for (const d of domainRows ?? []) {
    const dc = d.domain_code as string;
    domainsByCode[dc] = {
      domain_code: dc,
      label: d.label as string,
      score: d.score as number,
      band_id: d.band_id as string,
    };
  }

  const { data: tpRows } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("test_pattern_results")
    .select("pattern_code, pattern_name, summary_plain, scope_type")
    .eq("test_id", testId);

  const patternCodes = (tpRows ?? []).map((p) => p.pattern_code as string);

  let sigRows: { pattern_code: string; trigger_logic: unknown; scope_type: string }[] = [];
  if (patternCodes.length > 0) {
    const { data } = await admin
      .schema(UNIFIED_INFLAMMATION_SCHEMA)
      .from("signal_patterns")
      .select("pattern_code, trigger_logic, scope_type")
      .eq("tenant_id", tenantId)
      .eq("config_version", catalogVersion)
      .in("pattern_code", patternCodes);
    sigRows = (data ?? []) as { pattern_code: string; trigger_logic: unknown; scope_type: string }[];
  }

  const sigMap = new Map(sigRows.map((s) => [s.pattern_code, s]));

  const patterns: UnifiedV2PatternRow[] = [];
  for (const tp of tpRows ?? []) {
    const code = tp.pattern_code as string;
    const sig = sigMap.get(code);
    patterns.push({
      pattern_code: code,
      pattern_name: tp.pattern_name as string,
      summary_plain: tp.summary_plain as string,
      scope_type: (tp.scope_type as string) || (sig?.scope_type as string) || "cross_lens",
      trigger_logic: sig?.trigger_logic ?? null,
    });
  }

  return { testId, lenses, domainsByCode, patterns };
}
