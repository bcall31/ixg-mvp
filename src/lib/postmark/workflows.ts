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

export type PatientPlanEmailVariant = "new" | "updated";

/**
 * After a plan is published or updated: email the patient (in addition to in-app notification for POST).
 * Pass `origin` from the API route (`new URL(request.url).origin`) so links work when NEXT_PUBLIC_SITE_URL is unset.
 */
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
        ? `Your provider updated your optimization plan for your ${params.dateLabel} test report.`
        : `You have a new optimization plan for your ${params.dateLabel} test report.`;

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
