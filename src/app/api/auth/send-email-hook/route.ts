import { NextResponse } from "next/server";
import { Webhook } from "standardwebhooks";

import { isPostmarkConfigured } from "@/lib/postmark/index";

/** Node runtime: Standard Webhooks + Postmark client expect full Node crypto / fetch behavior. */
export const runtime = "nodejs";
import {
  sendAuthHookEmails,
  type SupabaseHookEmailData,
  type SupabaseHookUser,
  webhookSigningKey,
} from "@/lib/postmark/supabaseAuthHook";

/**
 * Supabase Auth → Send Email hook (HTTP).
 * Configure in Dashboard → Authentication → Hooks → Send Email → your deployed URL:
 *   POST https://<your-domain>/api/auth/send-email-hook
 *
 * Requires: SEND_EMAIL_HOOK_SECRET, NEXT_PUBLIC_SUPABASE_URL, POSTMARK_SERVER_TOKEN, POSTMARK_FROM_EMAIL
 *
 * GET/OPTIONS: dashboard "test" or browser checks use GET; only POST carries signed payloads — without GET, those show 405.
 *
 * @see https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    message: "Send Email hook — use POST with Standard Webhooks signature (Supabase Auth).",
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      Allow: "GET, POST, OPTIONS",
    },
  });
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!supabaseUrl) {
    return NextResponse.json({ error: "NEXT_PUBLIC_SUPABASE_URL is not set" }, { status: 503 });
  }
  if (!process.env.SEND_EMAIL_HOOK_SECRET?.trim()) {
    return NextResponse.json({ error: "SEND_EMAIL_HOOK_SECRET is not set" }, { status: 503 });
  }
  if (!isPostmarkConfigured() || !process.env.POSTMARK_FROM_EMAIL?.trim()) {
    return NextResponse.json({ error: "Postmark is not configured" }, { status: 503 });
  }

  const payload = await request.text();
  const headers = Object.fromEntries(request.headers);

  let verified: { user: SupabaseHookUser; email_data: SupabaseHookEmailData };
  try {
    const wh = new Webhook(webhookSigningKey());
    verified = wh.verify(payload, headers) as { user: SupabaseHookUser; email_data: SupabaseHookEmailData };
  } catch (e) {
    console.warn("[send-email-hook] webhook verify failed:", e);
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  try {
    await sendAuthHookEmails(supabaseUrl, verified.user, verified.email_data);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    console.error("[send-email-hook] Postmark send failed:", e);
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({});
}
