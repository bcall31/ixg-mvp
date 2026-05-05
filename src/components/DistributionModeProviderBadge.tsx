import type { DistributionMode } from "@/lib/distributionMode";
import { DISTRIBUTION_MODE_LABELS } from "@/lib/distributionMode";

const PROVIDER_ONLY_ARIA_LABEL =
  "Results distribution: provider only. The patient does not see this report in the app.";

export function DistributionModeProviderBadge({
  mode,
}: {
  mode: DistributionMode;
}) {
  if (mode !== "provider_only") return null;

  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
      aria-label={PROVIDER_ONLY_ARIA_LABEL}
    >
      {DISTRIBUTION_MODE_LABELS.provider_only}
    </span>
  );
}
