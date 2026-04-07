"use client";

import posthog from "posthog-js";

import type { PosthogEventName } from "./events";

/** Fire a custom event (safe if PostHog is off or not yet loaded). */
export function capturePosthogEvent(
  event: PosthogEventName | string,
  properties?: Record<string, string | number | boolean | null | undefined>
): void {
  if (typeof window === "undefined") return;
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return;
  posthog.capture(event, properties ?? {});
}
