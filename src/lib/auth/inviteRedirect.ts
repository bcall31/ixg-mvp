import "server-only";

/**
 * `redirectTo` for Supabase `inviteUserByEmail` (and similar).
 * After code exchange, `/auth/next` sends the user to `/set-password` before role-based routing.
 */
export function inviteAuthRedirectUrl(request: Request): string {
  const origin = new URL(request.url).origin;
  return `${origin}/auth/callback?next=/set-password`;
}
