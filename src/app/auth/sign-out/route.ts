import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

/** Post sign-in path (open redirect guard). */
function allowedNext(raw: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  if (
    path.startsWith("/app") ||
    path.startsWith("/admin-portal") ||
    path === "/set-password" ||
    path === "/sign-in"
  ) {
    return path;
  }
  return null;
}

/**
 * Server-side sign-out: clears Supabase cookies on the response.
 * Visit GET /auth/sign-out in the browser (no JavaScript) to recover from broken client state.
 * Optional: ?next=/admin-portal (allowed paths only) → passed to /sign-in as next=
 */
export async function GET(request: Request) {
  return handleSignOut(request);
}

export async function POST(request: Request) {
  return handleSignOut(request);
}

async function handleSignOut(request: Request) {
  const url = new URL(request.url);
  const next = allowedNext(url.searchParams.get("next"));

  const dest = new URL("/sign-in", request.url);
  dest.searchParams.set("signedOut", "1");
  if (next) dest.searchParams.set("next", next);

  const response = NextResponse.redirect(dest);

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  await supabase.auth.signOut();
  return response;
}
