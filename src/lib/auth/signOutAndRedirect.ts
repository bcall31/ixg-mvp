"use client";

/**
 * Full-page navigation to server-side sign-out (clears httpOnly Supabase cookies).
 * Works without client JS after load; use this from buttons. For emergencies, open `/auth/sign-out` in the address bar.
 */
export function signOutAndRedirect(nextAfterSignIn?: string) {
  const u = new URL("/auth/sign-out", window.location.origin);
  if (nextAfterSignIn) {
    u.searchParams.set("next", nextAfterSignIn);
  }
  window.location.href = u.toString();
}
