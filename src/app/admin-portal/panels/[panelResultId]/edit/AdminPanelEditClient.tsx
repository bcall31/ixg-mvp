"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  DISTRIBUTION_MODES,
  type DistributionMode,
  parseDistributionMode,
} from "@/lib/distributionMode";

const DISTRIBUTION_MODE_LABELS: Record<DistributionMode, string> = {
  provider_only: "Provider only",
  individual_plus_provider: "Individual + provider",
  individual_only: "Individual only",
};

type PanelRow = Record<string, string | number | null | undefined>;

type MarkerRow = {
  id: string;
  report_form_id: string;
  form_name: string;
  form_type_label: string;
  marker_id: string;
  marker_name: string;
  reference_range: string | null;
  fold_value: number | null;
};

function dateInput(iso: string | null | undefined) {
  if (!iso) return "";
  const s = String(iso);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

export function AdminPanelEditClient({
  panelResultId,
  ixgPartnerId,
}: {
  panelResultId: string;
  ixgPartnerId: string;
}) {
  const [loading, setLoading] = useState(true);
  const [hasPanel, setHasPanel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [individualName, setIndividualName] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [accessionNumber, setAccessionNumber] = useState("");
  const [dob, setDob] = useState("");
  const [sex, setSex] = useState("");
  const [accessionDate, setAccessionDate] = useState("");
  const [reportDate, setReportDate] = useState("");
  const [sampleType, setSampleType] = useState("");
  const [testPerformed, setTestPerformed] = useState("");
  const [methodology, setMethodology] = useState("");
  const [providerName, setProviderName] = useState("");
  const [reportPublishedBy, setReportPublishedBy] = useState("");
  const [comments, setComments] = useState("");
  const [notes, setNotes] = useState("");
  const [distributionMode, setDistributionMode] = useState<DistributionMode>(
    parseDistributionMode(undefined),
  );

  const [markerRows, setMarkerRows] = useState<MarkerRow[]>([]);
  const [foldInputs, setFoldInputs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/panel-results/${panelResultId}`);
      const data = (await res.json().catch(() => ({}))) as {
        panel?: PanelRow;
        individual_name?: string | null;
        partner_name?: string | null;
        marker_rows?: MarkerRow[];
        error?: string;
      };
      if (!res.ok || !data.panel) {
        setMarkerRows([]);
        setFoldInputs({});
        setIndividualName(null);
        setPartnerName(null);
        setHasPanel(false);
        setError(data.error ?? "Could not load panel.");
        return;
      }
      setHasPanel(true);
      const p = data.panel;
      setIndividualName(data.individual_name ?? null);
      setPartnerName(data.partner_name ?? null);
      setEmail(String(p.email ?? ""));
      setAccessionNumber(String(p.accession_number ?? ""));
      setDob(dateInput(p.dob as string | null));
      setSex(String(p.sex ?? ""));
      setAccessionDate(dateInput(p.accession_date as string | null));
      setReportDate(dateInput(p.report_date as string | null));
      setSampleType(String(p.sample_type ?? ""));
      setTestPerformed(String(p.test_performed ?? ""));
      setMethodology(String(p.methodology ?? ""));
      setProviderName(String(p.provider_name ?? ""));
      setReportPublishedBy(String(p.report_published_by ?? ""));
      setComments(String(p.comments ?? ""));
      setNotes(String(p.notes ?? ""));
      setDistributionMode(parseDistributionMode(p.distribution_mode));

      const rows = Array.isArray(data.marker_rows) ? data.marker_rows : [];
      setMarkerRows(rows);
      const folds: Record<string, string> = {};
      for (const r of rows) {
        folds[r.id] = r.fold_value != null && Number.isFinite(Number(r.fold_value)) ? String(r.fold_value) : "";
      }
      setFoldInputs(folds);
    } catch {
      setHasPanel(false);
      setError("Could not load panel.");
    } finally {
      setLoading(false);
    }
  }, [panelResultId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const markers = markerRows.map((r) => {
        const raw = foldInputs[r.id]?.trim() ?? "";
        if (!raw) {
          return { report_form_id: r.report_form_id, marker_id: r.marker_id, fold_value: null as number | null };
        }
        const n = Number(raw);
        if (!Number.isFinite(n)) {
          throw new Error(`Invalid fold for ${r.marker_name}`);
        }
        return { report_form_id: r.report_form_id, marker_id: r.marker_id, fold_value: n };
      });

      const payload: {
        panel: Record<string, string | null>;
        markers: typeof markers;
        partner_id?: string;
      } = {
        panel: {
          email: email.trim() || null,
          accession_number: accessionNumber.trim() || null,
          dob: dob || null,
          sex: sex.trim() || null,
          accession_date: accessionDate || null,
          report_date: reportDate || null,
          sample_type: sampleType.trim() || null,
          test_performed: testPerformed.trim() || null,
          methodology: methodology.trim() || null,
          provider_name: providerName.trim() || null,
          report_published_by: reportPublishedBy.trim() || null,
          comments: comments.trim() || null,
          notes: notes.trim() || null,
          distribution_mode: distributionMode,
        },
        markers,
      };
      if (distributionMode === "individual_only") {
        payload.partner_id = ixgPartnerId;
      }

      const res = await fetch(`/api/admin/panel-results/${panelResultId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; warning?: string };
      if (!res.ok) {
        setError(data.error ?? "Save failed.");
        return;
      }
      setSuccess(data.warning ? `Saved. Note: ${data.warning}` : "Saved.");
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-600">Loading panel…</p>;
  }

  if (!hasPanel) {
    return (
      <div className="space-y-4">
        <Link href="/admin-portal/panels" className="text-sm font-medium text-brand hover:underline">
          ← Back to panels
        </Link>
        <p className="text-sm text-red-600">{error ?? "Panel not found."}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin-portal/panels" className="text-sm font-medium text-brand hover:underline">
          ← All panels
        </Link>
        <a
          href={`/api/admin/panel-results/${panelResultId}/pdf`}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Download PDF
        </a>
      </div>

      <header>
        <h1 className="text-xl font-bold text-slate-900">Edit panel</h1>
        <p className="mt-1 text-sm text-slate-600">
          {individualName ?? "Unknown individual"}
          {partnerName ? ` · ${partnerName}` : ""}
        </p>
        {distributionMode === "individual_only" ? (
          <p className="mt-2 text-xs text-slate-600">
            Individual only applies only when this patient belongs to the IXG organization. If save fails, use the error
            message from the server or reassign the individual to IXG first.
          </p>
        ) : null}
      </header>

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}
      {success ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{success}</p>
      ) : null}

      <form onSubmit={handleSave} className="space-y-8">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Results distribution</h2>
          <p className="mt-1 text-xs text-slate-600">Controls who can see this panel result after save.</p>
          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Distribution mode</legend>
            {DISTRIBUTION_MODES.map((mode) => (
              <label
                key={mode}
                className="flex cursor-pointer items-start gap-2 rounded-lg border border-transparent px-1 py-1 text-sm text-slate-800 hover:bg-slate-50"
              >
                <input
                  type="radio"
                  name="distribution_mode"
                  className="mt-1"
                  checked={distributionMode === mode}
                  onChange={() => setDistributionMode(mode)}
                />
                <span>{DISTRIBUTION_MODE_LABELS[mode]}</span>
              </label>
            ))}
          </fieldset>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Report metadata</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Email (on file)</span>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Accession number</span>
              <input
                value={accessionNumber}
                onChange={(e) => setAccessionNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">DOB</span>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Sex</span>
              <input
                value={sex}
                onChange={(e) => setSex(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Accession date</span>
              <input
                type="date"
                value={accessionDate}
                onChange={(e) => setAccessionDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Report date</span>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Sample type</span>
              <input
                value={sampleType}
                onChange={(e) => setSampleType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Test performed</span>
              <input
                value={testPerformed}
                onChange={(e) => setTestPerformed(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Methodology</span>
              <input
                value={methodology}
                onChange={(e) => setMethodology(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Provider name</span>
              <input
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Report published by</span>
              <input
                value={reportPublishedBy}
                onChange={(e) => setReportPublishedBy(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Comments</span>
              <textarea
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Internal notes</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Marker fold values</h2>
          <p className="mt-1 text-xs text-slate-500">
            Clear a field to omit that marker from the saved panel. Saving replaces all marker rows for this panel.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Panel</th>
                  <th className="px-3 py-2">Biomarker</th>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Fold</th>
                </tr>
              </thead>
              <tbody>
                {markerRows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {r.form_name} <span className="text-slate-400">({r.form_type_label})</span>
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">{r.marker_name}</td>
                    <td className="max-w-[180px] truncate px-3 py-2 text-xs text-slate-600" title={r.reference_range ?? ""}>
                      {r.reference_range ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={foldInputs[r.id] ?? ""}
                        onChange={(e) => setFoldInputs((prev) => ({ ...prev, [r.id]: e.target.value }))}
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
          <Link
            href="/admin-portal/panels"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
