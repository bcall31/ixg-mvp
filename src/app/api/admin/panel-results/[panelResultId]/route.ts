import { NextResponse } from "next/server";
import {
  isDistributionMode,
  parseDistributionMode,
  type DistributionMode,
} from "@/lib/distributionMode";
import { getAppUser } from "@/lib/data";
import { getIxgDefaultPartnerId } from "@/lib/ixgPartner";
import { assertPanelDistributionPartnerRules } from "@/lib/panelDistributionPartnerRules";
import {
  notifyPatientTestResultsReadyIfNeeded,
  notifyProvidersPanelResultsReadyIfNeeded,
} from "@/lib/postmark/workflows";
import { createAdminClient } from "@/lib/supabase/admin";
import { ingestPanelResultToUnifiedTest } from "@/lib/unifiedInflammationPipeline";

function nullableString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

const PANEL_TYPES: Record<number, string> = { 1: "APX", 2: "TAI", 3: "WLR" };

function formTypeLabel(type: number) {
  return PANEL_TYPES[type] ?? `Type ${type}`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ panelResultId: string }> }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { panelResultId } = await context.params;
  if (!panelResultId) {
    return NextResponse.json({ error: "Missing panel id" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: panel, error: pErr } = await admin
      .from("panel_results")
      .select("*")
      .eq("id", panelResultId)
      .maybeSingle();

    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });
    if (!panel) return NextResponse.json({ error: "Panel not found" }, { status: 404 });

    const { data: prmRows } = await admin
      .from("panel_result_markers")
      .select("id, report_form_id, marker_id, fold_value")
      .eq("panel_result_id", panelResultId);

    const formIds = Array.from(new Set((prmRows ?? []).map((r) => r.report_form_id)));
    const markerIds = Array.from(new Set((prmRows ?? []).map((r) => r.marker_id)));

    const { data: forms } =
      formIds.length > 0
        ? await admin.from("report_forms").select("id, name, type").in("id", formIds)
        : { data: [] as { id: string; name: string; type: number }[] };

    const { data: markers } =
      markerIds.length > 0
        ? await admin.from("markers").select("id, name, reference_range").in("id", markerIds)
        : { data: [] as { id: string; name: string; reference_range: string | null }[] };

    const formById = new Map((forms ?? []).map((f) => [f.id, f]));
    const markerById = new Map((markers ?? []).map((m) => [m.id, m]));

    const markerRows = (prmRows ?? []).map((r) => {
      const f = formById.get(r.report_form_id);
      const m = markerById.get(r.marker_id);
      return {
        id: r.id,
        report_form_id: r.report_form_id,
        form_name: f?.name ?? "—",
        form_type: f?.type ?? 0,
        form_type_label: f ? formTypeLabel(f.type) : "—",
        marker_id: r.marker_id,
        marker_name: m?.name ?? "—",
        reference_range: m?.reference_range ?? null,
        fold_value: r.fold_value as number | null,
      };
    });

    markerRows.sort((a, b) => {
      const fa = a.form_type - b.form_type;
      if (fa !== 0) return fa;
      return a.marker_name.localeCompare(b.marker_name);
    });

    let individual_name: string | null = null;
    let partner_name: string | null = null;
    if (panel.user_id) {
      const { data: prof } = await admin
        .from("profiles")
        .select("full_name, partner_id")
        .eq("id", panel.user_id)
        .maybeSingle();
      individual_name = prof?.full_name ?? null;
      if (prof?.partner_id) {
        const { data: part } = await admin
          .from("partners")
          .select("name")
          .eq("id", prof.partner_id)
          .maybeSingle();
        partner_name = part?.name ?? null;
      }
    }

    return NextResponse.json({
      panel,
      individual_name,
      partner_name,
      marker_rows: markerRows,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

type PatchBody = {
  panel?: Record<string, unknown>;
  markers?: { report_form_id: string; marker_id: string; fold_value: number | null }[];
  /** For `individual_only` validation; defaults to IXG when mode is individual_only and omitted. */
  partner_id?: string;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ panelResultId: string }> }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { panelResultId } = await context.params;
  if (!panelResultId) {
    return NextResponse.json({ error: "Missing panel id" }, { status: 400 });
  }

  let body: PatchBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const allowedPanelKeys = new Set([
    "accession_number",
    "dob",
    "sex",
    "accession_date",
    "report_date",
    "sample_type",
    "test_performed",
    "methodology",
    "provider_name",
    "report_published_by",
    "comments",
    "notes",
    "email",
    "distribution_mode",
  ]);

  try {
    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("panel_results")
      .select("id, user_id, distribution_mode")
      .eq("id", panelResultId)
      .maybeSingle();
    if (!existing) return NextResponse.json({ error: "Panel not found" }, { status: 404 });

    let effectiveDistributionMode: DistributionMode = parseDistributionMode(existing.distribution_mode);
    if (body.panel && typeof body.panel === "object" && "distribution_mode" in body.panel) {
      const v = body.panel.distribution_mode;
      const val = v === "" ? null : v;
      if (!isDistributionMode(val)) {
        return NextResponse.json({ error: "Invalid distribution_mode" }, { status: 400 });
      }
      effectiveDistributionMode = val;
    }

    const partnerIdFromBody = nullableString(body.partner_id);
    const partnerIdForAssert =
      partnerIdFromBody ??
      (effectiveDistributionMode === "individual_only" ? getIxgDefaultPartnerId() : null);

    const rules = await assertPanelDistributionPartnerRules(admin, {
      distributionMode: effectiveDistributionMode,
      partnerIdFromRequest: partnerIdForAssert,
      panelUserId: existing.user_id,
    });
    if (!rules.ok) {
      return NextResponse.json({ error: rules.error }, { status: 400 });
    }

    let panelUpdated = false;
    if (body.panel && typeof body.panel === "object") {
      const updates: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(body.panel)) {
        if (!allowedPanelKeys.has(k)) continue;
        if (k === "distribution_mode") {
          const val = v === "" ? null : v;
          if (!isDistributionMode(val)) {
            return NextResponse.json(
              { error: "Invalid distribution_mode" },
              { status: 400 },
            );
          }
          updates[k] = val;
          continue;
        }
        updates[k] = v === "" ? null : v;
      }
      if (Object.keys(updates).length > 0) {
        updates.updated_at = new Date().toISOString();
        const { error: uErr } = await admin.from("panel_results").update(updates).eq("id", panelResultId);
        if (uErr) return NextResponse.json({ error: uErr.message }, { status: 400 });
        panelUpdated = true;
      }
    }

    let markersTouched = false;
    if (body.markers !== undefined) {
      if (!Array.isArray(body.markers)) {
        return NextResponse.json({ error: "markers must be an array when provided" }, { status: 400 });
      }
      for (const row of body.markers) {
        if (!row.report_form_id || !row.marker_id) {
          return NextResponse.json({ error: "Each marker needs report_form_id and marker_id" }, { status: 400 });
        }
        if (row.fold_value != null && typeof row.fold_value !== "number") {
          return NextResponse.json({ error: "fold_value must be numeric or null" }, { status: 400 });
        }
      }

      const { error: delErr } = await admin.from("panel_result_markers").delete().eq("panel_result_id", panelResultId);
      if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 });

      const inserts = body.markers
        .filter((r) => r.fold_value != null && Number.isFinite(r.fold_value))
        .map((r) => ({
          panel_result_id: panelResultId,
          report_form_id: r.report_form_id,
          marker_id: r.marker_id,
          fold_value: r.fold_value as number,
        }));

      if (inserts.length > 0) {
        const { error: insErr } = await admin.from("panel_result_markers").insert(inserts);
        if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });
      }
      markersTouched = true;
    }

    const shouldIngest = panelUpdated || markersTouched;
    const ingest = shouldIngest ? await ingestPanelResultToUnifiedTest(panelResultId) : { ok: true as const };

    const origin = new URL(request.url).origin;
    await notifyPatientTestResultsReadyIfNeeded(admin, panelResultId, origin);
    await notifyProvidersPanelResultsReadyIfNeeded(admin, panelResultId, origin);

    if (!ingest.ok) {
      return NextResponse.json(
        { ok: true, warning: ingest.error ?? "Unified ingest did not complete" },
        { status: 200 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
