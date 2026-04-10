import "server-only";

/**
 * `redirectTo` for Supabase `inviteUserByEmail` (and similar).
 * Use `/auth/confirm` (client page), not `/auth/callback` (server): implicit / hash tokens
 * (`#access_token=...`) are never visible to the callback route alone. `/auth/confirm` reads hash tokens and
 * exchanges PKCE `?code=` in the browser so session cookies persist, then `/auth/next?next=/set-password`.
 */
export function inviteAuthRedirectUrl(request: Request): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  const origin = explicit || new URL(request.url).origin;
  return `${origin}/auth/confirm?next=/set-password`;
}
