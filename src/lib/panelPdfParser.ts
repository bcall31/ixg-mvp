/**
 * Panel PDF parsing for iXG CoreSignal (CSP) reports and legacy TAI-style layouts.
 *
 * CSP PDFs (e.g. individual_only / individual_plus_provider / provider_only) share one
 * template: HudsonAlpha letterhead, fixed methodology line, page-1 summary table
 * (`Gene/Biomarker Fold Changes Category Reportable Range`), then narrative + references.
 * Variable content is limited to the patient header block (name, sex, sample id/type, DOB,
 * distribution, email, accessioned date, ordering location, report released date,
 * ordering provider, report released by), each gene’s fold value, and the reportable range
 * text on each table row. Folds are read only from that summary table so later pages
 * cannot corrupt extraction.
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

/** Page-1 summary table header (fixed wording in CSP PDFs). */
const CSP_RESULTS_TABLE_HEADER =
  /Gene\/Biomarker\s+Fold\s+Changes\s+Category\s+Reportable\s+Range/i;

/** Panel title block (may include a line break before “TM”). */
const CSP_PANEL_TITLE = /iXG\s+CoreSignal[\s\S]{0,160}?\(CSP\)\s*Panel/i;

/** One summary row: HGNC symbol, fold, then category text (first number is always fold). */
const CSP_GENE_ROW = /^([A-Z][A-Z0-9]{1,15})\s+([-+]?\d+(?:\.\d+)?)\s+/;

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

/**
 * CSP summary table column 1 is HGNC; DB `markers.name` may use common aliases.
 * @see supabase/migrations/015_seed_marker_reference_ranges_2026_04.sql (gene_symbol rows)
 */
const CSP_TABLE_GENE_FOR_MARKER_TOKEN: Readonly<Record<string, string>> = {
  COX2: "PTGS2",
  IL8: "CXCL8",
  MCP1: "CCL2",
  IL1RA: "IL1RN",
};

/** Map HGNC / alias tokens from the PDF to the configured `markers.name` row. */
function buildMarkerLookupForFoldExtraction(markerNames: string[]): Map<string, string> {
  const byGeneToken = new Map<string, string>();
  for (const n of markerNames) {
    const t = pdfMarkerMatchToken(n);
    if (!t) continue;
    const tableGene = CSP_TABLE_GENE_FOR_MARKER_TOKEN[t] ?? t;
    byGeneToken.set(tableGene, n);
    if (tableGene !== t) {
      byGeneToken.set(t, n);
    }
  }
  return byGeneToken;
}

