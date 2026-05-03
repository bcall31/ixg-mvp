/**
 * Heuristic extraction of panel report fields and biomarker fold values from PDF text.
 * Tuned for iXG TAI reports (e.g. docs/v2/0000043.pdf): stacked marker / fold / reference rows
 * and multi-column header lines.
 */

export type ParsedPanelPdf = {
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

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collapseWs(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function normKey(s: string): string {
  return collapseWs(s)
    .toLowerCase()
    .replace(/[–—−]/g, "-")
    .replace(/\s*:\s*/g, ":");
}

/**
 * Normalize marker names so DB labels (e.g. IFN-γ, IL-1β) match PDF gene symbols (IFNG, IL1B).
 */
function pdfMarkerMatchToken(name: string): string {
  let s = name.normalize("NFKD").toUpperCase();
  s = s.replace(/[\u0300-\u036f]/g, "");
  s = s
    .replace(/Β/g, "B")
    .replace(/Α/g, "A")
    .replace(/Γ/g, "G")
    .replace(/β/g, "B")
    .replace(/α/g, "A")
    .replace(/γ/g, "G");
  return s.replace(/[^A-Z0-9]/g, "");
}

function parseFlexibleDate(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const mdy = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (mdy) {
    let y = Number(mdy[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const mo = String(Number(mdy[1])).padStart(2, "0");
    const d = String(Number(mdy[2])).padStart(2, "0");
    return `${y}-${mo}-${d}`;
  }
  return null;
}

function firstLabelValue(
  text: string,
  labels: string[],
  multiLine = false
): string | null {
  const body = multiLine ? text.replace(/\r/g, "\n") : text.replace(/\r/g, "\n");
  for (const label of labels) {
    const re = new RegExp(
      `${escapeRegExp(label)}\\s*[:#]\\s*(.+?)(?=\\n|$)`,
      "i"
    );
    const m = body.match(re);
    if (m?.[1]) {
      const v = collapseWs(m[1]);
      if (v) return v;
    }
  }
  return null;
}

function extractEmail(text: string): string | null {
  const m = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  return m ? m[0].toLowerCase() : null;
}

/**
 * iXG TAI report header — multiple labels on one line (see docs/v2/0000043.pdf).
 */
function parseTaiStyleHeaders(text: string): Partial<ParsedPanelPdf> {
  const out: Partial<ParsedPanelPdf> = {};
  if (!/Patient Name:\s*.+\s+Accession #:/i.test(text) && !/TRAUMA-AUTOIMMUNE\s+INDICATOR/i.test(text)) {
    return out;
  }

  const m1 = text.match(
    /Patient Name:\s*(.+?)\s+Accession #:\s*(\S+?)\s+Blood Collection Date:\s*([\d/]+)/i
  );
  if (m1) {
    out.individualName = collapseWs(m1[1]) || null;
    out.accessionNumber = m1[2]?.trim() || null;
    const col = parseFlexibleDate(m1[3] ?? "");
    if (col) out.accessionDate = col;
  }

  const m2 = text.match(
    /DOB:\s*([\d/]+)\s+Sex:\s*(\S+)\s+Accessioned Date:\s*([\d/]+)/i
  );
  if (m2) {
    const dob = parseFlexibleDate(m2[1] ?? "");
    if (dob) out.dob = dob;
    out.sex = collapseWs(m2[2]).split(/\s+/)[0] || null;
    const acc2 = parseFlexibleDate(m2[3] ?? "");
    if (acc2 && !out.accessionDate) out.accessionDate = acc2;
  }

  const m3 = text.match(/Sample Type:\s*(.+?)\s+Report Date:\s*([\d/]+)/i);
  if (m3) {
    out.sampleType = collapseWs(m3[1]) || null;
    const rd = parseFlexibleDate(m3[2] ?? "");
    if (rd) out.reportDate = rd;
  }

  const m4 = text.match(
    /Ordering Provider['\u2019]s Name:\s*(.+?)\s+Report published by:\s*(.+?)(?:\n|$)/im
  );
  if (m4) {
    out.providerName = collapseWs(m4[1]) || null;
    out.reportPublishedBy = collapseWs(m4[2]) || null;
  }

  return out;
}

const NUM_LINE = /^[-+]?\d+(?:\.\d+)?$/;

/**
 * Stacked layout: marker name line, then fold line, then "X to Y" reference (TAI PDF).
 */
function extractFoldsStackedLayout(lines: string[], markerNames: string[]): Record<string, number> {
  const foldByMarkerName: Record<string, number> = {};
  const byToken = new Map<string, string>();
  for (const n of markerNames) {
    byToken.set(pdfMarkerMatchToken(n), n);
  }

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i].trim();
    if (!line || line.length > 80) continue;
    const token = pdfMarkerMatchToken(line);
    if (!token || line.includes(":")) continue;
    const dbName = byToken.get(token);
    if (!dbName || foldByMarkerName[dbName] !== undefined) continue;

    const next = lines[i + 1]?.trim() ?? "";
    if (!NUM_LINE.test(next)) continue;

    const fold = Number(next);
    if (!Number.isFinite(fold)) continue;
    foldByMarkerName[dbName] = fold;
  }

  return foldByMarkerName;
}

/**
 * Same-line marker + fold (other lab layouts).
 */
function extractFoldNearMarker(line: string, markerName: string): number | null {
  const idx = normKey(line).indexOf(normKey(markerName));
  if (idx < 0) return null;
  const after = line.slice(idx + markerName.length);
  const num =
    after.match(/([-+]?\d+(?:\.\d+)?)\s*(?:fold|x|×)?\b/i) ||
    after.match(/\b([-+]?\d+(?:\.\d+)?)\b/);
  if (!num?.[1]) return null;
  const v = Number(num[1]);
  return Number.isFinite(v) ? v : null;
}

function extractFoldsSameLine(lines: string[], markerNames: string[]): Record<string, number> {
  const foldByMarkerName: Record<string, number> = {};
  const sortedMarkers = [...markerNames].sort((a, b) => b.length - a.length);
  for (const line of lines) {
    for (const name of sortedMarkers) {
      if (foldByMarkerName[name] !== undefined) continue;
      const fold = extractFoldNearMarker(line, name);
      if (fold !== null) {
        foldByMarkerName[name] = fold;
        break;
      }
    }
  }
  return foldByMarkerName;
}

/** If LDHA and LDHB folds exist, fill "LDHA : LDHB Ratio" when that marker is configured. */
function applyDerivedLdhaLdhbRatio(markerNames: string[], folds: Record<string, number>): void {
  const ratioName = markerNames.find((n) => /LDHA.*LDHB.*Ratio/i.test(n));
  if (!ratioName || folds[ratioName] !== undefined) return;

  let ldha: number | undefined;
  let ldhb: number | undefined;
  for (const n of markerNames) {
    if (pdfMarkerMatchToken(n) === "LDHA" && folds[n] !== undefined) ldha = folds[n];
    if (pdfMarkerMatchToken(n) === "LDHB" && folds[n] !== undefined) ldhb = folds[n];
  }
  if (ldha === undefined || ldhb === undefined || ldhb === 0) return;
  folds[ratioName] = Math.round((ldha / ldhb) * 1000) / 1000;
}

export function parsePanelPdfText(rawText: string, markerNames: string[]): ParsedPanelPdf {
  const warnings: string[] = [];
  const text = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  let foldByMarkerName = extractFoldsStackedLayout(lines, markerNames);
  if (Object.keys(foldByMarkerName).length === 0) {
    foldByMarkerName = extractFoldsSameLine(lines, markerNames);
  }

  applyDerivedLdhaLdhbRatio(markerNames, foldByMarkerName);

  if (markerNames.length > 0 && Object.keys(foldByMarkerName).length === 0) {
    warnings.push(
      "No biomarker fold values matched. Check PDF layout or marker names in admin."
    );
  }

  const tai = parseTaiStyleHeaders(text);

  const individualName =
    tai.individualName ??
    firstLabelValue(text, [
      "Patient name",
      "Individual name",
      "Patient",
      "Name",
      "Subject name",
    ]) ??
    null;

  const email = extractEmail(text);

  const accessionNumber =
    tai.accessionNumber ??
    firstLabelValue(text, [
      "Accession number",
      "Accession #",
      "Accession",
      "Specimen ID",
    ]) ??
    null;

  const dobRaw =
    tai.dob == null
      ? firstLabelValue(text, ["Date of birth", "DOB", "Birth date", "D.O.B."])
      : null;
  const dob = tai.dob ?? (dobRaw ? parseFlexibleDate(dobRaw) : null);

  const sexRaw =
    tai.sex == null ? firstLabelValue(text, ["Sex", "Gender"]) : null;
  const sex = tai.sex ?? (sexRaw ? (collapseWs(sexRaw).split(/\s+/)[0] ?? null) : null);

  const accessionDateRaw =
    tai.accessionDate == null
      ? firstLabelValue(text, [
          "Accession date",
          "Accessioned date",
          "Collection date",
          "Blood collection date",
          "Date collected",
        ])
      : null;
  const accessionDate =
    tai.accessionDate ?? (accessionDateRaw ? parseFlexibleDate(accessionDateRaw) : null);

  const reportDateRaw =
    tai.reportDate == null
      ? firstLabelValue(text, ["Report date", "Date reported", "Date of report"])
      : null;
  const reportDate = tai.reportDate ?? (reportDateRaw ? parseFlexibleDate(reportDateRaw) : null);

  const sampleType =
    tai.sampleType ?? firstLabelValue(text, ["Sample type", "Specimen type", "Matrix"]) ?? null;

  const testPerformed =
    firstLabelValue(text, ["Test performed", "Test name", "Panel", "Assay"]) || null;
  const methodology = firstLabelValue(text, ["Methodology", "Method"]) || null;

  const providerName =
    tai.providerName ??
    firstLabelValue(text, ["Ordering provider", "Provider name", "Physician", "Clinic"]) ??
    null;

  const reportPublishedBy =
    tai.reportPublishedBy ??
    firstLabelValue(text, ["Report published by", "Laboratory", "Lab name"]) ??
    null;

  const comments = firstLabelValue(text, ["Comments", "Clinical notes", "Notes"], true) || null;

  const distributionType =
    firstLabelValue(text, ["Distribution", "Distribution type", "Report distribution"]) ?? null;

  return {
    individualName,
    email,
    accessionNumber,
    dob,
    sex,
    accessionDate,
    reportDate,
    sampleType,
    testPerformed,
    methodology,
    providerName,
    reportPublishedBy,
    comments,
    distributionType,
    foldByMarkerName,
    warnings,
  };
}
