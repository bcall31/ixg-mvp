"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type ReportFormRow = {
  id: string;
  name: string;
  type: number;
};

type MarkerRow = {
  id: string;
  name: string;
  description: string | null;
};

type MappingRow = {
  id: string;
  marker_id: string;
  sort_order: number;
};

function typeLabel(type: number) {
  const map: Record<number, string> = { 1: "APX", 2: "TAI", 3: "WLR" };
  return map[type] ?? `Type ${type}`;
}

export function ResultFormEditClient({
  form,
  markers,
  initialMappings,
}: {
  form: ReportFormRow;
  markers: MarkerRow[];
  initialMappings: MappingRow[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [mappings, setMappings] = useState<MappingRow[]>(initialMappings);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assigned = mappings
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((m) => ({
      ...m,
      marker: markers.find((mk) => mk.id === m.marker_id) || null,
    }))
    .filter((m) => m.marker);

  const assignedMarkerIds = new Set(mappings.map((m) => m.marker_id));
  const availableMarkers = markers.filter((m) => !assignedMarkerIds.has(m.id));

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMarkerId) {
      setError("Select a marker to add.");
      return;
    }
    setSaving(true);
    setError(null);
    const nextOrder =
      mappings.length === 0 ? 0 : Math.max(...mappings.map((m) => m.sort_order)) + 1;
    const { data, error: err } = await supabase
      .from("marker_map")
      .insert({
        report_form_id: form.id,
        marker_id: selectedMarkerId,
        sort_order: nextOrder,
      })
      .select("id, marker_id, sort_order")
      .single();
    setSaving(false);
    if (err) {
      setError(err.message ?? "Failed to add marker to form.");
      return;
    }
    setMappings((prev) => [...prev, data as MappingRow]);
    setSelectedMarkerId("");
  }

  async function handleRemove(mappingId: string) {
    const { error: err } = await supabase.from("marker_map").delete().eq("id", mappingId);
    if (err) {
      setError(err.message ?? "Failed to remove marker from form.");
      return;
    }
    setMappings((prev) => prev.filter((m) => m.id !== mappingId));
  }

  async function move(mappingId: string, direction: "up" | "down") {
    const ordered = mappings.slice().sort((a, b) => a.sort_order - b.sort_order);
    const index = ordered.findIndex((m) => m.id === mappingId);
    if (index === -1) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= ordered.length) return;

    const a = ordered[index];
    const b = ordered[targetIndex];
    const newAOrder = b.sort_order;
    const newBOrder = a.sort_order;

    setMappings((prev) =>
      prev.map((m) =>
        m.id === a.id ? { ...m, sort_order: newAOrder } : m.id === b.id ? { ...m, sort_order: newBOrder } : m,
      ),
    );

    // Persist both updates
    await supabase
      .from("marker_map")
      .update({ sort_order: newAOrder })
      .eq("id", a.id);
    await supabase
      .from("marker_map")
      .update({ sort_order: newBOrder })
      .eq("id", b.id);
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin-portal/result-forms"
        className="text-sm font-medium text-brand hover:underline"
      >
        ← Back to forms
      </Link>
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">{form.name}</h1>
        <p className="mt-1 text-sm text-slate-600">Type: {typeLabel(form.type)}</p>
        <p className="mt-2 text-sm text-slate-600">
          Choose which markers appear on this form and arrange their order. This controls how markers are rendered in
          the report UI.
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Add marker to form</h2>
        <form onSubmit={handleAdd} className="mt-4 space-y-4">
          {error && <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">Marker</label>
            <select
              value={selectedMarkerId}
              onChange={(e) => setSelectedMarkerId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Select marker…</option>
              {availableMarkers.map((marker) => (
                <option key={marker.id} value={marker.id}>
                  {marker.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Markers are defined globally in the Markers tab. Here you map them onto this specific report form.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving || availableMarkers.length === 0}
            className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? "Adding…" : "Add marker"}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Markers on this form</h2>
        {assigned.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No markers mapped to this form yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {assigned.map(({ id, marker, sort_order }, index) => (
              <li key={id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium text-slate-800">
                    {index + 1}. {marker!.name}
                  </p>
                  {marker!.description && (
                    <p className="mt-0.5 text-xs text-slate-500 whitespace-pre-line">
                      {marker!.description}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => move(id, "up")}
                      disabled={index === 0}
                      className="px-2 py-1 text-xs text-slate-600 disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => move(id, "down")}
                      disabled={index === assigned.length - 1}
                      className="border-l border-slate-200 px-2 py-1 text-xs text-slate-600 disabled:opacity-40"
                    >
                      ↓
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(id)}
                    className="text-xs font-medium text-red-600 hover:text-red-700"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

