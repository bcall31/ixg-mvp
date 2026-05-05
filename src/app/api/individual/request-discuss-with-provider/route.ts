import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { parseDistributionMode } from "@/lib/distributionMode";
import { emailProvidersDiscussRequest } from "@/lib/postmark/workflows";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Patient requests a follow-up discussion with their care team.
 * Body: { panel_result_id: string } — must be the patient's latest panel result.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "patient") {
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

  const admin = createAdminClient();

  const { data: panelResult, error: prErr } = await admin
    .from("panel_results")
    .select("id, user_id, report_date, created_at, distribution_mode")
    .eq("id", panelResultId)
    .single();

  if (prErr || !panelResult || panelResult.user_id !== appUser.id) {
    return NextResponse.json({ error: "Panel result not found" }, { status: 404 });
  }

  if (parseDistributionMode(panelResult.distribution_mode) === "provider_only") {
    return NextResponse.json(
      { error: "This test report is only available to your care team." },
      { status: 400 },
    );
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("discuss_with_provider_locked, discuss_with_provider_locked_for_panel_id")
    .eq("id", appUser.id)
    .maybeSingle();

  if (profile?.discuss_with_provider_locked && profile.discuss_with_provider_locked_for_panel_id === panelResultId) {
    return NextResponse.json({ ok: true, already_requested: true });
  }

  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return NextResponse.json({ error: "Your account is not linked to a provider organization." }, { status: 400 });
  }

  const { data: providers } = await admin
    .from("profiles")
    .select("id")
    .eq("partner_id", partnerId)
    .eq("role", "provider");

  if (!providers?.length) {
    return NextResponse.json({ error: "No provider accounts found for your organization." }, { status: 400 });
  }

  const patientDisplay = appUser.profile.full_name?.trim() || appUser.email?.split("@")[0] || "A patient";
  const title = "Discuss request";
  const bodyText = `${patientDisplay} would like to discuss their latest test results.`;
  const rows = providers.map((p) => ({
    recipient_id: p.id,
    actor_id: appUser.id,
    kind: "discuss_with_provider_requested",
    title,
    body: bodyText,
    panel_result_id: panelResultId,
  }));

  const { error: insertErr } = await admin.from("notifications").insert(rows);
  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  const { error: lockErr } = await admin
    .from("profiles")
    .update({
      discuss_with_provider_locked: true,
      discuss_with_provider_locked_for_panel_id: panelResultId,
    })
    .eq("id", appUser.id);

  if (lockErr) {
    return NextResponse.json({ error: lockErr.message }, { status: 500 });
  }

  void emailProvidersDiscussRequest(
    admin,
    providers.map((p) => p.id),
    { patientDisplay }
  );

  return NextResponse.json({ ok: true });
}