function parseFlexibleDate(raw: string): string | null {
  const t = raw.trim().replace(/\s*\/\s*/g, "/");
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

function isIxgCspReport(text: string): boolean {
  return CSP_PANEL_TITLE.test(text) && CSP_RESULTS_TABLE_HEADER.test(text);
}

/** CSP compact header lines (same labels across distribution variants). */
function parseCspStyleHeaders(text: string): Partial<ParsedPanelPdf> {
  const out: Partial<ParsedPanelPdf> = {};
  if (!isIxgCspReport(text)) return out;

  const block = text.match(
    /Patient Name \(Sex\):\s*([^(]+?)\s*\(([MF])\)\s+Sample ID \(Sample Type\):\s*(\S+)\s*\(([^)]+)\)/i
  );
  if (block) {
    out.individualName = collapseWs(block[1]) || null;
    out.sex = block[2]?.toUpperCase() || null;
    out.accessionNumber = block[3]?.trim() || null;
    out.sampleType = collapseWs(block[4]) || null;
  }

  const dobM = text.match(/Date of Birth:\s*([\d\s/]+)\s+Distribution:\s*(.+?)(?=\n|$)/im);
  if (dobM) {
    const dob = parseFlexibleDate(dobM[1] ?? "");
    if (dob) out.dob = dob;
    out.distributionType = collapseWs(dobM[2] ?? "") || null;
  }

  const emailM = text.match(
    /Patient Email:\s*(\S+@\S+)\s+Sample Accessioned Date:\s*([\d\s/]+)/im
  );
  if (emailM) {
    const em = emailM[1]?.trim().toLowerCase();
    if (em) out.email = em;
    const acc = parseFlexibleDate(emailM[2] ?? "");
    if (acc) out.accessionDate = acc;
  }

  const releasedM = text.match(/Report Released Date:\s*([\d\s/]+)/im);
  if (releasedM) {
    const rd = parseFlexibleDate(releasedM[1] ?? "");
    if (rd) out.reportDate = rd;
  }

  const provM = text.match(
    /Ordering Provider:\s*(.+?)\s+Report Released by:\s*(.+?)(?:\n|$)/im
  );
  if (provM) {
    out.providerName = collapseWs(provM[1]) || null;
    out.reportPublishedBy = collapseWs(provM[2]) || null;
  }

  const labM = text.match(
    /Laboratory Results\s*\|\s*Methodology\s*:\s*(.+?)(?:\n|$)/im
  );
  if (labM) {
    out.methodology = collapseWs(labM[1]) || null;
  }

  const panelM = text.match(CSP_PANEL_TITLE);
  if (panelM) {
    out.testPerformed = collapseWs(panelM[0]) || null;
  }

  return out;
}

function scanCspSummaryTableRows(text: string): { gene: string; fold: number }[] {
  const rows: { gene: string; fold: number }[] = [];
  const lines = text.replace(/\r/g, "\n").split("\n");
  let afterHeader = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (CSP_RESULTS_TABLE_HEADER.test(line)) {
      afterHeader = true;
      continue;
    }
    if (!afterHeader) continue;
    const m = line.match(CSP_GENE_ROW);
    if (!m) break;
    const fold = Number(m[2]);
    if (!Number.isFinite(fold)) continue;
    rows.push({ gene: m[1], fold });
  }
  return rows;
}

function extractFoldsCspSummaryTable(
  text: string,
  markerNames: string[]
): Record<string, number> {
  const foldByMarkerName: Record<string, number> = {};
  const byGeneToken = buildMarkerLookupForFoldExtraction(markerNames);
  for (const { gene, fold } of scanCspSummaryTableRows(text)) {
    const dbName = byGeneToken.get(pdfMarkerMatchToken(gene));
    if (!dbName || foldByMarkerName[dbName] !== undefined) continue;
    foldByMarkerName[dbName] = fold;
  }
  return foldByMarkerName;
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
  const byGeneToken = buildMarkerLookupForFoldExtraction(markerNames);

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i].trim();
    if (!line || line.length > 80) continue;
    const token = pdfMarkerMatchToken(line);
    if (!token || line.includes(":")) continue;
    const dbName = byGeneToken.get(token);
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

function extractFoldNearMarkerWithCspAliases(
  line: string,
  markerName: string
): number | null {
  const direct = extractFoldNearMarker(line, markerName);
  if (direct !== null) return direct;
  const t = pdfMarkerMatchToken(markerName);
  const hgnc = t ? CSP_TABLE_GENE_FOR_MARKER_TOKEN[t] : undefined;
  if (hgnc && hgnc !== t) {
    return extractFoldNearMarker(line, hgnc);
  }
  return null;
}

