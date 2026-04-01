"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

export type AdminPanelListRow = {
  id: string;
  user_id: string | null;
  individual_name: string | null;
  partner_id: string | null;
  partner_name: string | null;
  accession_number: string | null;
  report_date: string | null;
  created_at: string;
  updated_at: string;
  sample_type: string | null;
  provider_name: string | null;
  email: string | null;
  marker_count: number;
};

type SortKey =
  | "report_date"
  | "created_at"
  | "individual_name"
  | "partner_name"
  | "accession_number"
  | "marker_count";

function fmtShort(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function compare(a: AdminPanelListRow, b: AdminPanelListRow, key: SortKey, dir: number): number {
  const av = a[key];
  const bv = b[key];
  if (key === "report_date" || key === "created_at") {
    const ta = av ? new Date(av as string).getTime() : 0;
    const tb = bv ? new Date(bv as string).getTime() : 0;
    return (ta - tb) * dir;
  }
  if (key === "marker_count") {
    return (((av as number) ?? 0) - ((bv as number) ?? 0)) * dir;
  }
  const sa = String(av ?? "").toLowerCase();
  const sb = String(bv ?? "").toLowerCase();
  return sa.localeCompare(sb) * dir;
}

export function AdminPanelsClient() {
  const [panels, setPanels] = useState<AdminPanelListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<-1 | 1>(-1);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/panel-results");
      const data = (await res.json().catch(() => ({}))) as { panels?: AdminPanelListRow[]; error?: string };
      if (!res.ok) {
        setPanels([]);
        setError(data.error ?? "Failed to load panels.");
        return;
      }
      setPanels(Array.isArray(data.panels) ? data.panels : []);
    } catch {
      setPanels([]);
      setError("Failed to load panels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return panels;
    return panels.filter((p) => {
      const hay = [
        p.id,
        p.individual_name,
        p.partner_name,
        p.accession_number,
        p.email,
        p.provider_name,
        p.sample_type,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [panels, query]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => compare(a, b, sortKey, sortDir));
    return copy;
  }, [filtered, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(key === "created_at" || key === "report_date" ? -1 : 1);
    }
  }

  async function downloadPdf(panelResultId: string) {
    setPdfBusyId(panelResultId);
    try {
      const res = await fetch(`/api/admin/panel-results/${panelResultId}/pdf`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        alert(data.error ?? "Could not generate PDF.");
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition");
      let filename = `panel-${panelResultId.slice(0, 8)}.pdf`;
      const m = cd?.match(/filename="([^"]+)"/);
      if (m?.[1]) filename = m[1];
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setPdfBusyId(null);
    }
  }

  function sortIndicator(key: SortKey) {
    if (sortKey !== key) return "";
    return sortDir === 1 ? " ↑" : " ↓";
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Panels</h1>
        <p className="mt-1 text-sm text-slate-600">
          All lab panel results in the system. Search and sort the table, open a row to edit metadata and marker folds,
          or export a PDF snapshot.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            placeholder="Search by name, partner, accession, email, ID…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
            aria-label="Search panels"
          />
          <button
            type="button"
            onClick={() => void load()}
            className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </section>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm text-slate-800">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    className="font-semibold hover:text-slate-800"
                    onClick={() => toggleSort("report_date")}
                  >
                    Report date{sortIndicator("report_date")}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    className="font-semibold hover:text-slate-800"
                    onClick={() => toggleSort("individual_name")}
                  >
                    Individual{sortIndicator("individual_name")}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    className="font-semibold hover:text-slate-800"
                    onClick={() => toggleSort("partner_name")}
                  >
                    Partner{sortIndicator("partner_name")}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    className="font-semibold hover:text-slate-800"
                    onClick={() => toggleSort("accession_number")}
                  >
                    Accession{sortIndicator("accession_number")}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    className="font-semibold hover:text-slate-800"
                    onClick={() => toggleSort("marker_count")}
                  >
                    Markers{sortIndicator("marker_count")}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    className="font-semibold hover:text-slate-800"
                    onClick={() => toggleSort("created_at")}
                  >
                    Created{sortIndicator("created_at")}
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading…
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No panels match your filters.
                  </td>
                </tr>
              ) : (
                sorted.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700">
                      {fmtShort(p.report_date)}
                    </td>
                    <td className="max-w-[140px] truncate px-4 py-3 font-medium" title={p.individual_name ?? ""}>
                      {p.individual_name ?? "—"}
                    </td>
                    <td className="max-w-[120px] truncate px-4 py-3 text-slate-600" title={p.partner_name ?? ""}>
                      {p.partner_name ?? "—"}
                    </td>
                    <td className="max-w-[100px] truncate px-4 py-3 font-mono text-xs text-slate-600">
                      {p.accession_number ?? "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{p.marker_count}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{fmtShort(p.created_at)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Link
                          href={`/admin-portal/panels/${p.id}/edit`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={pdfBusyId === p.id}
                          onClick={() => void downloadPdf(p.id)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {pdfBusyId === p.id ? "PDF…" : "PDF"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
