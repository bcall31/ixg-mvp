import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isPostmarkConfigured, sendTransactionalEmail } from "@/lib/postmark/index";

/** Public site URL for links in emails (optional). */
function appOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "";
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
 * After a plan is published: email the patient (in addition to in-app notification).
 */
export async function emailPatientOptimizationPlanPublished(
  admin: SupabaseClient,
  patientUserId: string,
  params: { dateLabel: string }
): Promise<void> {
  if (!isPostmarkConfigured()) return;

  try {
    const to = await getUserEmail(admin, patientUserId);
    if (!to) return;

    const origin = appOrigin();
    const appLink = origin ? `${origin}/app` : "";
    const subject = "New optimization plan available";
    const text = `Your provider published a new optimization plan for your ${params.dateLabel} test report.${
      appLink ? `\n\nView it in the app: ${appLink}` : ""
    }`;
    const html = `<p>Your provider published a new optimization plan for your <strong>${escapeHtml(
      params.dateLabel
    )}</strong> test report.</p>${
      appLink ? `<p><a href="${escapeHtml(appLink)}">Open your dashboard</a></p>` : ""
    }`;

    await sendTransactionalEmail({
      to,
      subject,
      textBody: text,
      htmlBody: html,
      tag: "optimization_plan_published",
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
