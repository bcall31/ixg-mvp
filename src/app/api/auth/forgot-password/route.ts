import { NextResponse } from "next/server";
import { authConfirmSetPasswordUrl } from "@/lib/auth/authConfirmRedirect";
import { publicAppOriginFromRequest } from "@/lib/auth/publicAppOrigin";
import { createClient } from "@/lib/supabase/server";

/**
 * POST { email } — sends Supabase recovery email with redirect_to derived from
 * NEXT_PUBLIC_SITE_URL (preferred) or request Host, never from a stale client origin.
 */
export async function POST(request: Request) {
  let body: { email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  const origin = publicAppOriginFromRequest(request);
  if (!origin) {
    return NextResponse.json(
      { error: "Server misconfiguration: set NEXT_PUBLIC_SITE_URL or Host header." },
      { status: 500 }
    );
  }

  const redirectTo = authConfirmSetPasswordUrl(origin);

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
