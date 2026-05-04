import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { parseDistributionMode } from "@/lib/distributionMode";
import { emailProvidersOptimizationPlanRequested } from "@/lib/postmark/workflows";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Patient-triggered request for provider optimization guidance.
 * Body: { panel_result_id: string }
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

  const panelResultId = body.panel_result_id;
  if (!panelResultId || typeof panelResultId !== "string") {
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

  const { data: activePlan } = await admin
    .from("optimization_plans")
    .select("id")
    .eq("panel_result_id", panelResultId)
    .eq("status", "active")
    .maybeSingle();

  if (activePlan?.id) {
    return NextResponse.json({ error: "A plan is already available for this test." }, { status: 409 });
  }

  const { data: alreadyRequested } = await admin
    .from("notifications")
    .select("id")
    .eq("actor_id", appUser.id)
    .eq("kind", "optimization_plan_requested")
    .eq("panel_result_id", panelResultId)
    .limit(1)
    .maybeSingle();

  if (alreadyRequested?.id) {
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

  const dateLabel = new Date(panelResult.report_date || panelResult.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const patientDisplay = appUser.profile.full_name?.trim() || "A patient";
  const title = "Optimization plan alert";
  const bodyText = `${patientDisplay} has requested an optimization plan for the ${dateLabel} test report. Please review the panel and publish guidance when appropriate.`;
  const patientReceiptTitle = "Request sent";
  const patientReceiptBody = `Your request for an optimization plan for the ${dateLabel} test report has been sent to your care team.`;

  const rows = providers.map((p) => ({
    recipient_id: p.id,
    actor_id: appUser.id,
    kind: "optimization_plan_requested",
    title,
    body: bodyText,
    panel_result_id: panelResultId,
  }));
  rows.push({
    recipient_id: appUser.id,
    actor_id: appUser.id,
    kind: "optimization_plan_request_submitted",
    title: patientReceiptTitle,
    body: patientReceiptBody,
    panel_result_id: panelResultId,
  });

  const { error: insertErr } = await admin.from("notifications").insert(rows);
  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  void emailProvidersOptimizationPlanRequested(
    admin,
    providers.map((p) => p.id),
    { patientDisplay, dateLabel }
  );

  return NextResponse.json({ ok: true });
}
