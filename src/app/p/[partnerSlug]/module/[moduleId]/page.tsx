import Link from "next/link";
import { notFound } from "next/navigation";
import { getPartnerBySlug } from "@/lib/partners";
import { PartnerHeader } from "@/components/PartnerHeader";
import sampleResult from "@/data/sample-result.json";
import type { CanonicalResult } from "@/lib/types";
import { CTABlock } from "@/components/CTABlock";

const result = sampleResult as CanonicalResult;

export default async function ModuleDeepDivePage({
  params,
}: {
  params: Promise<{ partnerSlug: string; moduleId: string }>;
}) {
  const { partnerSlug, moduleId } = await params;
  const partner = getPartnerBySlug(partnerSlug);
  if (!partner) notFound();

  const module = result.modules.find((m) => m.module_id === moduleId);
  const score = result.scores.find((s) => s.id === moduleId);
  if (!module || !score) notFound();

  return (
    <>
      <PartnerHeader partnerSlug={partnerSlug} appName={partner.app_name} logoUrl={partner.logo_url} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Link
          href={`/p/${partnerSlug}/dashboard`}
          className="text-sm font-medium text-brand hover:underline"
        >
          ← Back to dashboard
        </Link>
        <article className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-2xl font-bold text-slate-900">{module.content.title}</h1>
            <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
              Score: {score.value} · {score.display?.badge ?? "—"}
            </span>
          </div>
          <p className="mt-4 text-slate-600 leading-relaxed">{module.content.body_md}</p>
          <section className="mt-8">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Lifestyle domains commonly studied
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              These are educational themes only, not prescriptions or treatment plans.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {module.content.lifestyle_domains.map((domain) => (
                <li
                  key={domain}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
                >
                  {domain}
                </li>
              ))}
            </ul>
          </section>
          <CTABlock
            ctas={result.ctas}
            partnerSlug={partnerSlug}
            partner={partner}
            className="mt-8"
          />
        </article>
        <p className="mt-6 text-center text-xs text-slate-400">
          {result.compliance.disclaimer_md}
        </p>
      </main>
    </>
  );
}
