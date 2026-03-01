import Link from "next/link";
import type { ResultCTA, PartnerTheme } from "@/lib/types";

export function CTABlock({
  ctas,
  partnerSlug,
  partner,
  className = "",
}: {
  ctas: ResultCTA[];
  partnerSlug: string;
  partner: PartnerTheme;
  className?: string;
}) {
  const primary = ctas.find((c) => c.type === "primary");
  const secondary = ctas.filter((c) => c.type === "secondary");

  const resolveUrl = (cta: ResultCTA) => {
    if (cta.id === "consult" && partner.cta_consult_url) return partner.cta_consult_url;
    if (cta.id === "retest" && partner.cta_retest_url) return partner.cta_retest_url;
    return cta.url;
  };

  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50 p-6 ${className}`}>
      <p className="text-sm font-semibold text-slate-700">Next steps</p>
      <p className="mt-1 text-sm text-slate-600">
        Discuss these findings with your coach or schedule a follow-up test.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {primary && (
          <Link
            href={resolveUrl(primary)}
            className="rounded-lg bg-brand px-4 py-2.5 font-medium text-white hover:opacity-90"
          >
            {primary.label}
          </Link>
        )}
        {secondary.map((cta) => (
          <Link
            key={cta.id}
            href={resolveUrl(cta)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50"
          >
            {cta.label}
          </Link>
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Typically recheck in 8–12 weeks. Your partner can adjust this window.
      </p>
    </div>
  );
}
