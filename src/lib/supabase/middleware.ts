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

  // Public routes: landing, auth callback, sign-in, sign-up
  if (
    pathname === "/" ||
    pathname.startsWith("/auth/") ||
    pathname === "/sign-in" ||
    pathname === "/sign-up"
  ) {
    if (user) {
      const redirect = request.nextUrl.clone();
      redirect.pathname = "/app";
      return NextResponse.redirect(redirect);
    }
    return response;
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

  // Legacy /p/[partnerSlug] routes: require auth for dashboard, consent, module
  if (pathname.match(/^\/p\/[^/]+\/(dashboard|consent|module)/)) {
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
