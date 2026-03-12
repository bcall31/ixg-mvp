import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";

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
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const nextParam = allowedNext(searchParams.get("next"));

  const appUser = await getAppUser();
  if (!appUser) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", nextParam);
    return NextResponse.redirect(url);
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
