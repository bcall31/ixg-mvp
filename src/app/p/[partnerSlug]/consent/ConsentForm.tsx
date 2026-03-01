"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const DISCLAIMER = `For informational and educational purposes only. These results are not a diagnosis and are not intended to treat, cure, or prevent any disease. Discuss with your licensed healthcare provider or coach before making health decisions.`;

export function ConsentForm({ partnerSlug }: { partnerSlug: string }) {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [terms, setTerms] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!accepted || !terms) return;
    if (typeof window !== "undefined") {
      localStorage.setItem(`ixg_consent_${partnerSlug}`, new Date().toISOString());
    }
    router.push(`/p/${partnerSlug}/dashboard`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <h1 className="text-xl font-bold text-slate-900">Before you view your results</h1>
      <p className="mt-2 text-slate-600">
        Please read and accept the following to continue.
      </p>
      <div className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-medium">Disclaimer</p>
        <p className="mt-1">{DISCLAIMER}</p>
      </div>
      <label className="mt-6 flex items-start gap-3">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
        />
        <span className="text-sm text-slate-700">
          I understand that this information is for education only and is not a substitute for professional medical advice.
        </span>
      </label>
      <label className="mt-4 flex items-start gap-3">
        <input
          type="checkbox"
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
        />
        <span className="text-sm text-slate-700">
          I agree to the Terms of Service and Privacy Policy.
        </span>
      </label>
      <button
        type="submit"
        disabled={!accepted || !terms}
        className="mt-8 w-full rounded-lg bg-brand py-3 font-medium text-white disabled:opacity-50 hover:enabled:opacity-90"
      >
        Accept and view my results
      </button>
    </form>
  );
}
