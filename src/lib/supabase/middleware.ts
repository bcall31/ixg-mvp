import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh session and apply cookie updates
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // 307 redirects preserve POST; some email/redirect chains POST to /sign-in, which only serves GET → 405.
  // 303 forces the follow-up to use GET.
  if (request.method === "POST" && pathname === "/sign-in") {
    return NextResponse.redirect(request.nextUrl, 303);
  }

  // Public routes: landing, auth callback, sign-in, sign-up, forgot-password
  if (
    pathname === "/" ||
    pathname.startsWith("/auth/") ||
    pathname === "/sign-in" ||
    pathname === "/sign-up" ||
    pathname === "/forgot-password"
  ) {
    // Let /auth/next run so it can do role-based redirect; don't redirect logged-in users back to it.
    // Do not redirect away from /sign-in: sign-out navigates here and cookies must clear without
    // immediately bouncing back to /auth/next (otherwise users cannot sign out).
    // Do not redirect these /auth/* routes — otherwise: account-issue ↔ auth/next loops; sign-out
    // never runs; OAuth callback can break.
    const skipLoggedInBounceToAuthNext =
      pathname === "/auth/next" ||
      pathname === "/sign-in" ||
      pathname === "/forgot-password" ||
      pathname === "/auth/account-issue" ||
      pathname === "/auth/sign-out" ||
      pathname.startsWith("/auth/callback") ||
      pathname.startsWith("/auth/confirm");

    if (user && !skipLoggedInBounceToAuthNext) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/auth/next";
      const next = pathname === "/sign-in" ? request.nextUrl.searchParams.get("next") : null;
      const safeNext = next && next.startsWith("/") && (next.startsWith("/app") || next.startsWith("/admin-portal") || next === "/set-password");
      if (safeNext) redirectUrl.searchParams.set("next", next!);
      else redirectUrl.search = "";
      return NextResponse.redirect(redirectUrl);
    }
    return response;
  }

  // Set-password: require auth (used after password-reset link)
  if (pathname === "/set-password") {
    if (!user) {
      const redirect = request.nextUrl.clone();
      redirect.pathname = "/sign-in";
      redirect.searchParams.set("next", "/set-password");
      return NextResponse.redirect(redirect);
    }
    return response;
  }

  // Redirect legacy provider-portal URLs to admin-portal
  if (pathname.startsWith("/provider-portal")) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = pathname.replace(/^\/provider-portal/, "/admin-portal");
    return NextResponse.redirect(redirectUrl);
  }

  // Partner portal (admin + provider): no redirect to /app when logged in; layout does role check
  if (pathname.startsWith("/admin-portal")) {
    return response;
  }

  // Redirect any /p/* (legacy partner routes) to /app
  if (pathname.startsWith("/p/")) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = "/app";
    return NextResponse.redirect(redirect);
  }

  // App routes require auth
  if (pathname.startsWith("/app")) {
    if (!user) {
      const redirect = request.nextUrl.clone();
      redirect.pathname = "/sign-in";
      redirect.searchParams.set("next", pathname);
      return NextResponse.redirect(redirect);
    }
    return response;
  }

  return response;
}
