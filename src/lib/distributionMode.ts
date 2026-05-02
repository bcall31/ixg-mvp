export const DISTRIBUTION_MODES = [
  "provider_only",
  "individual_plus_provider",
  "individual_only",
] as const;

export type DistributionMode = (typeof DISTRIBUTION_MODES)[number];

export const DEFAULT_DISTRIBUTION_MODE: DistributionMode =
  "individual_plus_provider";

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
