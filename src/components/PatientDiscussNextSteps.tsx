"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ResultCTA, PartnerTheme } from "@/lib/types";

export function PatientDiscussNextSteps({
  ctas,
  partner,
  className = "",
  hasPanelResults,
  latestPanelResultId,
  discussLockedInitial,
}: {
  ctas: ResultCTA[];
  partner: PartnerTheme;
  className?: string;
  hasPanelResults: boolean;
  latestPanelResultId: string | null;
  discussLockedInitial: boolean;
}) {
  const router = useRouter();
  const [discussLocked, setDiscussLocked] = useState(discussLockedInitial);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primary = ctas.find((c) => c.type === "primary");
  const secondary = ctas.filter((c) => c.type === "secondary");

  const resolveUrl = (cta: ResultCTA) => {
    if (cta.id === "consult" && partner.cta_consult_url) return partner.cta_consult_url;
    if (cta.id === "retest" && partner.cta_retest_url) return partner.cta_retest_url;
    return cta.url;
  };

  const isDiscussFallback =
    primary?.id === "consult" && !partner.cta_consult_url && resolveUrl(primary) === "#";

  async function handleDiscuss() {
    if (!latestPanelResultId || discussLocked || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/individual/request-discuss-with-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ panel_result_id: latestPanelResultId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.error === "string" ? data.error : "Request failed");
        return;
      }
      setDiscussLocked(true);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const discussDisabled = !hasPanelResults || !latestPanelResultId || discussLocked || submitting;

  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50 p-6 ${className}`}>
      <p className="text-sm font-semibold text-slate-700">Next steps</p>
      <p className="mt-1 text-sm text-slate-600">
        Discuss these findings with your coach or schedule a follow-up test.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {primary &&
          (isDiscussFallback ? (
            <button
              type="button"
              onClick={() => void handleDiscuss()}
              disabled={discussDisabled}
              className="rounded-lg bg-neutral-950 px-4 py-2.5 font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Sending…"
                : discussLocked
                  ? "Request sent — your provider has been notified"
                  : primary.label}
            </button>
          ) : (
            <Link
              href={resolveUrl(primary)}
              className="rounded-lg bg-neutral-950 px-4 py-2.5 font-medium text-white hover:bg-neutral-800"
            >
              {primary.label}
            </Link>
          ))}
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
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
      <p className="mt-4 text-xs text-slate-500">
        Typically recheck in 8–12 weeks. Your provider can adjust this window.
      </p>
    </div>
  );
}
