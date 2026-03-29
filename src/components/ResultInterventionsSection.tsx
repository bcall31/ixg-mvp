"use client";

import React from "react";
import type { ResultInterventions } from "@/lib/interventions";

interface Props {
  title?: string;
  /** When true, omit the section heading (parent already titled the block). */
  hideTitle?: boolean;
  data: ResultInterventions;
}

export function ResultInterventionsSection({
  title = "What this may mean for you",
  hideTitle = false,
  data,
}: Props) {
  if (!data.items.length) {
    return (
      <section>
        {!hideTitle ? <h2 className="text-sm font-semibold text-slate-800">{title}</h2> : null}
        <p className={`text-sm text-slate-600 ${hideTitle ? "" : "mt-2"}`}>
          We&apos;re still working on personalized interpretation for these results. Discuss them with your provider for guidance.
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
      {!hideTitle ? <h2 className="text-sm font-semibold text-slate-800">{title}</h2> : null}
      <div className={`space-y-4 ${hideTitle ? "" : "mt-3"}`}>
        {Object.entries(itemsByCategory).map(([categoryId, items]) => {
          const categoryLabel = items[0]?.category_label ?? categoryId;
          return (
            <div
              key={categoryId}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <h3 className="font-medium text-slate-800">{categoryLabel}</h3>
              <div className="mt-2 space-y-2 text-sm text-slate-700">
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
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        These suggestions are for educational purposes only and are not medical advice. Discuss them with your healthcare provider.
      </p>
    </section>
  );
}

