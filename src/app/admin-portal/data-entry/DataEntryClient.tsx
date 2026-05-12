"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Spinner } from "@/components/Spinner";
import {
  DEFAULT_DISTRIBUTION_MODE,
  DISTRIBUTION_MODE_LABELS,
  DISTRIBUTION_MODES,
  distributionModeFromReportLabel,
  type DistributionMode,
} from "@/lib/distributionMode";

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

type PartnerOption = { id: string; name: string };

type ParsedPanelPayload = {
  individualName: string | null;
  email: string | null;
  accessionNumber: string | null;
  dob: string | null;
  sex: string | null;
  accessionDate: string | null;
  reportDate: string | null;
  sampleType: string | null;
  testPerformed: string | null;
  methodology: string | null;
  providerName: string | null;
  reportPublishedBy: string | null;
  comments: string | null;
  distributionType: string | null;
  foldByMarkerName: Record<string, number>;
  warnings: string[];
};

interface DataEntryClientProps {
  /** Set `IXG_DEFAULT_PARTNER_ID` in `.env.local` to enable Individual only mode. */
  ixgPartnerId: string | null;
  partners: PartnerOption[];
  markers: MarkerRow[];
  mappings: MappingRow[];
}

export function DataEntryClient({
  ixgPartnerId,
  partners,
  markers,
  mappings,
}: DataEntryClientProps) {

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.scrollTo(0, 0);
    const prev = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = prev;
    };
  }, []);

  const [individualName, setIndividualName] = useState("");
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

  const [partnerId, setPartnerId] = useState("");
  const [distributionMode, setDistributionMode] = useState<DistributionMode>(
    DEFAULT_DISTRIBUTION_MODE,
  );
  const prevDistributionMode = useRef<DistributionMode>(DEFAULT_DISTRIBUTION_MODE);

  useEffect(() => {
    if (distributionMode === "individual_only" && !ixgPartnerId) {
      setDistributionMode(DEFAULT_DISTRIBUTION_MODE);
      return;
    }
    if (distributionMode === "individual_only" && ixgPartnerId) {
      setPartnerId(ixgPartnerId);
    } else if (prevDistributionMode.current === "individual_only") {
      setPartnerId("");
    }
    prevDistributionMode.current = distributionMode;
  }, [distributionMode, ixgPartnerId]);
  const [foldValues, setFoldValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pendingReload, setPendingReload] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [pdfParsed, setPdfParsed] = useState(false);
  const [parseBusy, setParseBusy] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);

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

  /** All Individual & sample fields except Comments; partner is validated separately. */
  function validateRequiredSampleFields(): boolean {
    const checks: [string, string][] = [
      ["Individual name", individualName.trim()],
      ["Email", email.trim()],
      ["Accession number", accessionNumber.trim()],
      ["Sex", sex.trim()],
      ["Date of birth", dob.trim()],
      ["Accession date", accessionDate.trim()],
      ["Report date", reportDate.trim()],
      ["Sample type", sampleType.trim()],
      ["Test performed", testPerformed.trim()],
      ["Methodology", methodology.trim()],
      ["Provider name", providerName.trim()],
      ["Report published by", reportPublishedBy.trim()],
    ];
    for (const [label, value] of checks) {
      if (!value) {
        setSaveError(`${label} is required.`);
        return false;
      }
    }
    if (!partnerId) {
      setSaveError("Select a provider organization.");
      return false;
    }
    return true;
  }

  function handleChangeFold(reportFormId: string, markerId: string, value: string) {
    const key = keyForValue(reportFormId, markerId);
    setFoldValues((prev) => ({ ...prev, [key]: value }));
  }

  /** Manual entry: existing individual under selected provider. */
  async function verifyUserMatch(): Promise<string | null> {
    const nameTrim = individualName.trim();
    const emailTrim = email.trim();
    if (!partnerId) {
      setSaveError("Select a provider organization.");
      return null;
    }
    if (!nameTrim || !emailTrim) {
      setSaveError("Name and email are required and must match an existing individual under this provider.");
      return null;
    }
    const res = await fetch("/api/admin/verify-data-entry-user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nameTrim, email: emailTrim, partner_id: partnerId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.valid) {
      setSaveError(data.error ?? "Name and email must match an existing individual under this provider.");
      return null;
    }
    return data.user_id ?? null;
  }

  /** After PDF parse: resolve existing individual or create via invite email. */
  async function resolveUserForPanelSave(): Promise<string | null> {
    const nameTrim = individualName.trim();
    const emailTrim = email.trim();
    if (!partnerId) {
      setSaveError("Select a provider organization.");
      return null;
    }
    if (!nameTrim || !emailTrim) {
      setSaveError("Name and email are required (from the PDF or typed in).");
      return null;
    }
    const res = await fetch("/api/admin/resolve-panel-individual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        partner_id: partnerId,
        name: nameTrim,
        email: emailTrim,
        allow_create: true,
        distribution_mode: distributionMode,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      setSaveError(typeof data.error === "string" ? data.error : "Could not resolve or create individual.");
      return null;
    }
    return data.user_id ?? null;
  }

  async function handleParsePdf(file: File) {
    setParseError(null);
    setParseWarnings([]);
    setParseBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/parse-panel-pdf", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setParseError(typeof data.error === "string" ? data.error : "Could not parse PDF.");
        return;
      }
      const p = data.parsed as ParsedPanelPayload | undefined;
      if (!p) {
        setParseError("Parser returned no data.");
        return;
      }
      if (p.individualName) setIndividualName(p.individualName);
      if (p.email) setEmail(p.email);
      if (p.accessionNumber) setAccessionNumber(p.accessionNumber);
      if (p.dob) setDob(p.dob);
      if (p.sex) setSex(p.sex);
      if (p.accessionDate) setAccessionDate(p.accessionDate);
      if (p.reportDate) setReportDate(p.reportDate);
      if (p.sampleType) setSampleType(p.sampleType);
      if (p.testPerformed) setTestPerformed(p.testPerformed);
      if (p.methodology) setMethodology(p.methodology);
      if (p.providerName) setProviderName(p.providerName);
      if (p.reportPublishedBy) setReportPublishedBy(p.reportPublishedBy);
      if (p.comments) setComments(p.comments);
      const dm = distributionModeFromReportLabel(p.distributionType);
      if (dm) {
        if (dm === "individual_only" && !ixgPartnerId) {
          setParseWarnings((w) => [
            ...w,
            "PDF indicates Individual only, but IXG_DEFAULT_PARTNER_ID is not set in .env.local; distribution mode was not changed.",
          ]);
        } else {
          setDistributionMode(dm);
        }
      }

      setFoldValues((prev) => {
        const next = { ...prev };
        for (const row of unifiedMarkers) {
          const f = p.foldByMarkerName[row.marker.name];
          if (f !== undefined) {
            next[keyForValue(row.reportFormId, row.markerId)] = String(f);
          }
        }
        if (ratioMarker && defaultReportFormId) {
          const rf = p.foldByMarkerName[ratioMarker.name];
          if (rf !== undefined) {
            next[keyForValue(defaultReportFormId, ratioMarker.id)] = String(rf);
          }
        }
        return next;
      });

      setPdfParsed(true);
      setParseWarnings(Array.isArray(p.warnings) ? p.warnings : []);
    } finally {
      setParseBusy(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);
    if (!validateRequiredSampleFields()) return;
    const userId = pdfParsed ? await resolveUserForPanelSave() : await verifyUserMatch();
    if (!userId) return;

    setSaving(true);
    try {
      const markersPayload: { report_form_id: string; marker_id: string; fold_value: number }[] =
        [];
      for (const row of unifiedMarkers) {
        const key = keyForValue(row.reportFormId, row.markerId);
        const raw = foldValues[key];
        if (!raw) continue;
        const num = Number(raw);
        if (!Number.isFinite(num)) continue;
        markersPayload.push({
          report_form_id: row.reportFormId,
          marker_id: row.markerId,
          fold_value: num,
        });
      }

      const saveRes = await fetch("/api/admin/panel-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          distribution_mode: distributionMode,
          partner_id: partnerId || null,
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
          markers: markersPayload,
        }),
      });

      const saveJson = (await saveRes.json().catch(() => ({}))) as {
        ok?: boolean;
        panel_result_id?: string;
        error?: string;
      };

      if (saveRes.status === 422 && saveJson.panel_result_id) {
        if (saveJson.error) {
          console.warn("[data-entry] unified v2 ingest:", saveJson.error);
        }
        const ingestNote =
          typeof saveJson.error === "string" && saveJson.error
            ? ` Unified v2 ingest reported: ${saveJson.error}; check server logs if lenses do not appear.`
            : " Unified v2 ingest reported a warning; check server logs if lenses do not appear.";
        setSaveSuccess(`Panel saved successfully.${ingestNote} Refreshing the page…`);
        setPendingReload(true);
        setSaving(false);
        window.setTimeout(() => {
          window.location.reload();
        }, 1800);
        return;
      }

      if (!saveRes.ok || !saveJson.ok) {
        throw new Error(
          typeof saveJson.error === "string" ? saveJson.error : "Failed to save panel results.",
        );
      }

      setSaveSuccess(`Panel saved successfully. Refreshing the page…`);
      setPendingReload(true);
      setSaving(false);
      window.setTimeout(() => {
        window.location.reload();
      }, 1800);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save results.");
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
    if (!validateRequiredSampleFields()) return;
    if (!(await verifyUserMatch())) return;

    const lines: string[] = [];
    lines.push("Field,Value");
    lines.push(`${escapeCsv("Individual name")},${escapeCsv(individualName)}`);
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
          Enter individual information and panel marker fold values, or upload a standard lab PDF to pre-fill fields.
          This is an admin-only workspace.
        </p>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Results distribution</h2>
        <p className="text-xs text-slate-600">
          Controls who can see this panel result after it is saved. This applies to the new entry only.
        </p>
        {!ixgPartnerId ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span className="font-medium">Individual only</span> is unavailable until you set{" "}
            <code className="rounded bg-amber-100 px-1">IXG_DEFAULT_PARTNER_ID</code> in{" "}
            <code className="rounded bg-amber-100 px-1">.env.local</code> (UUID of the IXG row in{" "}
            <code className="rounded bg-amber-100 px-1">public.partners</code>; see{" "}
            <code className="rounded bg-amber-100 px-1">supabase/drop-in/env.local.example</code>
            ). Restart the dev server after editing env.
          </p>
        ) : null}
        <fieldset className="space-y-2">
          <legend className="sr-only">Distribution mode</legend>
          {DISTRIBUTION_MODES.map((mode) => (
            <label
              key={mode}
              className={`flex items-start gap-2 rounded-lg border border-transparent px-1 py-1 text-sm text-slate-800 ${
                mode === "individual_only" && !ixgPartnerId
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="distribution_mode"
                className="mt-1"
                disabled={mode === "individual_only" && !ixgPartnerId}
                checked={distributionMode === mode}
                onChange={() => setDistributionMode(mode)}
              />
              <span>{DISTRIBUTION_MODE_LABELS[mode]}</span>
            </label>
          ))}
        </fieldset>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">
          Provider organization <span className="text-red-600">*</span>
        </h2>
        <p className="text-xs text-slate-600">
          {distributionMode === "individual_only" ? (
            <>
              Individual only uses the IXG organization. The individual must already belong to IXG; partner selection
              is fixed for this mode.
            </>
          ) : (
            <>
              Required for every save. The individual must belong to this organization (manual entry), or will be
              created or linked under it when saving after a PDF upload.
            </>
          )}
        </p>
        <select
          required
          value={partnerId}
          onChange={(e) => setPartnerId(e.target.value)}
          disabled={distributionMode === "individual_only"}
          className="mt-1 block w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
        >
          <option value="">Select provider organization…</option>
          {ixgPartnerId && !partners.some((p) => p.id === ixgPartnerId) ? (
            <option value={ixgPartnerId}>IXG organization</option>
          ) : null}
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">Upload PDF</h2>
          {pdfParsed && (
            <button
              type="button"
              onClick={() => {
                setPdfParsed(false);
                setParseWarnings([]);
              }}
              className="text-xs font-medium text-brand hover:underline"
            >
              Clear PDF session (use manual-only save)
            </button>
          )}
        </div>
        <p className="text-xs text-slate-600">
          Upload your standard report PDF. Parsed name, email, dates, and fold values fill the form. Choose the provider
          organization first so existing accounts without an organization can be linked, and new individuals are created
          under the correct organization. If the email is not already registered under that provider, save will create
          the individual and send an invite email to set their password.
        </p>
        {!partnerId ? (
          <p className="text-xs font-medium text-amber-800">
            Select a provider organization above before uploading a PDF.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={parseBusy || !partnerId}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void handleParsePdf(f);
            }}
            className="block text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-200"
          />
          {parseBusy && <Spinner size="sm" />}
        </div>
        {parseError && <p className="text-xs text-red-600">{parseError}</p>}
        {parseWarnings.length > 0 && (
          <ul className="list-inside list-disc text-xs text-amber-800">
            {parseWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Left: individual & sample info */}
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Individual & sample information</h2>
          <p className="text-xs text-slate-500">
            Fields marked with <span className="text-red-600">*</span> are required. Comments are optional.
          </p>
          <div className="space-y-3 text-sm">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">
                  Individual name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={individualName}
                  onChange={(e) => setIndividualName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">
                  Email <span className="text-red-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  placeholder="individual@example.com"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500">
              {pdfParsed
                ? "After a PDF upload, save uses parsed name/email and can create a new individual when needed (same provider)."
                : "Manual save: name and email must match an existing individual under the selected provider."}
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">
                  Accession number <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={accessionNumber}
                  onChange={(e) => setAccessionNumber(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">
                  Sex <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  placeholder="Male / Female / Other"
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">
                  Date of birth <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">
                  Accession date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={accessionDate}
                  onChange={(e) => setAccessionDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">
                  Report date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">
                  Sample type <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={sampleType}
                  onChange={(e) => setSampleType(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                  placeholder="Whole blood, etc."
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-700">
                Test performed <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={testPerformed}
                onChange={(e) => setTestPerformed(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-slate-700">
                  Methodology <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={methodology}
                  onChange={(e) => setMethodology(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700">
                  Provider name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-700">
                Report published by <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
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

      <div className="space-y-3 border-t border-slate-200 pt-4">
        {saveSuccess ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {saveSuccess}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {saveError ? <p className="mr-auto text-xs text-red-600">{saveError}</p> : null}
          <button
            type="button"
            onClick={handlePrintForm}
            disabled={pendingReload}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Print form
          </button>
          <button
            type="submit"
            disabled={saving || pendingReload}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {pendingReload ? "Refreshing…" : saving ? "Saving…" : "Save entry"}
          </button>
        </div>
      </div>
    </form>
  );
}

