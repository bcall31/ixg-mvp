/**
 * Central event names for PostHog. Prefer these over raw strings so dashboards stay consistent.
 * Add properties sparingly; avoid PHI and free-text clinical data.
 */
export const PosthogEvents = {
  /** Auth */
  SIGNED_IN: "auth_signed_in",
  SIGN_IN_FAILED: "auth_sign_in_failed",
  SIGNED_UP: "auth_signed_up",
  SIGN_UP_FAILED: "auth_sign_up_failed",
  PASSWORD_RESET_REQUESTED: "auth_password_reset_requested",

  /** Patient app */
  OPTIMIZATION_PLAN_REQUESTED: "optimization_plan_requested",

  /** Provider / admin (client-side actions only) */
  PATIENT_INVITE_SENT: "patient_invite_sent",
} as const;

export type PosthogEventName = (typeof PosthogEvents)[keyof typeof PosthogEvents];
