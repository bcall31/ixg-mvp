import { cn } from "@/lib/cn";

export function DeltaSummary({
  summary,
  className,
}: {
  summary: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-sm text-blue-900",
        className
      )}
    >
      <p className="font-semibold">What changed since your last test</p>
      <p className="mt-2">{summary}</p>
    </div>
  );
}
