"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { OPTIMIZATION_PLAN_TITLE_MAX } from "@/lib/optimizationPlanConstants";

type Cat = { id: string; label: string };
type Sub = { id: string; category_id: string; label: string };

export function OptimizationPlanEditorClient({
  panelResultId,
  categories,
  subcategories,
  defaultDisclaimer,
  initialTitle,
  initialByCategory,
}: {
  panelResultId: string;
  categories: Cat[];
  subcategories: Sub[];
  defaultDisclaimer: string;
  initialTitle: string;
  initialByCategory: Record<string, { content_md: string; subcategory_id: string | null }>;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [disclaimer, setDisclaimer] = useState(defaultDisclaimer);
  const [byCat, setByCat] = useState<Record<string, { content: string; subId: string }>>(() => {
    const o: Record<string, { content: string; subId: string }> = {};
    for (const c of categories) {
      const init = initialByCategory[c.id];
      o[c.id] = {
        content: init?.content_md ?? "",
        subId: init?.subcategory_id ?? "",
      };
    }
    return o;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subsByCat = useMemo(() => {
    const m = new Map<string, Sub[]>();
    for (const s of subcategories) {
      const arr = m.get(s.category_id) ?? [];
      arr.push(s);
      m.set(s.category_id, arr);
    }
    return m;
  }, [subcategories]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const items = categories
      .map((c, idx) => {
        const row = byCat[c.id] ?? { content: "", subId: "" };
        return {
          category_id: c.id,
          subcategory_id: row.subId || null,
          content_md: row.content.trim(),
          sort_order: idx,
        };
      })
      .filter((i) => i.content_md.length > 0);

    if (!items.length) {
      setError("Enter content for at least one category.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/optimization-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          panel_result_id: panelResultId,
          title: title.trim() || null,
          disclaimer_md: disclaimer.trim() || null,
          items,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Save failed");
        return;
      }
      router.push("/admin-portal/optimization-plans");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-slate-700">
          Title (optional, max {OPTIMIZATION_PLAN_TITLE_MAX} characters)
        </label>
        <input
          type="text"
          value={title}
          maxLength={OPTIMIZATION_PLAN_TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          placeholder="e.g. Post-panel guidance"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700">Disclaimer</label>
        <textarea
          value={disclaimer}
          onChange={(e) => setDisclaimer(e.target.value)}
          rows={3}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="space-y-6">
        {categories.map((c) => {
          const subs = subsByCat.get(c.id) ?? [];
          const row = byCat[c.id] ?? { content: "", subId: "" };
          return (
            <div key={c.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">{c.label}</h3>
              {subs.length > 0 ? (
                <div className="mt-2">
                  <label className="text-xs font-medium text-slate-500">Subcategory (optional)</label>
                  <select
                    value={row.subId}
                    onChange={(e) =>
                      setByCat((prev) => ({
                        ...prev,
                        [c.id]: { ...row, subId: e.target.value },
                      }))
                    }
                    className="mt-1 block w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">— None —</option>
                    {subs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <label className="mt-3 block text-xs font-medium text-slate-500">Guidance (markdown/plain)</label>
              <textarea
                value={row.content}
                onChange={(e) =>
                  setByCat((prev) => ({
                    ...prev,
                    [c.id]: { ...row, content: e.target.value },
                  }))
                }
                rows={5}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                placeholder="Educational guidance for this category…"
              />
            </div>
          );
        })}
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save plan"}
        </button>
      </div>
    </form>
  );
}
