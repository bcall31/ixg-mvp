import type { Session } from "@supabase/supabase-js";

/**
 * True when the current JWT was issued from a password-recovery (email link) flow.
 * Used so /sign-in does not send recovery sessions to /app before they set a new password.
 */
export function sessionEstablishedViaPasswordRecovery(session: Session): boolean {
  try {
    const segment = session.access_token.split(".")[1];
    if (!segment) return false;
    const pad = segment.length % 4 === 0 ? "" : "=".repeat(4 - (segment.length % 4));
    const b64 = segment.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const payload = JSON.parse(atob(b64)) as { amr?: unknown };
    const amr = payload.amr;
    if (!Array.isArray(amr)) return false;
    return amr.some((entry) => {
      if (typeof entry === "string") return entry === "recovery";
      if (entry && typeof entry === "object" && "method" in entry) {
        return (entry as { method?: string }).method === "recovery";
      }
      return false;
    });
  } catch {
    return false;
  }
}
