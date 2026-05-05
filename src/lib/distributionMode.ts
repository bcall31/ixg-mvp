export const DISTRIBUTION_MODES = [
  "provider_only",
  "individual_plus_provider",
  "individual_only",
] as const;

export type DistributionMode = (typeof DISTRIBUTION_MODES)[number];

export const DEFAULT_DISTRIBUTION_MODE: DistributionMode =
  "individual_plus_provider";

/** UI labels for selects, radios, and badges (admin + provider surfaces). */
export const DISTRIBUTION_MODE_LABELS = {
  provider_only: "Provider only",
  individual_plus_provider: "Individual + provider",
  individual_only: "Individual only",
} satisfies Record<DistributionMode, string>;

/** Short descriptions for tooltips, help copy, or accessible descriptions. */
export const DISTRIBUTION_MODE_HELP = {
  provider_only:
    "Clinician-facing only; the patient does not see this report in the app.",
  individual_plus_provider:
    "Shared with the individual in the app and with the clinician.",
  individual_only:
    "Individual app only; the patient must belong to the IXG organization.",
} satisfies Record<DistributionMode, string>;

const DISTRIBUTION_MODE_SET = new Set<string>(DISTRIBUTION_MODES);

export function isDistributionMode(v: unknown): v is DistributionMode {
  return typeof v === "string" && DISTRIBUTION_MODE_SET.has(v);
}

export function parseDistributionMode(
  v: unknown,
  fallback: DistributionMode = DEFAULT_DISTRIBUTION_MODE,
): DistributionMode {
  return isDistributionMode(v) ? v : fallback;
}

/**
 * Map header text from panel PDFs (e.g. "Individual Only") to `distribution_mode`.
 */
export function distributionModeFromReportLabel(
  raw: string | null | undefined,
): DistributionMode | null {
  if (typeof raw !== "string") return null;
  const t = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[’'`]/g, "'");

  if (!t) return null;
  if (t === "individual only" || t === "individual-only") return "individual_only";
  if (t === "provider only" || t === "provider-only") return "provider_only";
  if (
    t === "individual + provider" ||
    t === "individual and provider" ||
    t === "individual+provider" ||
    t === "individual and provider" ||
    t === 'individual plus provider'
  ) {
    return "individual_plus_provider";
  }
  return null;
}
