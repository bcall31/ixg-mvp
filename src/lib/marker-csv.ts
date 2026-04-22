/**
 * Parser for the marker reference CSV (ixg_markers_reference.csv).
 * Columns: marker, panel_ids, full_name, description, panels_present [, csp_reportable_range]
 * panel_ids: JSON array of report form types, e.g. [1, 3, 2] → 1=APX, 2=TAI, 3=WLR
 */

export type PanelCode = "APX" | "WLR" | "TAI";

/** report_forms.type in DB: 1=APX, 2=TAI, 3=WLR */
export const FORM_TYPE_APX = 1;
export const FORM_TYPE_TAI = 2;
export const FORM_TYPE_WLR = 3;

export type CsvMarkerRow = {
  marker: string;
  full_name: string;
  description: string;
  panels_present: PanelCode[];
  /** Form types (1=APX, 2=TAI, 3=WLR) this marker should be on */
  panel_ids: number[];
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(current);
        current = "";
      } else if (ch === "\n") {
        row.push(current);
        rows.push(row);
        row = [];
        current = "";
      } else if (ch === "\r") {
        // ignore
      } else {
        current += ch;
      }
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current);
    rows.push(row);
  }
  return rows;
}

function parsePanelIds(cell: string, panelsPresent: PanelCode[]): number[] {
  const trimmed = cell.trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        const nums = parsed
          .filter((x): x is number => typeof x === "number")
          .filter((x) => x === 1 || x === 2 || x === 3);
        if (nums.length > 0) return [...new Set(nums)];
      }
    } catch {
      // fall through to panels_present
    }
  }
  // Fallback: derive from panels_present (APX=1, TAI=2, WLR=3)
  const typeByCode: Record<PanelCode, number> = {
    APX: FORM_TYPE_APX,
    TAI: FORM_TYPE_TAI,
    WLR: FORM_TYPE_WLR,
  };
  return [...new Set(panelsPresent.map((p) => typeByCode[p]))];
}

export function parseMarkerCsv(text: string): CsvMarkerRow[] {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idxMarker = header.indexOf("marker");
  const idxPanelIds = header.indexOf("panel_ids");
  const idxFullName = header.indexOf("full_name");
  const idxDescription = header.indexOf("description");
  const idxPanels = header.indexOf("panels_present");

  const result: CsvMarkerRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    const marker = (cells[idxMarker] ?? "").trim();
    if (!marker) continue;
    const fullName = (cells[idxFullName] ?? "").trim();
    const description = (cells[idxDescription] ?? "").trim();
    const panelsRaw = (cells[idxPanels] ?? "")
      .split(";")
      .map((p) => p.trim())
      .filter(Boolean);
    const panels = panelsRaw.filter(
      (p): p is PanelCode => p === "APX" || p === "WLR" || p === "TAI",
    );
    const panelIds = parsePanelIds(
      cells[idxPanelIds] ?? "",
      panels,
    );
    result.push({
      marker,
      full_name: fullName,
      description,
      panels_present: panels,
      panel_ids: panelIds,
    });
  }
  return result;
}
