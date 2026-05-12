"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { PATIENT_PRIMARY_INTERVENTION_CATEGORIES } from "@/lib/patientInterventionCategories";

export function WellnessInterventionSettingsSection({
  initialSelectedIds,
}: {
  /** When the DB value is null, the server passes all canonical ids (default-on). */
  initialSelectedIds: string[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSelectedIds));
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const labels = useMemo(() => PATIENT_PRIMARY_INTERVENTION_CATEGORIES, []);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await fetch("/api/provider/patient-intervention-categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category_ids: Array.from(selected) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Could not save");
        return;
      }
      setSavedAt(Date.now());
      router.refresh();
    });
  }

  function clearAll() {
    setSelected(new Set());
    setSavedAt(null);
    setError(null);
  }

  return (
    <section className="rounded-xl border border-brand/30 bg-white p-4">
      <h2 className="text-xl font-semibold tracking-tight text-slate-900">
        Wellness &amp; Intervention Settings
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        Select the settings you&apos;d like turned on by default for all clients when they view their results in the
        BioSignals Companion app.
      </p>

      <fieldset className="mt-4 space-y-2">
        <legend className="sr-only">Intervention categories visible to patients</legend>
        {labels.map((row) => (
          <label
            key={row.id}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-100 px-3 py-2 hover:bg-slate-50"
          >
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              checked={selected.has(row.id)}
              onChange={() => toggle(row.id)}
            />
            <span className="text-sm text-slate-800">{row.label}</span>
          </label>
        ))}
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="rounded-lg bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={clearAll}
          disabled={pending}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          Clear all
        </button>
        {savedAt ? (
          <span className="text-xs text-emerald-700">Saved</span>
        ) : null}
        {error ? <span className="text-xs text-red-600">{error}</span> : null}
      </div>
    </section>
  );
}
