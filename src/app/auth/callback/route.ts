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

/**
 * Hash fragments are not sent to this route. Legacy reset-password links may be
 * `/auth/callback?next=/set-password#access_token=...` — serve a tiny HTML page that forwards
 * hash (or ?code=) to `/auth/confirm` where the client can complete the session.
 */
function clientBridgeResponse(origin: string, next: string): NextResponse {
  const safeNext = JSON.stringify(next);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Continuing…</title>
</head>
<body>
<p style="font-family:system-ui,sans-serif;padding:1rem">Continuing sign-in…</p>
<script>
(function () {
  var next = ${safeNext};
  var q = new URLSearchParams(window.location.search);
  var qNext = q.get("next");
  if (qNext === "/set-password" || qNext === "/app" || (qNext && (qNext.indexOf("/app") === 0 || qNext.indexOf("/admin-portal") === 0))) {
    next = qNext;
  }
  var h = window.location.hash || "";
  if (h && (h.indexOf("access_token") >= 0 || h.indexOf("type=recovery") >= 0 || h.indexOf("type=invite") >= 0)) {
    window.location.replace("/auth/confirm?next=" + encodeURIComponent(next) + h);
    return;
  }
  var code = q.get("code");
  if (code) {
    window.location.replace("/auth/confirm?next=" + encodeURIComponent(next) + "&code=" + encodeURIComponent(code));
    return;
  }
  window.location.replace("/sign-in?error=auth&next=" + encodeURIComponent(next));
})();
</script>
</body>
</html>`;
  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

async function handleCallback(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  let next = allowedNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const authNext = next !== "/app" ? `/auth/next?next=${encodeURIComponent(next)}` : "/auth/next";
      return NextResponse.redirect(`${origin}${authNext}`);
    }
    // Server exchange failed — let the client try /auth/confirm (same as invite / reset flows).
    return clientBridgeResponse(origin, next);
  }

  // No ?code= — recovery tokens may only exist in the hash; server cannot see them.
  const nextForBridge = searchParams.has("next") ? next : "/set-password";
  return clientBridgeResponse(origin, nextForBridge);
}

export async function GET(request: Request) {
  return handleCallback(request);
}

/** Some email clients / redirect chains POST here; same behavior as GET (PKCE uses query string). */
export async function POST(request: Request) {
  return handleCallback(request);
}
