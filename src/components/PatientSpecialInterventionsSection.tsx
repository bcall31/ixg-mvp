import type { InterventionItem } from "@/lib/interventions";
import type { SupplementationWirePayload } from "@/lib/supplementationInterventionsCore";
import { SupplementationInterventionsPanel } from "@/components/SupplementationInterventionsPanel";

function InfoCircleIcon(props: { className?: string; title?: string }) {
  return (
    <span
      className={props.className}
      title={props.title}
      role="img"
      aria-label={props.title}
    >
      <svg
        viewBox="0 0 20 20"
        width="18"
        height="18"
        className="text-slate-500"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden
      >
        <circle cx="10" cy="10" r="8" strokeLinecap="round" />
        <path strokeLinecap="round" d="M10 9v5M10 6.75h.01" />
      </svg>
    </span>
  );
}

export function PatientSpecialInterventionsSection(props: {
  blocks: Array<{ categoryId: string; title: string; items: InterventionItem[] }>;
  supplementation: SupplementationWirePayload | null;
  supplementEducationCategoryId: string;
  forThisReportCopy: boolean;
  /** When true (patient insights), first accordion opens; provider preview keeps all collapsed. */
  expandFirstAccordion: boolean;
}) {
  const {
    blocks,
    supplementation,
    supplementEducationCategoryId,
    forThisReportCopy,
    expandFirstAccordion,
  } = props;

  if (!blocks.length) {
    return null;
  }

  const supplementationInCategory =
    supplementation && supplementation.elevatedMarkers.length > 0 ? supplementation : null;

  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="section-heading m-0">Special Interventions for You</h2>
        <InfoCircleIcon title="Education topics aligned to your lab pattern. Not medical advice—discuss with your provider." />
      </div>
      <p className="text-sm text-slate-600">
        Below is education organized by topic. Your provider can turn topics on or off for their program.
      </p>

      <div className="mt-4 space-y-2">
        {blocks.map(({ categoryId, title, items }, idx) => {
          const includeSupplementation =
            categoryId === supplementEducationCategoryId && supplementationInCategory;
          const isEmpty = items.length === 0 && !includeSupplementation;

          return (
            <details
              key={categoryId}
              open={expandFirstAccordion && idx === 0}
              className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <summary className="accordion-dropdown-header section-heading-accordion flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
                <span>{title}</span>
                <span className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
                  ▼
                </span>
              </summary>
              <div className="border-t border-slate-100 px-4 pb-4 pt-2">
                {isEmpty ? (
                  <p className="text-sm text-slate-600">
                    No additional educational snippets are highlighted for this area on this panel. Discuss with your
                    provider for personalized guidance.
                  </p>
                ) : (
                  <div className="space-y-3 text-sm text-slate-700">
                    {items.map((it) => (
                      <div key={it.id}>
                        {it.label && <p className="font-medium text-slate-800">{it.label}</p>}
                        {it.bullets.length > 0 && (
                          <ul className="mt-1 list-disc space-y-1 pl-5">
                            {it.bullets.map((b, bidx) => (
                              <li key={bidx}>{b}</li>
                            ))}
                          </ul>
                        )}
                        {it.disclaimer_md && (
                          <p className="mt-1 text-xs text-slate-500">{it.disclaimer_md}</p>
                        )}
                      </div>
                    ))}
                    {includeSupplementation ? (
                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs text-slate-500">
                          {forThisReportCopy
                            ? "Educational references for above-reference markers on this panel."
                            : "Educational references for above-reference markers on your latest panel."}
                        </p>
                        <div className="mt-3">
                          {!supplementationInCategory.hasData ? (
                            <p className="text-sm text-slate-600">
                              We don&apos;t have educational supplement or IV therapy references in the app for these
                              markers yet. Ask your provider what might be worth discussing for your results.
                            </p>
                          ) : (
                            <SupplementationInterventionsPanel
                              payload={supplementationInCategory}
                              variant="compact"
                            />
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        These suggestions are for educational purposes only and are not medical advice. Discuss them with your healthcare
        provider.
      </p>
    </section>
  );
}
