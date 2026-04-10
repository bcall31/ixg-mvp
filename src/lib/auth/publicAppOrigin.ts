/**
 * Canonical public origin for auth redirect URLs (reset password, invites, etc.).
 * Prefer NEXT_PUBLIC_SITE_URL in production so links never use a Vercel preview hostname.
 */

export function publicAppOriginFromRequest(request: Request): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host =
    forwardedHost?.split(",")[0]?.trim() || request.headers.get("host") || "";
  const proto =
    (request.headers.get("x-forwarded-proto") || "https").split(",")[0]?.trim() || "https";
  if (host) {
    return `${proto}://${host}`;
  }

  try {
    return new URL(request.url).origin;
  } catch {
    return "";
  }
}

/** Client components: env first, then current tab (dev / previews without env). */
export function publicAppOriginForClient(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (env) return env;
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}
