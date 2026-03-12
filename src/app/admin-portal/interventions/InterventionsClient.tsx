"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  InterventionRow,
  InterventionCategoryRow,
  InterventionSubcategoryRow,
  PartnerRow,
} from "./page";

type Props = {
  initialInterventions: InterventionRow[];
  categories: InterventionCategoryRow[];
  subcategories: InterventionSubcategoryRow[];
  partners: PartnerRow[];
};

function ensureBullets(b: unknown): string[] {
  if (Array.isArray(b)) return b.filter((x) => typeof x === "string");
  return [];
}

export function InterventionsClient({
  initialInterventions,
  categories,
  subcategories,
  partners,
}: Props) {
  const [interventions, setInterventions] = useState<InterventionRow[]>(initialInterventions);
  const [filterCategory, setFilterCategory] = useState<string>("");
  const [filterPartner, setFilterPartner] = useState<string>("");
  const [filterActive, setFilterActive] = useState<"all" | "active" | "inactive">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<
    { category_label: string; subcategory_label?: string; bullet_count: number }[]
  >([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const supabase = useMemo(() => createClient(), []);

  const subcategoriesByCategory = useMemo(() => {
    const map = new Map<string, InterventionSubcategoryRow[]>();
    for (const s of subcategories) {
      const list = map.get(s.category_id) ?? [];
      list.push(s);
      map.set(s.category_id, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sort_order - b.sort_order);
    }
    return map;
  }, [subcategories]);

  const partnerById = useMemo(() => {
    const map = new Map<string, PartnerRow>();
    for (const p of partners) map.set(p.id, p);
    return map;
  }, [partners]);

  const categoryById = useMemo(() => {
    const map = new Map<string, InterventionCategoryRow>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const subcategoryById = useMemo(() => {
    const map = new Map<string, InterventionSubcategoryRow>();
    for (const s of subcategories) map.set(s.id, s);
    return map;
  }, [subcategories]);

  const filtered = useMemo(() => {
    return interventions.filter((i) => {
      if (filterCategory && i.category_id !== filterCategory) return false;
      if (filterPartner) {
        if (filterPartner === "__global__") {
          if (i.partner_id != null) return false;
        } else if (i.partner_id !== filterPartner) return false;
      }
      if (filterActive === "active" && !i.is_active) return false;
      if (filterActive === "inactive" && i.is_active) return false;
      return true;
    });
  }, [interventions, filterCategory, filterPartner, filterActive]);

  async function handleDelete(id: string) {
    if (!confirm("Delete this intervention? This cannot be undone.")) return;
    setError(null);
    const { error: err } = await supabase.from("interventions").delete().eq("id", id);
    if (err) {
      setError(err.message ?? "Failed to delete.");
      return;
    }
    setInterventions((prev) => prev.filter((i) => i.id !== id));
  }

  async function handleOpenImport() {
    setImportError(null);
    setImporting(true);
    try {
      const res = await fetch("/api/admin/import-interventions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apply: false }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Failed to load import preview.");
      }
      const data = (await res.json()) as {
        interventionsToCreate: {
          category_label: string;
          subcategory_label?: string;
          bullet_count: number;
        }[];
      };
      setImportPreview(data.interventionsToCreate ?? []);
      setImportOpen(true);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to load import preview.");
    } finally {
      setImporting(false);
    }
  }

  async function handleConfirmImport() {
    setImportError(null);
    setImporting(true);
    try {
      const res = await fetch("/api/admin/import-interventions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apply: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Import failed.");
      }
      const json = (await res.json()) as { created?: number; message?: string };
      const { data: updated, error: fetchErr } = await supabase
        .from("interventions")
        .select("id, partner_id, category_id, subcategory_id, label, bullets, disclaimer_md, is_active, sort_order")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (fetchErr) throw new Error(fetchErr.message);
      setInterventions((updated ?? []) as InterventionRow[]);
      setImportOpen(false);
      setImportPreview([]);
      const created = json.created ?? 0;
      if (created > 0) {
        alert(`${created} intervention(s) imported.`);
      } else if (json.message) {
        alert(json.message);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Interventions</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage intervention content by category and subcategory. Global entries (no partner) apply to all partners.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleOpenImport}
              disabled={importing}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {importing && !importOpen ? "Checking…" : "Import interventions"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setFormOpen(true);
              }}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Add intervention
            </button>
          </div>
        </div>
        {importError && !importOpen && (
          <p className="mt-2 text-sm text-red-600">{importError}</p>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span>Category</span>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
            >
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span>Partner</span>
            <select
              value={filterPartner}
              onChange={(e) => setFilterPartner(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
            >
              <option value="">All</option>
              <option value="__global__">Global</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span>Status</span>
            <select
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value as "all" | "active" | "inactive")}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
            >
              <option value="all">All</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </label>
        </div>

        {error && (
          <p className="mb-3 rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</p>
        )}

        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500">
            {interventions.length === 0
              ? "No interventions yet. Add your first intervention above."
              : "No interventions match the current filters."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr>
                  <th className="py-2 text-left font-medium text-slate-700">Category</th>
                  <th className="py-2 text-left font-medium text-slate-700">Subcategory</th>
                  <th className="py-2 text-left font-medium text-slate-700">Label</th>
                  <th className="py-2 text-left font-medium text-slate-700">Partner</th>
                  <th className="py-2 text-left font-medium text-slate-700">Order</th>
                  <th className="py-2 text-left font-medium text-slate-700">Status</th>
                  <th className="py-2 text-right font-medium text-slate-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((i) => {
                  const cat = categoryById.get(i.category_id);
                  const sub = i.subcategory_id ? subcategoryById.get(i.subcategory_id) : null;
                  const partnerLabel = i.partner_id == null ? "Global" : partnerById.get(i.partner_id)?.name ?? "—";
                  return (
                    <tr key={i.id} className="text-slate-800">
                      <td className="py-2">{cat?.label ?? i.category_id}</td>
                      <td className="py-2">{sub?.label ?? "—"}</td>
                      <td className="max-w-[12rem] truncate py-2" title={i.label ?? undefined}>
                        {i.label ?? "—"}
                      </td>
                      <td className="py-2">{partnerLabel}</td>
                      <td className="py-2">{i.sort_order}</td>
                      <td className="py-2">
                        <span
                          className={
                            i.is_active
                              ? "rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-800"
                              : "rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600"
                          }
                        >
                          {i.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(i.id);
                            setFormOpen(true);
                          }}
                          className="mr-2 text-brand hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(i.id)}
                          className="text-red-600 hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {formOpen && (
        <InterventionForm
          intervention={
            editingId
              ? interventions.find((i) => i.id === editingId) ?? null
              : null
          }
          categories={categories}
          subcategoriesByCategory={subcategoriesByCategory}
          partners={partners}
          nextSortOrder={
            interventions.reduce(
              (max, i) =>
                typeof i.sort_order === "number" && i.sort_order > max
                  ? i.sort_order
                  : max,
              0
            ) + 1
          }
          onClose={() => {
            setFormOpen(false);
            setEditingId(null);
            setError(null);
          }}
          onSaved={(row) => {
            setInterventions((prev) => {
              const idx = prev.findIndex((i) => i.id === row.id);
              const next = [...prev];
              if (idx >= 0) next[idx] = row;
              else next.push(row);
              return next.sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
            });
            setFormOpen(false);
            setEditingId(null);
            setError(null);
          }}
          onError={(msg) => setError(msg)}
          saving={saving}
          setSaving={setSaving}
          supabase={supabase}
        />
      )}

      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={(e) => e.target === e.currentTarget && setImportOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-interventions-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="import-interventions-title" className="text-lg font-semibold text-slate-900">
              Import default interventions
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Creates global intervention entries from the seed library. Only items that don’t already exist will be added.
            </p>
            {importError && (
              <p className="mt-3 text-sm text-red-600">{importError}</p>
            )}
            <div className="mt-4 max-h-64 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-3">
              {importPreview.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {importPreview.map((item, idx) => (
                    <li key={idx} className="rounded border border-slate-200 bg-white px-3 py-2">
                      <span className="font-medium text-slate-800">{item.category_label}</span>
                      {item.subcategory_label != null && (
                        <span className="text-slate-600"> → {item.subcategory_label}</span>
                      )}
                      <span className="ml-1 text-slate-500">({item.bullet_count} bullet{item.bullet_count !== 1 ? "s" : ""})</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">
                  No new interventions to import. All seed items already exist as global interventions.
                </p>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportOpen(false);
                  setImportPreview([]);
                  setImportError(null);
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importing || importPreview.length === 0}
                className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
              >
                {importing ? "Importing…" : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type FormProps = {
  intervention: InterventionRow | null;
  categories: InterventionCategoryRow[];
  subcategoriesByCategory: Map<string, InterventionSubcategoryRow[]>;
  partners: PartnerRow[];
  nextSortOrder: number;
  onClose: () => void;
  onSaved: (row: InterventionRow) => void;
  onError: (msg: string) => void;
  saving: boolean;
  setSaving: (v: boolean) => void;
  supabase: ReturnType<typeof createClient>;
};

function InterventionForm({
  intervention,
  categories,
  subcategoriesByCategory,
  partners,
  nextSortOrder,
  onClose,
  onSaved,
  onError,
  saving,
  setSaving,
  supabase,
}: FormProps) {
  const isEdit = !!intervention;
  const [partnerId, setPartnerId] = useState<string>(intervention?.partner_id ?? "");
  const [categoryId, setCategoryId] = useState<string>(intervention?.category_id ?? "");
  const [subcategoryId, setSubcategoryId] = useState<string>(intervention?.subcategory_id ?? "");
  const [label, setLabel] = useState<string>(intervention?.label ?? "");
  const [bullets, setBullets] = useState<string[]>(() =>
    intervention ? ensureBullets(intervention.bullets) : [""]
  );
  const [disclaimerMd, setDisclaimerMd] = useState<string>(intervention?.disclaimer_md ?? "");
  const [isActive, setIsActive] = useState<boolean>(intervention?.is_active ?? true);

  const subcategoryOptions = categoryId ? subcategoriesByCategory.get(categoryId) ?? [] : [];
  const subcategoryValue =
    subcategoryId && subcategoryOptions.some((s) => s.id === subcategoryId) ? subcategoryId : "";

  const addBullet = () => setBullets((b) => [...b, ""]);
  const removeBullet = (index: number) =>
    setBullets((b) => (b.length <= 1 ? [""] : b.filter((_, i) => i !== index)));
  const setBullet = (index: number, value: string) =>
    setBullets((b) => {
      const next = [...b];
      next[index] = value;
      return next;
    });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedBullets = bullets.map((s) => s.trim()).filter(Boolean);
    if (trimmedBullets.length === 0) {
      onError("At least one bullet is required.");
      return;
    }
    setSaving(true);
    onError("");

    const basePayload = {
      partner_id: partnerId || null,
      category_id: categoryId,
      subcategory_id: subcategoryValue || null,
      label: label.trim() || null,
      bullets: trimmedBullets,
      disclaimer_md: disclaimerMd.trim() || null,
      is_active: isActive,
    };

    const payload =
      isEdit && intervention
        ? basePayload
        : { ...basePayload, sort_order: nextSortOrder };

    if (isEdit && intervention) {
      const { data, error } = await supabase
        .from("interventions")
        .update(payload)
        .eq("id", intervention.id)
        .select("id, partner_id, category_id, subcategory_id, label, bullets, disclaimer_md, is_active, sort_order")
        .single();
      setSaving(false);
      if (error) {
        onError(error.message ?? "Failed to update.");
        return;
      }
      onSaved(data as InterventionRow);
    } else {
      const { data, error } = await supabase
        .from("interventions")
        .insert(payload)
        .select("id, partner_id, category_id, subcategory_id, label, bullets, disclaimer_md, is_active, sort_order")
        .single();
      setSaving(false);
      if (error) {
        onError(error.message ?? "Failed to create.");
        return;
      }
      onSaved(data as InterventionRow);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="intervention-form-title"
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 border-b border-slate-200 bg-white px-6 py-4">
          <h2 id="intervention-form-title" className="text-lg font-semibold text-slate-900">
            {isEdit ? "Edit intervention" : "Add intervention"}
          </h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">Partner</label>
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                <option value="">Global (all partners)</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Category *</label>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategoryId("");
                }}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Subcategory (optional)</label>
            <select
              value={subcategoryValue}
              onChange={(e) => setSubcategoryId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              disabled={!categoryId}
            >
              <option value="">None</option>
              {subcategoryOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Label override (optional)</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              placeholder="Override display label; leave blank to use subcategory label"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-700">Bullets *</label>
              <button
                type="button"
                onClick={addBullet}
                className="text-xs font-medium text-brand hover:underline"
              >
                + Add bullet
              </button>
            </div>
            <div className="mt-1 space-y-2">
              {bullets.map((b, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="text"
                    value={b}
                    onChange={(e) => setBullet(idx, e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    placeholder="e.g. Aim for 7–9 hours of sleep."
                  />
                  <button
                    type="button"
                    onClick={() => removeBullet(idx)}
                    className="rounded-lg border border-slate-300 px-2 text-slate-600 hover:bg-slate-50"
                    aria-label="Remove bullet"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Disclaimer (optional, markdown)</label>
            <textarea
              value={disclaimerMd}
              onChange={(e) => setDisclaimerMd(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              placeholder="e.g. Discuss with a licensed professional if you have a sleep disorder."
            />
          </div>

          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-brand"
            />
            <span className="text-sm text-slate-700">Active</span>
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving ? "Saving…" : isEdit ? "Save changes" : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
