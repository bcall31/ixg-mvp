import Link from "next/link";
import { notFound } from "next/navigation";
import { getAppUser, getLatestResult } from "@/lib/data";
import sampleResult from "@/data/sample-result.json";
import type { CanonicalResult } from "@/lib/types";
import { CTABlock } from "@/components/CTABlock";

export default async function ModuleDeepDivePage({
  params,
}: {
  params: Promise<{ moduleId: string }>;
}) {
  const { moduleId } = await params;
  const appUser = await getAppUser();
  if (!appUser) notFound();

  let result: CanonicalResult | null = await getLatestResult();
  if (!result) result = sampleResult as CanonicalResult;
  if (!result) notFound();

  const module = result.modules.find((m) => m.module_id === moduleId);
  const score = result.scores.find((s) => s.id === moduleId);
  if (!module || !score) notFound();

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Link
        href="/app"
        className="text-sm font-medium text-brand hover:underline"
      >
        ← Back to Results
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
          partner={appUser.partnerTheme}
          className="mt-8"
        />
      </article>
      <p className="mt-6 text-center text-xs text-slate-400">
        {result.compliance.disclaimer_md}
      </p>
    </main>
  );
}
