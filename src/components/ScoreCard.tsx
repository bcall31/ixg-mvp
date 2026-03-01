import Link from "next/link";
import { cn } from "@/lib/cn";
import type { ResultScore } from "@/lib/types";

const severityStyles: Record<string, string> = {
  in_range: "border-green-200 bg-green-50/50 text-green-800",
  mild: "border-amber-200 bg-amber-50/50 text-amber-800",
  elevated: "border-orange-200 bg-orange-50/50 text-orange-800",
  high: "border-red-200 bg-red-50/50 text-red-800",
};

export function ScoreCard({
  score,
  partnerSlug,
  hasDeepDive,
}: {
  score: ResultScore;
  partnerSlug: string;
  hasDeepDive?: boolean;
}) {
  const severity = score.display?.severity ?? "in_range";
  const style = severityStyles[severity] ?? severityStyles.in_range;

  return (
    <Link
      href={hasDeepDive ? `/p/${partnerSlug}/module/${score.id}` : "#"}
      className={cn(
        "block rounded-xl border p-4 transition hover:shadow-md",
        style,
        !hasDeepDive && "pointer-events-none"
      )}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="font-medium">{score.label}</p>
          <p className="mt-1 text-2xl font-bold">{score.value}</p>
          <p className="mt-0.5 text-xs opacity-90">
            {score.display?.badge ?? "—"} · 0–100 scale
          </p>
        </div>
        {score.delta_vs_prior !== undefined && score.delta_vs_prior !== 0 && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium",
              score.delta_vs_prior < 0 ? "bg-green-200 text-green-800" : "bg-amber-200 text-amber-800"
            )}
          >
            {score.delta_vs_prior > 0 ? "+" : ""}
            {score.delta_vs_prior} vs prior
          </span>
        )}
      </div>
      {hasDeepDive && (
        <p className="mt-3 text-xs font-medium opacity-80">View details →</p>
      )}
    </Link>
  );
}
