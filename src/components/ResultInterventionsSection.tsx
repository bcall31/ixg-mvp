"use client";

import React from "react";
import type { ResultInterventions } from "@/lib/interventions";

interface Props {
  title?: string;
  /** When true, omit the legacy section title (parent may title the block). */
  hideTitle?: boolean;
  /** Heading above intervention accordions. */
  areasHeading?: string;
  /** Use h3 when nested under a parent section that already has an h2 (e.g. history report). */
  areasHeadingLevel?: "h2" | "h3";
  /** Open the first area accordion when there are multiple categories. */
  expandFirstAccordion?: boolean;
  data: ResultInterventions;
}

export function ResultInterventionsSection({
  title = "What this may mean for you",
  hideTitle = true,
  areasHeading = "Areas of Concern",
  areasHeadingLevel = "h2",
  expandFirstAccordion = false,
  data,
}: Props) {
  const HeadingTag = areasHeadingLevel === "h3" ? "h3" : "h2";
  const headingClass =
    areasHeadingLevel === "h3" ? "section-heading text-lg sm:text-xl" : "section-heading";

  if (!data.items.length) {
    return (
      <section>
        {!hideTitle ? <h2 className="section-heading">{title}</h2> : null}
        <HeadingTag className={hideTitle ? headingClass : `${headingClass} mt-4`}>{areasHeading}</HeadingTag>
        <p className="mt-2 text-sm text-slate-600">
          We&apos;re still working on personalized interpretation for these results. Discuss them with your provider
          for guidance.
        </p>
      </section>
    );
  }

  const itemsByCategory = data.items.reduce<Record<string, typeof data.items>>((acc, item) => {
    if (!acc[item.category_id]) acc[item.category_id] = [];
    acc[item.category_id].push(item);
    return acc;
  }, {});

  return (
    <section>
      {!hideTitle ? <h2 className="section-heading">{title}</h2> : null}
      <HeadingTag className={hideTitle ? headingClass : `${headingClass} mt-4`}>{areasHeading}</HeadingTag>
      <div className="mt-3 space-y-2">
        {Object.entries(itemsByCategory).map(([categoryId, items], idx) => {
          const categoryLabel = items[0]?.category_label ?? categoryId;
          return (
            <details
              key={categoryId}
              open={expandFirstAccordion && idx === 0}
              className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <summary className="accordion-dropdown-header section-heading-accordion flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
                <span>{categoryLabel}</span>
                <span className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
                  ▼
                </span>
              </summary>
              <div className="border-t border-slate-100 px-4 pb-4 pt-2">
                <div className="space-y-3 text-sm text-slate-700">
                  {items.map((it) => (
                    <div key={it.id}>
                      {it.label && <p className="font-medium text-slate-800">{it.label}</p>}
                      {it.bullets.length > 0 && (
                        <ul className="mt-1 list-disc space-y-1 pl-5">
                          {it.bullets.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      )}
                      {it.disclaimer_md && (
                        <p className="mt-1 text-xs text-slate-500">{it.disclaimer_md}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        These suggestions are for educational purposes only and are not medical advice. Discuss them with your
        healthcare provider.
      </p>
    </section>
  );
}
