"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type MarkerRow = {
  id: string;
  name: string;
  description: string | null;
  reference_range: string | null;
};

export function MarkersClient({
  initialMarkers,
}: {
  initialMarkers: MarkerRow[];
}) {
  const [markers, setMarkers] = useState<MarkerRow[]>(initialMarkers);
  const [name, setName] = useState("");
  const [referenceRange, setReferenceRange] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<{ name: string; description: string | null }[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const [editingMarker, setEditingMarker] = useState<MarkerRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editReferenceRange, setEditReferenceRange] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const supabase = useMemo(() => createClient(), []);

  function openEdit(marker: MarkerRow) {
    setEditingMarker(marker);
    setEditName(marker.name);
    setEditDescription(marker.description ?? "");
    setEditReferenceRange(marker.reference_range ?? "");
    setEditError(null);
  }

  function closeEdit() {
    setEditingMarker(null);
    setEditError(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMarker) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError("Marker name is required.");
      return;
    }
    setEditSaving(true);
    setEditError(null);
    const { data, error: err } = await supabase
      .from("markers")
      .update({
        name: trimmedName,
        description: editDescription.trim() || null,
        reference_range: editReferenceRange.trim() || null,
      })
      .eq("id", editingMarker.id)
      .select("id, name, description, reference_range")
      .single();
    setEditSaving(false);
    if (err) {
      setEditError(err.message ?? "Failed to update marker.");
      return;
    }
    const row = data as MarkerRow;
    setMarkers((prev) =>
      prev.map((m) => (m.id === row.id ? row : m)).sort((a, b) => a.name.localeCompare(b.name))
    );
    closeEdit();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Marker name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    const trimmedName = name.trim();
    const defaultRefRange =
      trimmedName === "LDHA : LDHB Ratio" ? "0.1 - 1.2" : "0.0 - 1.4 K/CUMM";
    const { data, error: err } = await supabase
      .from("markers")
      .insert({
        name: trimmedName,
        description: description.trim() || null,
        reference_range: referenceRange.trim() || defaultRefRange,
      })
      .select("id, name, description, reference_range")
      .single();
    setSaving(false);
    if (err) {
      setError(err.message ?? "Failed to create marker.");
      return;
    }
    setMarkers((prev) => [...prev, data as MarkerRow]);
    setName("");
    setReferenceRange("");
    setDescription("");
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this marker?")) return;
    const { error: err } = await supabase.from("markers").delete().eq("id", id);
    if (err) {
      setError(err.message ?? "Failed to delete marker.");
      return;
    }
    setMarkers((prev) => prev.filter((m) => m.id !== id));
  }

  async function handleOpenImport() {
    setImportError(null);
    setImporting(true);
    try {
      const res = await fetch("/api/admin/import-markers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apply: false }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Failed to load import preview.");
      }
      const data = (await res.json()) as {
        markersToCreate: { name: string; description: string | null }[];
      };
      setImportPreview(data.markersToCreate ?? []);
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
      const res = await fetch("/api/admin/import-markers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apply: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Import failed.");
      }
      const json = (await res.json()) as {
        createdMarkers?: string[];
        appliedAssignments?: number;
      };
      const { data, error } = await supabase
        .from("markers")
        .select("id, name, description, reference_range")
        .order("name", { ascending: true });
      if (error) {
        throw new Error(error.message);
      }
      setMarkers((data ?? []) as MarkerRow[]);
      setImportOpen(false);
      setImportPreview(null);
      const created = json.createdMarkers?.length ?? 0;
      const assigned = json.appliedAssignments ?? 0;
      if (created > 0 || assigned > 0) {
        const parts = [];
        if (created > 0) parts.push(`${created} marker(s) imported`);
        if (assigned > 0) parts.push(`${assigned} form assignment(s) applied`);
        alert(parts.join(", ") + ".");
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
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Markers</h1>
            <p className="mt-1 text-sm text-slate-600">
              Define global marker labels and descriptions. These will later be mapped onto specific report forms.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenImport}
            disabled={importing}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {importing ? "Checking…" : "Import markers"}
          </button>
        </div>
        {importError && (
          <p className="mt-2 text-xs text-red-600">{importError}</p>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Add marker</h2>
        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          {error && <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                placeholder="e.g. NF-κB activation signature"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">Reference range (optional)</label>
              <input
                type="text"
                value={referenceRange}
                onChange={(e) => setReferenceRange(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                placeholder="Leave blank for 0.0 - 1.4 K/CUMM"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">Description (optional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              placeholder="Short explanation of how this marker is used in the report."
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? "Saving…" : "Add marker"}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">All markers</h2>
        {markers.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No markers yet. Add your first marker above.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {markers.map((marker) => (
              <li key={marker.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <p className="font-medium text-slate-800">{marker.name}</p>
                    {marker.reference_range && (
                      <span className="text-xs text-slate-500">Ref: {marker.reference_range}</span>
                    )}
                  </div>
                  {marker.description && (
                    <p className="mt-0.5 text-xs text-slate-500 whitespace-pre-line">
                      {marker.description}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => openEdit(marker)}
                    className="text-xs font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(marker.id)}
                    className="text-xs font-medium text-red-600 hover:text-red-700"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {editingMarker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={closeEdit}
        >
          <div
            role="dialog"
            aria-labelledby="edit-marker-title"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="edit-marker-title" className="text-sm font-semibold text-slate-900">
              Edit marker
            </h2>
            <p className="mt-1 font-mono text-[11px] text-slate-400">ID: {editingMarker.id}</p>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              {editError && (
                <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{editError}</p>
              )}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">Reference range</label>
                <input
                  type="text"
                  value={editReferenceRange}
                  onChange={(e) => setEditReferenceRange(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  placeholder="e.g. 0.0 - 1.4 or leave empty"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700">Description</label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={5}
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  placeholder="Short explanation shown in the app where this marker appears."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeEdit}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                >
                  {editSaving ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-sm font-semibold text-slate-900">Import canned markers</h2>
            <p className="mt-1 text-sm text-slate-600">
              Imports default markers and auto-assigns to forms (APX/TAI/WLR). Existing markers are not duplicated.
            </p>
            <div className="mt-4 max-h-64 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-3">
              {importPreview && importPreview.length > 0 ? (
                <ul className="space-y-3 text-sm">
                  {importPreview.map((item) => (
                    <li key={item.name} className="rounded border border-slate-200 bg-white p-2.5">
                      <p className="font-medium text-slate-900">{item.name}</p>
                      {item.description && (
                        <p className="mt-1 text-xs text-slate-600 leading-snug">
                          {item.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">
                  No new canned markers to import. All known markers are already present.
                </p>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportOpen(false);
                  setImportPreview(null);
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importing || (importPreview?.length ?? 0) === 0}
                className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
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

