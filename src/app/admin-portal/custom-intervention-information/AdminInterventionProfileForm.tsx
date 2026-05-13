"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";

export type ProviderTypeOption = { key: string; label: string };

type ProfileFormState = {
  summary_md: string;
  allow_custom_intervention_context: boolean;
  require_provider_approval: boolean;
  patient_display_mode: string;
  provider_type_key: string;
};

export function AdminInterventionProfileForm({
  partnerId,
  initial,
  providerTypes,
}: {
  partnerId: string;
  initial: ProfileFormState;
  providerTypes: ProviderTypeOption[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<ProfileFormState>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const dirty = useMemo(() => {
    return (
      form.summary_md !== initial.summary_md ||
      form.allow_custom_intervention_context !== initial.allow_custom_intervention_context ||
      form.require_provider_approval !== initial.require_provider_approval ||
      form.patient_display_mode !== initial.patient_display_mode ||
      form.provider_type_key !== initial.provider_type_key
    );
  }, [form, initial]);

  const onSave = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/partners/${encodeURIComponent(partnerId)}/intervention-profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary_md: form.summary_md.trim() === "" ? null : form.summary_md,
          allow_custom_intervention_context: form.allow_custom_intervention_context,
          require_provider_approval: form.require_provider_approval,
          patient_display_mode: form.patient_display_mode,
          provider_type_key: form.provider_type_key.trim() === "" ? null : form.provider_type_key.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? `Save failed (${res.status})`);
        return;
      }
      setSavedAt(Date.now());
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [form, partnerId, router]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="section-heading text-lg">Edit program settings</h2>
      <p className="mt-1 text-xs text-slate-500">
        Changes apply to this organization only. Provider users see the same fields on their dashboard once saved.
      </p>

      <div className="mt-5 space-y-5">
        <div>
          <label htmlFor="admin-pip-provider-type" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Provider type (profile)
          </label>
          <select
            id="admin-pip-provider-type"
            className="mt-1.5 block w-full max-w-md rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            value={form.provider_type_key}
            onChange={(e) => setForm((f) => ({ ...f, provider_type_key: e.target.value }))}
          >
            <option value="">— Unset on profile (overview uses organization default) —</option>
            {providerTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              checked={form.allow_custom_intervention_context}
              onChange={(e) => setForm((f) => ({ ...f, allow_custom_intervention_context: e.target.checked }))}
            />
            Allow custom intervention context in optimization drafts
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              checked={form.require_provider_approval}
              onChange={(e) => setForm((f) => ({ ...f, require_provider_approval: e.target.checked }))}
            />
            Require provider approval before patient-facing use
          </label>
        </div>

        <div>
          <label htmlFor="admin-pip-display-mode" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Patient display mode
          </label>
          <select
            id="admin-pip-display-mode"
            className="mt-1.5 block w-full max-w-md rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            value={form.patient_display_mode}
            onChange={(e) => setForm((f) => ({ ...f, patient_display_mode: e.target.value }))}
          >
            <option value="provider_aligned_options">Provider-aligned options</option>
          </select>
        </div>

        <div>
          <label htmlFor="admin-pip-summary" className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Organization notes (markdown)
          </label>
          <textarea
            id="admin-pip-summary"
            rows={8}
            className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 shadow-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            value={form.summary_md}
            onChange={(e) => setForm((f) => ({ ...f, summary_md: e.target.value }))}
            placeholder="Optional internal-facing notes used as context where enabled."
          />
        </div>
      </div>

      {error ? (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={onSave}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
        {savedAt && !dirty ? (
          <span className="text-xs font-medium text-emerald-700">Saved</span>
        ) : null}
      </div>
    </section>
  );
}
