import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { parseDistributionMode } from "@/lib/distributionMode";
import { isPostmarkConfigured, sendTransactionalEmail } from "@/lib/postmark/index";

/** Public site URL for links in emails (optional). */
function appOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "";
}

function resolveOrigin(override?: string): string {
  const o = override?.trim().replace(/\/$/, "");
  if (o) return o;
  return appOrigin();
}

async function getUserEmail(
  admin: SupabaseClient,
  userId: string
): Promise<string | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user?.email) return null;
  return data.user.email;
}

/**
 * After in-app notifications are created: email each provider about a new plan request.
 * Best-effort; logs and swallows errors so the API response still succeeds.
 */
export async function emailProvidersOptimizationPlanRequested(
  admin: SupabaseClient,
  providerUserIds: string[],
  params: { patientDisplay: string; dateLabel: string }
): Promise<void> {
  if (!isPostmarkConfigured() || providerUserIds.length === 0) return;

  const origin = appOrigin();
  const appLink = origin ? `${origin}/admin-portal` : "";
  const subject = "Optimization plan requested";
  const text = `${params.patientDisplay} requested an optimization plan for the ${params.dateLabel} test report.${
    appLink ? `\n\nOpen the admin portal: ${appLink}` : ""
  }`;
  const html = `<p><strong>${escapeHtml(params.patientDisplay)}</strong> requested an optimization plan for the <strong>${escapeHtml(
    params.dateLabel
  )}</strong> test report.</p>${
    appLink ? `<p><a href="${escapeHtml(appLink)}">Open provider portal</a></p>` : ""
  }`;

  for (const id of providerUserIds) {
    try {
      const to = await getUserEmail(admin, id);
      if (!to) continue;
      await sendTransactionalEmail({
        to,
        subject,
        textBody: text,
        htmlBody: html,
        tag: "optimization_plan_requested",
      });
    } catch (e) {
      console.warn("[postmark] optimization_plan_requested email failed for", id, e);
    }
  }
}

/**
 * Patient tapped "Discuss with your provider" — notify providers by email (in addition to in-app notification).
 */
export async function emailProvidersDiscussRequest(
  admin: SupabaseClient,
  providerUserIds: string[],
  params: { patientDisplay: string }
): Promise<void> {
  if (!isPostmarkConfigured() || providerUserIds.length === 0) return;

  const origin = appOrigin();
  const appLink = origin ? `${origin}/app` : "";
  const subject = "Discuss test results";
  const line = `${params.patientDisplay} would like to discuss their latest test results.`;
  const text = `${line}${
    appLink ? `\n\nOpen the app to acknowledge and follow up:\n${appLink}` : ""
  }`;
  const html = `<p><strong>${escapeHtml(params.patientDisplay)}</strong> would like to discuss their latest test results.</p>${
    appLink ? `<p><a href="${escapeHtml(appLink)}">Open app</a></p>` : ""
  }`;

  for (const id of providerUserIds) {
    try {
      const to = await getUserEmail(admin, id);
      if (!to) continue;
      await sendTransactionalEmail({
        to,
        subject,
        textBody: text,
        htmlBody: html,
        tag: "discuss_with_provider_requested",
      });
    } catch (e) {
      console.warn("[postmark] discuss_with_provider_requested email failed for", id, e);
    }
  }
}

export type PatientPlanEmailVariant = "new" | "updated";

/**
 * After a plan is published or updated: email the patient (in addition to in-app notification for POST).
 * Pass `origin` from the API route (`new URL(request.url).origin`) so links work when NEXT_PUBLIC_SITE_URL is unset.
 */
