import "server-only";

/**
 * `redirectTo` for Supabase `inviteUserByEmail` (and similar).
 * Use `/auth/confirm` (client page), not `/auth/callback` (server): implicit / hash tokens
 * (`#access_token=...`) are never visible to the callback route, so PKCE-only exchange fails and
 * users land on `/sign-in?error=auth`. `/auth/confirm` reads hash + query `code` and then `/auth/next?next=/set-password`.
 */
export function inviteAuthRedirectUrl(request: Request): string {
  const origin = new URL(request.url).origin;
  return `${origin}/auth/confirm?next=/set-password`;
}
