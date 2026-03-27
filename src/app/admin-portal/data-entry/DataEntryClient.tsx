"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type MarkerRow = {
  id: string;
  name: string;
  description: string | null;
  reference_range: string | null;
};

type MappingRow = {
  id: string;
  report_form_id: string;
  marker_id: string;
  sort_order: number;
};

interface DataEntryClientProps {
  markers: MarkerRow[];
  mappings: MappingRow[];
}

export function DataEntryClient({ markers, mappings }: DataEntryClientProps) {
  const supabase = useMemo(() => createClient(), []);

  const [patientName, setPatientName] = useState("");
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
  const [reportPublishedBy, setReportPublishedBy] = useState("iXpressGenes Inc.");
  const [comments, setComments] = useState("");
  const [notes, setNotes] = useState("");

  const [foldValues, setFoldValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const RATIO_MARKER_NAME = "LDHA : LDHB Ratio";
  const ratioMarker = useMemo(
    () => markers.find((m) => m.name === RATIO_MARKER_NAME) ?? null,
    [markers],
  );

  const markersByFormId = useMemo(() => {
    const byId = new Map(markers.map((m) => [m.id, m]));
    const result: Record<string, { mappingId: string; marker: MarkerRow }[]> = {};

    for (const map of mappings) {
      const marker = byId.get(map.marker_id);
      if (!marker) continue;
      if (!result[map.report_form_id]) {
        result[map.report_form_id] = [];
      }
      result[map.report_form_id].push({ mappingId: map.id, marker });
    }

    for (const formId of Object.keys(result)) {
      result[formId].sort((a, b) => {
        const ma = mappings.find((m) => m.id === a.mappingId)?.sort_order ?? 0;
        const mb = mappings.find((m) => m.id === b.mappingId)?.sort_order ?? 0;
        return ma - mb;
      });
    }

    return result;
  }, [markers, mappings]);

  const unifiedMarkers = useMemo(() => {
    const sortByMappingId = new Map(mappings.map((m) => [m.id, m.sort_order]));
    const rows: {
      marker: MarkerRow;
      markerId: string;
      reportFormId: string;
      sortOrder: number;
    }[] = [];

    for (const group of Object.values(markersByFormId)) {
      for (const item of group) {
        const existing = rows.find((r) => r.markerId === item.marker.id);
        const sortOrder = sortByMappingId.get(item.mappingId) ?? 0;
        const reportFormId =
          mappings.find((m) => m.id === item.mappingId)?.report_form_id ?? "";
        if (!existing) {
          rows.push({
            marker: item.marker,
            markerId: item.marker.id,
            reportFormId,
            sortOrder,
          });
          continue;
        }
        if (sortOrder < existing.sortOrder) {
          existing.sortOrder = sortOrder;
          existing.reportFormId = reportFormId;
        }
      }
    }

    rows.sort((a, b) => a.sortOrder - b.sortOrder || a.marker.name.localeCompare(b.marker.name));
    return rows;
  }, [markersByFormId, mappings]);
  const defaultReportFormId = unifiedMarkers[0]?.reportFormId ?? "";

  function keyForValue(reportFormId: string, markerId: string) {
    return `${reportFormId}:${markerId}`;
  }

  function handleChangeFold(reportFormId: string, markerId: string, value: string) {
    const key = keyForValue(reportFormId, markerId);
    setFoldValues((prev) => ({ ...prev, [key]: value }));
  }

  /** Returns user_id if name and email match an existing user; otherwise sets saveError and returns null. */
  async function verifyUserMatch(): Promise<string | null> {
    const nameTrim = patientName.trim();
    const emailTrim = email.trim();
    if (!nameTrim || !emailTrim) {
      setSaveError("Name and email are required and must match an existing user.");
      return null;
    }
    const res = await fetch("/api/admin/verify-data-entry-user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nameTrim, email: emailTrim }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.valid) {
      setSaveError(data.error ?? "Name and email must match an existing user.");
      return null;
    }
    return data.user_id ?? null;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);
    const userId = await verifyUserMatch();
    if (!userId) return;

    setSaving(true);
    try {
      const { data: inserted, error } = await supabase
        .from("panel_results")
        .insert({
          user_id: userId,
          email: email.trim() || null,
          accession_number: accessionNumber || null,
          dob: dob || null,
          sex: sex || null,
          accession_date: accessionDate || null,
          report_date: reportDate || null,
          sample_type: sampleType || null,
          test_performed: testPerformed || null,
          methodology: methodology || null,
          provider_name: providerName || null,
          report_published_by: reportPublishedBy || null,
          comments: comments || null,
          notes: notes || null,
        })
        .select("id")
        .single();

      if (error || !inserted) {
        throw new Error(error?.message || "Failed to save panel results.");
      }

      const panelResultId = inserted.id as string;
      const rows: {
        panel_result_id: string;
        report_form_id: string;
        marker_id: string;
        fold_value: number;
      }[] = [];

      for (const row of unifiedMarkers) {
        const key = keyForValue(row.reportFormId, row.markerId);
        const raw = foldValues[key];
        if (!raw) continue;
        const num = Number(raw);
        if (!Number.isFinite(num)) continue;
        rows.push({
          panel_result_id: panelResultId,
          report_form_id: row.reportFormId,
          marker_id: row.markerId,
          fold_value: num,
        });
      }

      if (rows.length > 0) {
        const { error: valueError } = await supabase.from("panel_result_markers").insert(rows);
        if (valueError) {
          throw new Error(valueError.message);
        }
      }

      const ingestRes = await fetch("/api/admin/ingest-unified-panel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ panel_result_id: panelResultId }),
      });
      const ingestJson = (await ingestRes.json().catch(() => ({}))) as { ok?: boolean; error?: string };

      if (ingestRes.ok && ingestJson.ok) {
        setSaveSuccess("Panel results saved. Unified model (v2) scoring updated.");
      } else {
        if (ingestJson.error) {
          console.warn("[data-entry] unified v2 ingest:", ingestJson.error);
        }
        setSaveSuccess("Panel results saved.");
      }
      setFoldValues({});
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save results.");
    } finally {
      setSaving(false);
    }
  }

  function escapeCsv(value: string): string {
    const s = String(value ?? "").trim();
    if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s || "";
  }

  async function handlePrintForm() {
    setSaveError(null);
    if (!(await verifyUserMatch())) return;

    const lines: string[] = [];
    lines.push("Field,Value");
    lines.push(`${escapeCsv("Individual name")},${escapeCsv(patientName)}`);
    lines.push(`${escapeCsv("Email")},${escapeCsv(email)}`);
    lines.push(`${escapeCsv("Accession number")},${escapeCsv(accessionNumber)}`);
    lines.push(`${escapeCsv("Sex")},${escapeCsv(sex)}`);
    lines.push(`${escapeCsv("Date of birth")},${escapeCsv(dob)}`);
    lines.push(`${escapeCsv("Accession date")},${escapeCsv(accessionDate)}`);
    lines.push(`${escapeCsv("Report date")},${escapeCsv(reportDate)}`);
    lines.push(`${escapeCsv("Sample type")},${escapeCsv(sampleType)}`);
    lines.push(`${escapeCsv("Test performed")},${escapeCsv(testPerformed)}`);
    lines.push(`${escapeCsv("Methodology")},${escapeCsv(methodology)}`);
    lines.push(`${escapeCsv("Provider name")},${escapeCsv(providerName)}`);
    lines.push(`${escapeCsv("Report published by")},${escapeCsv(reportPublishedBy)}`);
    lines.push(`${escapeCsv("Comments")},${escapeCsv(comments)}`);
    lines.push(`${escapeCsv("Notes")},${escapeCsv(notes)}`);
    lines.push("");

    lines.push("Biomarker,Fold,Reference range");
    for (const row of unifiedMarkers) {
      const key = keyForValue(row.reportFormId, row.markerId);
      const fold = foldValues[key] ?? "";
      const ref = row.marker.reference_range ?? "";
      lines.push(`${escapeCsv(row.marker.name)},${escapeCsv(fold)},${escapeCsv(ref)}`);
    }
    if (ratioMarker && !unifiedMarkers.some((r) => r.markerId === ratioMarker.id)) {
      lines.push(
        `${escapeCsv(ratioMarker.name)},${escapeCsv("")},${escapeCsv(ratioMarker.reference_range ?? "0.1 - 1.2")}`
      );
    }

    const csv = lines.join("\r\n");
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(
      `<!DOCTYPE html><html><head><title>Panel Results</title><style>body{font-family:monospace;padding:1rem;white-space:pre;}</style></head><body>${csv.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
    win.close();
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Data entry</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter individual information and panel marker fold values. This is an admin-only workspace.
        </p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Left: individual & sample info */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Individual & sample information</h2>
          <div className="space-y-3 text-sm">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">Individual name</label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  placeholder="individual@example.com"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Name and email must match an existing user to save or print.
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">Accession number</label>
                <input
                  type="text"
                  value={accessionNumber}
                  onChange={(e) => setAccessionNumber(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">Sex</label>
                <input
                  type="text"
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  placeholder="Male / Female / Other"
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">Date of birth</label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">Accession date</label>
                <input
                  type="date"
                  value={accessionDate}
                  onChange={(e) => setAccessionDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">Report date</label>
                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">Sample type</label>
                <input
                  type="text"
                  value={sampleType}
                  onChange={(e) => setSampleType(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  placeholder="Whole blood, etc."
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-700">Test performed</label>
              <input
                type="text"
                value={testPerformed}
                onChange={(e) => setTestPerformed(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">Methodology</label>
                <input
                  type="text"
                  value={methodology}
                  onChange={(e) => setMethodology(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">Provider name</label>
                <input
                  type="text"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-700">Report published by</label>
              <input
                type="text"
                value={reportPublishedBy}
                onChange={(e) => setReportPublishedBy(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-slate-700">Comments</label>
              <textarea
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                rows={3}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
        </section>

        {/* Right: blood test results */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Blood test results</h2>
          <p className="mt-1 text-xs text-slate-600">
            Enter fold values for the unified marker set. Reference ranges are configured on marker definitions.
          </p>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="bg-brand px-4 py-2.5 text-sm font-semibold text-white">Unified marker panel</div>
            <div className="border-t border-slate-200 bg-white">
              <table className="min-w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Biomarker</th>
                    <th className="px-3 py-2 font-semibold">Fold</th>
                    <th className="px-3 py-2 font-semibold">Reference range</th>
                  </tr>
                </thead>
                <tbody>
                  {unifiedMarkers.length === 0 ? (
                    <tr className="border-t border-slate-100">
                      <td className="px-3 py-3 text-[12px] text-slate-500" colSpan={3}>
                        No marker mappings available yet. Configure marker mappings in admin settings.
                      </td>
                    </tr>
                  ) : (
                    unifiedMarkers
                      .filter((r) => r.marker.name !== RATIO_MARKER_NAME)
                      .map((row) => (
                        <tr key={row.markerId} className="border-t border-slate-100">
                          <td className="px-3 py-2 align-top text-[13px] font-medium text-slate-900">
                            {row.marker.name}
                          </td>
                          <td className="px-3 py-1.5 align-top">
                            <input
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              value={foldValues[keyForValue(row.reportFormId, row.markerId)] ?? ""}
                              onChange={(e) => handleChangeFold(row.reportFormId, row.markerId, e.target.value)}
                              className="mt-0.5 block w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-900"
                            />
                          </td>
                          <td className="px-3 py-2 align-top text-[11px] text-slate-600">
                            {row.marker.reference_range || "—"}
                          </td>
                        </tr>
                      ))
                  )}
                  {ratioMarker && !unifiedMarkers.some((r) => r.markerId === ratioMarker.id) && (
                    <tr className="border-t border-slate-100 bg-slate-50/50">
                      <td className="px-3 py-2 align-top text-[13px] font-medium text-slate-900">
                        {RATIO_MARKER_NAME}
                      </td>
                      <td className="px-3 py-1.5 align-top">
                        <input
                          type="number"
                          step="0.1"
                          inputMode="decimal"
                          value={foldValues[keyForValue(defaultReportFormId, ratioMarker.id)] ?? ""}
                          onChange={(e) =>
                            handleChangeFold(defaultReportFormId, ratioMarker.id, e.target.value)
                          }
                          disabled={!defaultReportFormId}
                          className="mt-0.5 block w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-900"
                        />
                      </td>
                      <td className="px-3 py-2 align-top text-[11px] text-slate-600">
                        {ratioMarker.reference_range || "0.1 - 1.2"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label className="block text-sm font-semibold text-slate-800">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              placeholder="Overall notes or interpretation."
            />
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
        {saveError && <p className="text-xs text-red-600">{saveError}</p>}
        {saveSuccess && <p className="text-xs text-green-600">{saveSuccess}</p>}
        <button
          type="button"
          onClick={handlePrintForm}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Print form
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save entry"}
        </button>
      </div>
    </form>
  );
}