function formatReportDateLabel(reportDate: string | null): string {
  if (!reportDate) return "latest";
  const d = new Date(reportDate);
  if (Number.isNaN(d.getTime())) return "latest";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Patient notification: lab / admin entered marker values for their test.
 * Best-effort; logs failures. Caller should set `results_email_sent_at` only after success.
 */
export async function emailPatientTestResultsReady(
  admin: SupabaseClient,
  patientUserId: string,
  params: {
    panelResultId: string;
    dateLabel: string;
    origin?: string;
  }
): Promise<void> {
  if (!isPostmarkConfigured()) {
    console.warn("[postmark] test_results_ready skipped: Postmark not configured");
    return;
  }

  const to = await getUserEmail(admin, patientUserId);
  if (!to) {
    console.warn("[postmark] test_results_ready: no email for user", patientUserId);
    return;
  }

  const origin = resolveOrigin(params.origin);
  const reportPath = `/app/history/${params.panelResultId}`;
  const reportUrl = origin ? `${origin}${reportPath}` : "";
  const subject = "Your CoreSignals results are ready";

  const lead = `Your CoreSignals Report for ${params.dateLabel} is available in the app.`;

  const text = `${lead}${
    reportUrl
      ? `\n\nView your CoreSignals report:\n${reportUrl}`
      : origin
        ? `\n\nSign in: ${origin}/sign-in`
        : ""
  }`;

  const html = `<p>${escapeHtml(lead)}</p>${
    reportUrl
      ? `<p><a href="${escapeHtml(reportUrl)}" style="color:#2563eb;font-weight:600;">View your CoreSignals report</a></p>`
      : origin
        ? `<p><a href="${escapeHtml(`${origin}/sign-in`)}">Sign in to the app</a></p>`
        : ""
  }`;

  await sendTransactionalEmail({
    to,
    subject,
    textBody: text,
    htmlBody: html,
    tag: "test_results_ready",
    metadata: {
      panel_result_id: params.panelResultId
    },
  });
}

/**
 * Send the results-ready email once per panel result (when marker rows exist and patient is linked).
 * Idempotent via `panel_results.results_email_sent_at`.
 * Skips patient email when `distribution_mode` is `provider_only` (read from DB).
 */
export async function notifyPatientTestResultsReadyIfNeeded(
  admin: SupabaseClient,
  panelResultId: string,
  origin?: string
): Promise<void> {
  if (!isPostmarkConfigured()) return;

  const { data: panel, error: pErr } = await admin
    .from("panel_results")
    .select("user_id, report_date, results_email_sent_at, distribution_mode")
    .eq("id", panelResultId)
    .maybeSingle();

  if (pErr || !panel?.user_id || panel.results_email_sent_at) return;

  if (parseDistributionMode(panel.distribution_mode) === "provider_only") {
    return;
  }

  const { count, error: cErr } = await admin
    .from("panel_result_markers")
    .select("id", { count: "exact", head: true })
    .eq("panel_result_id", panelResultId);

  if (cErr || !count || count < 1) return;

  try {
    await emailPatientTestResultsReady(admin, panel.user_id as string, {
      panelResultId,
      dateLabel: formatReportDateLabel(panel.report_date as string | null),
      origin,
    });
    await admin
      .from("panel_results")
      .update({ results_email_sent_at: new Date().toISOString() })
      .eq("id", panelResultId);
  } catch (e) {
    console.warn("[postmark] test_results_ready notify failed", panelResultId, e);
  }
}

/**
 * Email each provider in the patient's partner org when a provider-only report has marker data.
 * Idempotent via `panel_results.provider_results_email_sent_at`.
 */
export async function emailProvidersPanelResultsReady(
  admin: SupabaseClient,
  providerUserIds: string[],
  params: {
    patientDisplay: string;
    dateLabel: string;
    patientUserId: string;
    panelResultId: string;
    origin?: string;
  }
): Promise<boolean> {
  if (!isPostmarkConfigured() || providerUserIds.length === 0) return false;

  const origin = resolveOrigin(params.origin);
  const detailPath = `/app/individuals/${encodeURIComponent(params.patientUserId)}?openResultId=${encodeURIComponent(params.panelResultId)}`;
  const detailUrl = origin ? `${origin}${detailPath}` : "";
  const subject = "Provider-only CoreSignals report ready";
  const lead = `A provider-only CoreSignals report for ${params.patientDisplay} (${params.dateLabel}) is ready to review.`;
  const text = `${lead}${
    detailUrl
      ? `\n\nView in the app:\n${detailUrl}`
      : origin
        ? `\n\nSign in: ${origin}/sign-in`
        : ""
  }`;
  const html = `<p>${escapeHtml(lead)}</p>${
    detailUrl
      ? `<p><a href="${escapeHtml(detailUrl)}" style="color:#2563eb;font-weight:600;">Open report in app</a></p>`
      : origin
        ? `<p><a href="${escapeHtml(`${origin}/sign-in`)}">Sign in to the app</a></p>`
        : ""
  }`;

  let anySent = false;
  for (const id of providerUserIds) {
    try {
      const to = await getUserEmail(admin, id);
      if (!to) continue;
      await sendTransactionalEmail({
        to,
        subject,
        textBody: text,
        htmlBody: html,
        tag: "panel_results_ready_provider_only",
        metadata: { panel_result_id: params.panelResultId },
      });
      anySent = true;
    } catch (e) {
      console.warn("[postmark] panel_results_ready_provider_only failed for", id, e);
    }
  }
  return anySent;
}

export async function notifyProvidersPanelResultsReadyIfNeeded(
  admin: SupabaseClient,
  panelResultId: string,
  origin?: string
): Promise<void> {
  if (!isPostmarkConfigured()) return;

  const { data: panel, error: pErr } = await admin
    .from("panel_results")
    .select(
      "user_id, report_date, created_at, distribution_mode, provider_results_email_sent_at"
    )
    .eq("id", panelResultId)
    .maybeSingle();

  if (pErr || !panel?.user_id || panel.provider_results_email_sent_at) return;

  if (parseDistributionMode(panel.distribution_mode) !== "provider_only") {
    return;
  }

  const { count, error: cErr } = await admin
    .from("panel_result_markers")
    .select("id", { count: "exact", head: true })
    .eq("panel_result_id", panelResultId);

  if (cErr || !count || count < 1) return;

  const { data: patientProfile, error: profErr } = await admin
    .from("profiles")
    .select("partner_id, full_name")
    .eq("id", panel.user_id as string)
    .maybeSingle();

  if (profErr || !patientProfile?.partner_id) {
    console.warn(
      "[postmark] panel_results_ready_provider_only: no partner_id for patient",
      panelResultId,
    );
    return;
  }

  const partnerId = patientProfile.partner_id as string;

  const { data: providers, error: provErr } = await admin
    .from("profiles")
    .select("id")
    .eq("partner_id", partnerId)
    .eq("role", "provider");

  if (provErr || !providers?.length) {
    console.warn(
      "[postmark] panel_results_ready_provider_only: no provider users for partner",
      partnerId,
    );
    return;
  }

  const dateSource = (panel.report_date as string | null) ?? (panel.created_at as string | null);
  const dateLabel = formatReportDateLabel(dateSource);
  const patientDisplay = (patientProfile.full_name as string | null)?.trim() || "A patient";

  const anySent = await emailProvidersPanelResultsReady(
    admin,
    providers.map((p) => p.id as string),
    {
      patientDisplay,
      dateLabel,
      patientUserId: panel.user_id as string,
      panelResultId,
      origin,
    },
  );

  if (!anySent) return;

  try {
    await admin
      .from("panel_results")
      .update({ provider_results_email_sent_at: new Date().toISOString() })
      .eq("id", panelResultId);
  } catch (e) {
    console.warn("[postmark] panel_results_ready_provider_only timestamp update failed", panelResultId, e);
  }
}

export async function emailPatientOptimizationPlanPublished(
  admin: SupabaseClient,
  patientUserId: string,
  params: {
    dateLabel: string;
    panelResultId?: string;
    variant?: PatientPlanEmailVariant;
    /** Prefer request origin from Route Handler for reliable links on Vercel preview/prod. */
    origin?: string;
  }
): Promise<void> {
  if (!isPostmarkConfigured()) {
    console.warn("[postmark] optimization_plan_published skipped: Postmark not configured");
    return;
  }

  try {
    const to = await getUserEmail(admin, patientUserId);
    if (!to) {
      console.warn("[postmark] optimization_plan_published: no email for user", patientUserId);
      return;
    }

    const origin = resolveOrigin(params.origin);
    const planPath = params.panelResultId
      ? `/app/optimization-reports/${params.panelResultId}`
      : "/app/plan";
    const planUrl = origin ? `${origin}${planPath}` : "";
    const variant = params.variant ?? "new";

    const subject =
      variant === "updated"
        ? "Your optimization plan was updated"
        : "You have a new optimization plan";

    const lead =
      variant === "updated"
        ? `Your provider updated your optimization plan for your ${params.dateLabel} CoreSignals Report.`
        : `You have a new optimization plan for your ${params.dateLabel} CoreSignals Report.`;

    const text = `${lead}${
      planUrl
        ? `\n\nOpen your plan:\n${planUrl}`
        : origin
          ? `\n\nSign in to the app: ${origin}/sign-in`
          : ""
    }`;

    const html = `<p>${escapeHtml(lead)}</p>${
      planUrl
        ? `<p><a href="${escapeHtml(planUrl)}" style="color:#2563eb;font-weight:600;">View your optimization plan</a></p>`
        : origin
          ? `<p><a href="${escapeHtml(`${origin}/sign-in`)}">Sign in to the app</a></p>`
          : ""
    }`;

    await sendTransactionalEmail({
      to,
      subject,
      textBody: text,
      htmlBody: html,
      tag: variant === "updated" ? "optimization_plan_updated" : "optimization_plan_published",
    });
  } catch (e) {
    console.warn("[postmark] optimization_plan_published email failed", e);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
