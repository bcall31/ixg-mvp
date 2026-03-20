"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SignalPatternFormValues } from "./signalPatternFormValues";

export type { SignalPatternFormValues } from "./signalPatternFormValues";

function buildPayload(v: SignalPatternFormValues) {
  const parse = (s: string, name: string) => {
    try {
      return JSON.parse(s);
    } catch {
      throw new Error(`Invalid JSON: ${name}`);
    }
  };
  return {
    pattern_id: v.pattern_id.trim(),
    pattern_name: v.pattern_name.trim(),
    panel_scope: parse(v.panel_scope, "panel_scope"),
    priority_tier: v.priority_tier.trim(),
    trigger_logic: parse(v.trigger_logic, "trigger_logic"),
    summary_plain: v.summary_plain.trim() || null,
    what_it_may_reflect: parse(v.what_it_may_reflect, "what_it_may_reflect"),
    common_contexts: parse(v.common_contexts, "common_contexts"),
    primary_domains: parse(v.primary_domains, "primary_domains"),
    secondary_domains: parse(v.secondary_domains, "secondary_domains"),
    education_only_categories: parse(v.education_only_categories, "education_only_categories"),
    cta_strength: v.cta_strength.trim() || null,
    retest_window: v.retest_window.trim() || null,
    ui_priority: Number(v.ui_priority) || 0,
    suppression_rules: parse(v.suppression_rules, "suppression_rules"),
    tags: parse(v.tags, "tags"),
  };
}

export function SignalPatternFormClient({
  isNew,
  initial,
}: {
  isNew: boolean;
  initial: SignalPatternFormValues;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof SignalPatternFormValues>(key: K, val: SignalPatternFormValues[K]) {
    setV((prev) => ({ ...prev, [key]: val }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let payload: ReturnType<typeof buildPayload>;
    try {
      payload = buildPayload(v);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON");
      return;
    }
    if (!payload.pattern_id) {
      setError("Pattern ID is required");
      return;
    }

    setSaving(true);
    try {
      const url = isNew
        ? "/api/admin/signal-patterns"
        : `/api/admin/signal-patterns/${encodeURIComponent(payload.pattern_id)}`;
      const res = await fetch(url, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Save failed");
        return;
      }
      router.push("/admin-portal/signals");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (isNew || !v.pattern_id) return;
    if (!confirm(`Delete pattern ${v.pattern_id}?`)) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/signal-patterns/${encodeURIComponent(v.pattern_id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Delete failed");
        return;
      }
      router.push("/admin-portal/signals");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  const jsonField = (
    label: string,
    key: keyof SignalPatternFormValues,
    rows = 6
  ) => (
    <div>
      <label className="block text-xs font-semibold uppercase text-slate-500">{label}</label>
      <textarea
        value={v[key]}
        onChange={(e) => set(key, e.target.value as SignalPatternFormValues[typeof key])}
        rows={rows}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
        spellCheck={false}
      />
    </div>
  );

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700">Pattern ID</label>
          <input
            type="text"
            value={v.pattern_id}
            onChange={(e) => set("pattern_id", e.target.value)}
            disabled={!isNew}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">UI priority (lower = higher rank)</label>
          <input
            type="number"
            value={v.ui_priority}
            onChange={(e) => set("ui_priority", e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Pattern name</label>
        <input
          type="text"
          value={v.pattern_name}
          onChange={(e) => set("pattern_name", e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-sm font-medium text-slate-700">Priority tier</label>
          <input
            type="text"
            value={v.priority_tier}
            onChange={(e) => set("priority_tier", e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">CTA strength</label>
          <input
            type="text"
            value={v.cta_strength}
            onChange={(e) => set("cta_strength", e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Retest window</label>
          <input
            type="text"
            value={v.retest_window}
            onChange={(e) => set("retest_window", e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {jsonField("Panel scope (JSON array)", "panel_scope", 3)}
      {jsonField("Trigger logic", "trigger_logic", 14)}

      <div>
        <label className="block text-sm font-medium text-slate-700">Summary (plain)</label>
        <textarea
          value={v.summary_plain}
          onChange={(e) => set("summary_plain", e.target.value)}
          rows={4}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {jsonField("What it may reflect", "what_it_may_reflect", 5)}
      {jsonField("Common contexts", "common_contexts", 4)}
      {jsonField("Primary domains", "primary_domains", 3)}
      {jsonField("Secondary domains", "secondary_domains", 3)}
      {jsonField("Education-only categories", "education_only_categories", 3)}
      {jsonField("Suppression rules (pattern ids)", "suppression_rules", 3)}
      {jsonField("Tags", "tags", 3)}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving…" : isNew ? "Create pattern" : "Save changes"}
        </button>
        {!isNew ? (
          <button
            type="button"
            disabled={saving}
            onClick={handleDelete}
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Delete
          </button>
        ) : null}
      </div>
    </form>
  );
}
