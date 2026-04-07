import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

/** Allowed redirect pathnames after auth (prevents open redirect). */
function allowedNext(next: string | null): string {
  if (!next || typeof next !== "string") return "/app";
  const path = next.startsWith("/") ? next : `/${next}`;
  if (path.startsWith("/app") || path.startsWith("/admin-portal") || path === "/set-password") {
    return path;
  }
  return "/app";
}

async function handleCallback(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = allowedNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const authNext = next !== "/app" ? `/auth/next?next=${encodeURIComponent(next)}` : "/auth/next";
      return NextResponse.redirect(`${origin}${authNext}`);
    }
  }

  return NextResponse.redirect(
    `${origin}/sign-in?error=auth&next=${encodeURIComponent(next)}`
  );
}

export async function GET(request: Request) {
  return handleCallback(request);
}

/** Some email clients / redirect chains POST here; same behavior as GET (PKCE uses query string). */
export async function POST(request: Request) {
  return handleCallback(request);
}
