import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import {
  notifyPatientTestResultsReadyIfNeeded,
  notifyProvidersPanelResultsReadyIfNeeded,
} from "@/lib/postmark/workflows";
import { createAdminClient } from "@/lib/supabase/admin";
import { ingestPanelResultToUnifiedTest } from "@/lib/unifiedInflammationPipeline";

/**
 * POST /api/admin/ingest-unified-panel
 * Body: { panel_result_id: string }
 * Runs v2 ingest + scoring (Phase B). Admin only.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { panel_result_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const panelResultId = typeof body.panel_result_id === "string" ? body.panel_result_id.trim() : "";
  if (!panelResultId) {
    return NextResponse.json({ error: "panel_result_id is required" }, { status: 400 });
  }

  const result = await ingestPanelResultToUnifiedTest(panelResultId);

  const origin = new URL(request.url).origin;
  const admin = createAdminClient();
  await notifyPatientTestResultsReadyIfNeeded(admin, panelResultId, origin);
  await notifyProvidersPanelResultsReadyIfNeeded(admin, panelResultId, origin);

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error ?? "Ingest failed" },
      { status: 422 }
    );
  }

  return NextResponse.json({ ok: true, test_id: result.testId });
}