function extractFoldsSameLine(lines: string[], markerNames: string[]): Record<string, number> {
  const foldByMarkerName: Record<string, number> = {};
  const sortedMarkers = [...markerNames].sort((a, b) => b.length - a.length);
  for (const line of lines) {
    for (const name of sortedMarkers) {
      if (foldByMarkerName[name] !== undefined) continue;
      const fold = extractFoldNearMarkerWithCspAliases(line, name);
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

  const cspReport = isIxgCspReport(text);
  let foldByMarkerName: Record<string, number>;
  let cspTableRowCount = 0;

  if (cspReport) {
    const tableRows = scanCspSummaryTableRows(text);
    cspTableRowCount = tableRows.length;
    foldByMarkerName = extractFoldsCspSummaryTable(text, markerNames);
    const matched = Object.keys(foldByMarkerName).length;
    if (tableRows.length > 0 && markerNames.length > 0 && matched < tableRows.length) {
      warnings.push(
        `Summary table lists ${tableRows.length} biomarkers; ${matched} matched your configured marker names.`
      );
    }
    if (markerNames.length > 0 && tableRows.length > 0 && matched === 0) {
      warnings.push(
        "CSP summary table was read but no rows matched configured marker names (check names vs HGNC symbols)."
      );
    }
  } else {
    const stacked = extractFoldsStackedLayout(lines, markerNames);
    const sameLine = extractFoldsSameLine(lines, markerNames);
    foldByMarkerName = { ...sameLine, ...stacked };
  }

  applyDerivedLdhaLdhbRatio(markerNames, foldByMarkerName);

  if (markerNames.length > 0 && Object.keys(foldByMarkerName).length === 0) {
    if (!cspReport) {
      warnings.push(
        "No biomarker fold values matched. Check PDF layout or marker names in admin."
      );
    } else if (cspTableRowCount === 0) {
      warnings.push(
        "No biomarker fold values matched the CSP summary table (table not found or unreadable)."
      );
    }
    /* else: rows were present but none matched marker names — already warned above. */
  }

  const csp = parseCspStyleHeaders(text);
  const tai = parseTaiStyleHeaders(text);

  const individualName =
    csp.individualName ??
    tai.individualName ??
    firstLabelValue(text, [
      "Patient name",
      "Individual name",
      "Patient",
      "Name",
      "Subject name",
    ]) ??
    null;

  const email = csp.email ?? extractEmail(text);

  const accessionNumber =
    csp.accessionNumber ??
    tai.accessionNumber ??
    firstLabelValue(text, [
      "Accession number",
      "Accession #",
      "Accession",
      "Specimen ID",
      "Sample ID",
    ]) ??
    null;

  const dobRaw =
    csp.dob == null && tai.dob == null
      ? firstLabelValue(text, ["Date of birth", "DOB", "Birth date", "D.O.B."])
      : null;
  const dob = csp.dob ?? tai.dob ?? (dobRaw ? parseFlexibleDate(dobRaw) : null);

  const sexRaw =
    csp.sex == null && tai.sex == null
      ? firstLabelValue(text, ["Sex", "Gender"])
      : null;
  const sex =
    csp.sex ??
    tai.sex ??
    (sexRaw ? (collapseWs(sexRaw).split(/\s+/)[0] ?? null) : null);

  const accessionDateRaw =
    csp.accessionDate == null && tai.accessionDate == null
      ? firstLabelValue(text, [
          "Accession date",
          "Accessioned date",
          "Collection date",
          "Blood collection date",
          "Date collected",
          "Sample accessioned date",
        ])
      : null;
  const accessionDate =
    csp.accessionDate ??
    tai.accessionDate ??
    (accessionDateRaw ? parseFlexibleDate(accessionDateRaw) : null);

  const reportDateRaw =
    csp.reportDate == null && tai.reportDate == null
      ? firstLabelValue(text, [
          "Report date",
          "Date reported",
          "Date of report",
          "Report released date",
        ])
      : null;
  const reportDate =
    csp.reportDate ??
    tai.reportDate ??
    (reportDateRaw ? parseFlexibleDate(reportDateRaw) : null);

  const sampleType =
    csp.sampleType ??
    tai.sampleType ??
    firstLabelValue(text, ["Sample type", "Specimen type", "Matrix"]) ??
    null;

  const testPerformed =
    csp.testPerformed ??
    (firstLabelValue(text, ["Test performed", "Test name", "Panel", "Assay"]) || null);
  const methodology =
    csp.methodology ??
    (firstLabelValue(text, ["Methodology", "Method"]) || null);

  const providerName =
    csp.providerName ??
    tai.providerName ??
    firstLabelValue(text, ["Ordering provider", "Provider name", "Physician", "Clinic"]) ??
    null;

  const reportPublishedBy =
    csp.reportPublishedBy ??
    tai.reportPublishedBy ??
    firstLabelValue(text, ["Report published by", "Laboratory", "Lab name"]) ??
    null;

  const comments = firstLabelValue(text, ["Comments", "Clinical notes", "Notes"], true) || null;

  const distributionType =
    csp.distributionType ??
    firstLabelValue(text, ["Distribution", "Distribution type", "Report distribution"]) ??
    null;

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
