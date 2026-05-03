import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { assertPanelDistributionPartnerRules } from "@/lib/panelDistributionPartnerRules";
import { isDistributionMode, parseDistributionMode, type DistributionMode } from "@/lib/distributionMode";
import { notifyPatientTestResultsReadyIfNeeded } from "@/lib/postmark/workflows";
import { createAdminClient } from "@/lib/supabase/admin";
import { ingestPanelResultToUnifiedTest } from "@/lib/unifiedInflammationPipeline";


function nullableString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

type AdminPanelListRow = {
  id: string;
  user_id: string | null;
  individual_name: string | null;
  partner_id: string | null;
  partner_name: string | null;
  accession_number: string | null;
  report_date: string | null;
  created_at: string;
  updated_at: string;
  sample_type: string | null;
  provider_name: string | null;
  email: string | null;
  distribution_mode: DistributionMode;
  marker_count: number;
};

type PostMarkerRow = { report_form_id: string; marker_id: string; fold_value: number };

/**
 * POST /api/admin/panel-results
 * Creates a panel result, optional marker rows, unified ingest, and patient notification (admin only).
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
  if (!userId) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }

  if (!isDistributionMode(body.distribution_mode)) {
    return NextResponse.json({ error: "Invalid or missing distribution_mode" }, { status: 400 });
  }
  const distributionMode = body.distribution_mode;

  const partnerIdFromRequest = nullableString(body.partner_id);

  const markersRaw = body.markers;
  if (markersRaw !== undefined && !Array.isArray(markersRaw)) {
    return NextResponse.json({ error: "markers must be an array when provided" }, { status: 400 });
  }

  const markerRows: PostMarkerRow[] = [];
  for (const row of markersRaw ?? []) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const reportFormId = typeof r.report_form_id === "string" ? r.report_form_id.trim() : "";
    const markerId = typeof r.marker_id === "string" ? r.marker_id.trim() : "";
    const fold = r.fold_value;
    if (!reportFormId || !markerId) {
      return NextResponse.json(
        { error: "Each marker requires report_form_id and marker_id" },
        { status: 400 },
      );
    }
    if (typeof fold !== "number" || !Number.isFinite(fold)) {
      continue;
    }
    markerRows.push({ report_form_id: reportFormId, marker_id: markerId, fold_value: fold });
  }

  const insertPayload = {
    user_id: userId,
    distribution_mode: distributionMode,
    email: nullableString(body.email),
    accession_number: nullableString(body.accession_number),
    dob: nullableString(body.dob),
    sex: nullableString(body.sex),
    accession_date: nullableString(body.accession_date),
    report_date: nullableString(body.report_date),
    sample_type: nullableString(body.sample_type),
    test_performed: nullableString(body.test_performed),
    methodology: nullableString(body.methodology),
    provider_name: nullableString(body.provider_name),
    report_published_by: nullableString(body.report_published_by),
    comments: nullableString(body.comments),
    notes: nullableString(body.notes),
  };

  try {
    const admin = createAdminClient();

    const rules = await assertPanelDistributionPartnerRules(admin, {
      distributionMode,
      partnerIdFromRequest,
      panelUserId: userId,
    });
    if (!rules.ok) {
      return NextResponse.json({ error: rules.error }, { status: 400 });
    }

    const { data: inserted, error: insertErr } = await admin
      .from("panel_results")
      .insert(insertPayload)
      .select("id")
      .single();

    if (insertErr || !inserted?.id) {
      return NextResponse.json(
        { error: insertErr?.message ?? "Failed to create panel result" },
        { status: 400 },
      );
    }

    const panelResultId = inserted.id as string;

    if (markerRows.length > 0) {
      const { error: markersErr } = await admin.from("panel_result_markers").insert(
        markerRows.map((m) => ({
          panel_result_id: panelResultId,
          report_form_id: m.report_form_id,
          marker_id: m.marker_id,
          fold_value: m.fold_value,
        })),
      );
      if (markersErr) {
        await admin.from("panel_results").delete().eq("id", panelResultId);
        return NextResponse.json({ error: markersErr.message }, { status: 400 });
      }
    }

    const ingestResult = await ingestPanelResultToUnifiedTest(panelResultId);
    const origin = new URL(request.url).origin;

    // if the distribution mode is provider only, don't notify the patient
    if (distributionMode === "individual_plus_provider" || distributionMode === "individual_only") {
      await notifyPatientTestResultsReadyIfNeeded(admin, panelResultId, origin);
    }

    if (!ingestResult.ok) {
      return NextResponse.json(
        { ok: false, panel_result_id: panelResultId, error: ingestResult.error ?? "Ingest failed" },
        { status: 422 },
      );
    }

    return NextResponse.json({ ok: true, panel_result_id: panelResultId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * GET /api/admin/panel-results
 * Lists all panel results for admin search/sort UI.
 */
export async function GET() {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const admin = createAdminClient();
    const { data: panels, error: pErr } = await admin
      .from("panel_results")
      .select(
        "id, user_id, accession_number, report_date, created_at, updated_at, sample_type, provider_name, email, distribution_mode"
      )
      .order("created_at", { ascending: false });

    if (pErr) {
      return NextResponse.json({ error: pErr.message }, { status: 400 });
    }

    const userIds = Array.from(
      new Set((panels ?? []).map((p) => p.user_id).filter((id): id is string => Boolean(id)))
    );

    const profileByUser = new Map<
      string,
      { full_name: string | null; partner_id: string | null }
    >();
    if (userIds.length) {
      const { data: profs } = await admin
        .from("profiles")
        .select("id, full_name, partner_id")
        .in("id", userIds);
      for (const p of profs ?? []) {
        profileByUser.set(p.id, { full_name: p.full_name, partner_id: p.partner_id });
      }
    }

    const partnerIds = Array.from(
      new Set(
        [...profileByUser.values()]
          .map((p) => p.partner_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    const partnerNameById = new Map<string, string>();
    if (partnerIds.length) {
      const { data: partners } = await admin.from("partners").select("id, name").in("id", partnerIds);
      for (const x of partners ?? []) partnerNameById.set(x.id, x.name ?? "");
    }

    const panelIds = (panels ?? []).map((p) => p.id);
    const markerCountByPanel = new Map<string, number>();
    if (panelIds.length) {
      const { data: prmRows } = await admin
        .from("panel_result_markers")
        .select("panel_result_id")
        .in("panel_result_id", panelIds);
      for (const r of prmRows ?? []) {
        const pid = r.panel_result_id as string;
        markerCountByPanel.set(pid, (markerCountByPanel.get(pid) ?? 0) + 1);
      }
    }

    const rows: AdminPanelListRow[] = (panels ?? []).map((p) => {
      const prof = p.user_id ? profileByUser.get(p.user_id) : undefined;
      const partnerId = prof?.partner_id ?? null;
      return {
        id: p.id,
        user_id: p.user_id,
        individual_name: prof?.full_name ?? null,
        partner_id: partnerId,
        partner_name: partnerId ? (partnerNameById.get(partnerId) ?? null) : null,
        accession_number: p.accession_number,
        report_date: p.report_date,
        created_at: p.created_at,
        updated_at: p.updated_at,
        sample_type: p.sample_type,
        provider_name: p.provider_name,
        email: p.email,
        distribution_mode: parseDistributionMode(p.distribution_mode),
        marker_count: markerCountByPanel.get(p.id) ?? 0,
      };
    });

    return NextResponse.json({ panels: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
