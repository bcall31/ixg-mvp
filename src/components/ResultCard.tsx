import Link from "next/link";
import { cn } from "@/lib/cn";
import type { ResultScore, ResultModule } from "@/lib/types";

const severityStyles: Record<string, string> = {
  in_range: "border-green-300 bg-green-50 text-green-800",
  mild: "border-amber-300 bg-amber-50 text-amber-800",
  elevated: "border-orange-300 bg-orange-50 text-orange-800",
  high: "border-red-200 bg-red-50 text-red-800",
};

interface ResultCardProps {
  score: ResultScore;
  module: ResultModule | undefined;
  partnerSlug: string;
}

/** Dashboard card matching mockup: title, summary, circular score, recommendation domains. */
export function ResultCard({ score, module, partnerSlug }: ResultCardProps) {
  const severity = score.display?.severity ?? "in_range";
  const style = severityStyles[severity] ?? severityStyles.in_range;
  const summary = module?.content?.summary ?? module?.content?.body_md?.split(".")[0] ?? "";
  const domains = module?.content?.lifestyle_domains ?? [];
  const firstTwo = domains.slice(0, 2);

  return (
    <div className={cn("rounded-xl border p-5", style)}>
      <h3 className="font-bold">{score.label}</h3>
      {summary && <p className="mt-1 text-sm opacity-90">{summary}.</p>}
      <div className="mt-4 flex items-center gap-4">
        <div
          className={cn(
            "flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 font-bold",
            severity === "in_range" && "border-green-500 bg-green-100 text-green-800",
            severity === "mild" && "border-amber-500 bg-amber-100 text-amber-800",
            (severity === "elevated" || severity === "high") && "border-orange-500 bg-orange-100 text-orange-800"
          )}
        >
          {score.value}
        </div>
        <span className="font-medium opacity-90">{score.display?.badge ?? "—"}</span>
      </div>
      {firstTwo.length > 0 && (
        <div className="mt-4 space-y-3">
          {firstTwo.map((domain) => (
            <div key={domain}>
              <p className="text-sm font-semibold text-brand">{domain}</p>
              <ul className="mt-0.5 list-inside list-disc text-sm opacity-90">
                <li>Focus on foundational habits in this area.</li>
                <li>Track trends with your next test.</li>
              </ul>
            </div>
          ))}
        </div>
      )}
      <Link
        href={`/p/${partnerSlug}/module/${score.id}`}
        className="mt-4 inline-block text-sm font-medium text-brand hover:underline"
      >
        View details →
      </Link>
    </div>
  );
}
