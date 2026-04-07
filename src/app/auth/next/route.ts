import { NextResponse } from "next/server";
import { getAppUserForAuthUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Allowed redirect pathnames (prevents open redirect). */
function allowedNext(next: string | null): string {
  if (!next || typeof next !== "string") return "/app";
  const path = next.startsWith("/") ? next : `/${next}`;
  if (path.startsWith("/app") || path.startsWith("/admin-portal") || path === "/set-password") {
    return path;
  }
  return "/app";
}

/**
 * Post-login redirect: send user to the correct destination by role.
 * Providers go to /app/dashboard; others go to the requested next or /app.
 */
async function handleAuthNext(request: Request) {
  const { searchParams } = new URL(request.url);
  const nextParam = allowedNext(searchParams.get("next"));

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", nextParam);
    return NextResponse.redirect(url);
  }

  // Use the same Supabase client for profile rows — a second createClient() in getAppUser() could
  // run without the same session cookies in Route Handlers when cookie writes are no-ops.
  const appUser = await getAppUserForAuthUser(supabase, authUser);
  if (!appUser) {
    // Do not send to /sign-in while a session exists — middleware would redirect back here (loop).
    return NextResponse.redirect(new URL("/auth/account-issue", request.url));
  }

  if (nextParam === "/set-password") {
    return NextResponse.redirect(new URL("/set-password", request.url));
  }

  if (appUser.profile.role === "provider") {
    return NextResponse.redirect(new URL("/app/dashboard", request.url));
  }
  if (appUser.profile.role === "admin") {
    const adminDest =
      nextParam.startsWith("/admin-portal") ? nextParam : "/admin-portal";
    return NextResponse.redirect(new URL(adminDest, request.url));
  }

  return NextResponse.redirect(new URL(nextParam, request.url));
}

export async function GET(request: Request) {
  return handleAuthNext(request);
}

export async function POST(request: Request) {
  return handleAuthNext(request);
}
