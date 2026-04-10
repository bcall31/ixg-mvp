/**
 * Client-side auth links (reset password, etc.) must land on `/auth/confirm`, not `/auth/callback`.
 * The callback route is a server handler: URL hash fragments are never sent to the server, so
 * implicit recovery links (`#access_token=...&type=recovery`) would always fail there.
 */
export function authConfirmSetPasswordUrl(origin: string): string {
  const base = origin.replace(/\/$/, "");
  return `${base}/auth/confirm?next=/set-password`;
}
