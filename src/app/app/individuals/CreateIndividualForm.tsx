"use client";

import { useState } from "react";
import { Spinner } from "@/components/Spinner";
import { capturePosthogEvent } from "@/lib/posthog/capture";
import { PosthogEvents } from "@/lib/posthog/events";

export function CreateIndividualForm() {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<"ok" | "error" | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    setErrorText(null);

    const res = await fetch("/api/provider/create-individual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim(),
        full_name: fullName.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setLoading(false);

    if (res.ok && data.ok) {
      capturePosthogEvent(PosthogEvents.PATIENT_INVITE_SENT);
      setMessage("ok");
      setEmail("");
      setFullName("");
    } else {
      setMessage("error");
      setErrorText(typeof data?.error === "string" ? data.error : "Invite failed");
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
<h2 className="text-sm font-semibold text-slate-800">Invite individual</h2>
        <p className="mt-1 text-xs text-slate-600">
          Send a login link to a new individual. They&apos;ll set their password and see results once you upload them.
      </p>
      <form onSubmit={handleSubmit} className="mt-4 grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_auto]">
        <div className="md:col-span-1">
          <label className="block text-xs font-medium text-slate-700">
            Individual email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>
        <div className="md:col-span-1">
          <label className="block text-xs font-medium text-slate-700">
            Full name (optional)
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {loading && <Spinner size="sm" className="border-white/30 border-t-white" />}
            Invite individual
          </button>
        </div>
      </form>
      {message === "ok" && (
        <p className="mt-2 text-xs text-green-600">
          Invite sent. The individual will get an email with a login link.
        </p>
      )}
      {message === "error" && errorText && (
        <p className="mt-2 text-xs text-red-600">{errorText}</p>
      )}
    </section>
  );
}

