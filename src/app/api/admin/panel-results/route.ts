import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseDistributionMode, type DistributionMode } from "@/lib/distributionMode";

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
