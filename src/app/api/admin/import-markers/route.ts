import { NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";
import { getAppUser } from "@/lib/data";
import { parseMarkerCsv } from "@/lib/marker-csv";
import { createClient } from "@/lib/supabase/server";

interface ImportRequestBody {
  apply?: boolean;
}

export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: ImportRequestBody = {};
  try {
    body = await request.json();
  } catch {
    // ignore, default apply=false
  }
  const apply = Boolean(body.apply);

  // 1) Read marker reference CSV from docs
  const csvPath = path.join(process.cwd(), "supabase", "scripts", "ixg_markers_reference.csv");
  const raw = await fs.readFile(csvPath, "utf8");
  const csvMarkers = parseMarkerCsv(raw);

  const supabase = await createClient();

  // 2) Load existing markers
  const { data: existingMarkers } = await supabase
    .from("markers")
    .select("id, name");
  const existingByName = new Map(
    (existingMarkers ?? []).map((m) => [m.name, m.id as string]),
  );

  const markersToCreate = csvMarkers.filter((row) => !existingByName.has(row.marker));

  if (!apply) {
    return NextResponse.json({
      markersToCreate: markersToCreate.map((m) => ({
        name: m.marker,
        description: m.description || m.full_name || null,
      })),
      totalExisting: existingByName.size,
    });
  }

  const RATIO_MARKER_NAME = "LDHA : LDHB Ratio";
  const RATIO_REFERENCE_RANGE = "0.1 - 1.2";
  const DEFAULT_REFERENCE_RANGE = "0.0 - 1.4 K/CUMM";

  // 3) Create missing markers
  if (markersToCreate.length > 0) {
    const { error: insertError } = await supabase
      .from("markers")
      .insert(
        markersToCreate.map((row) => ({
          name: row.marker,
          description: row.description || row.full_name || null,
          reference_range:
            row.marker === RATIO_MARKER_NAME ? RATIO_REFERENCE_RANGE : DEFAULT_REFERENCE_RANGE,
        })),
      );
    if (insertError) {
      return NextResponse.json(
        { error: insertError.message },
        { status: 500 },
      );
    }
  }

  // 4) Apply form assignments from CSV panel_ids (1=APX, 2=TAI, 3=WLR)
  const { data: allMarkers } = await supabase
    .from("markers")
    .select("id, name");
  const markerIdByName = new Map<string, string>(
    (allMarkers ?? []).map((m) => [m.name as string, m.id as string]),
  );

  const { data: forms } = await supabase
    .from("report_forms")
    .select("id, type");
  const formIdByType = new Map<number, string>();
  for (const f of forms ?? []) {
    formIdByType.set(f.type as number, f.id as string);
  }

  const { data: existingMappings } = await supabase
    .from("marker_map")
    .select("report_form_id, marker_id");
  const hasMapping = new Set<string>();
  for (const row of existingMappings ?? []) {
    hasMapping.add(`${row.report_form_id}:${row.marker_id}`);
  }

  const { data: sortRows } = await supabase
    .from("marker_map")
    .select("report_form_id, sort_order");
  const maxSortByForm = new Map<string, number>();
  for (const row of sortRows ?? []) {
    const fid = row.report_form_id as string;
    const current = maxSortByForm.get(fid) ?? -1;
    if (typeof row.sort_order === "number" && row.sort_order > current) {
      maxSortByForm.set(fid, row.sort_order);
    }
  }

  type Pending = { report_form_id: string; marker_id: string; sort_order: number };
  const pending: Pending[] = [];
  for (const row of csvMarkers) {
    const markerId = markerIdByName.get(row.marker);
    if (!markerId) continue;
    for (const formType of row.panel_ids) {
      const formId = formIdByType.get(formType);
      if (!formId) continue;
      const key = `${formId}:${markerId}`;
      if (hasMapping.has(key)) continue;
      const nextSort = (maxSortByForm.get(formId) ?? -1) + 1;
      maxSortByForm.set(formId, nextSort);
      hasMapping.add(key);
      pending.push({ report_form_id: formId, marker_id: markerId, sort_order: nextSort });
    }
  }

  if (pending.length > 0) {
    const { error: mapError } = await supabase.from("marker_map").insert(pending);
    if (mapError) {
      return NextResponse.json({ error: mapError.message }, { status: 500 });
    }
  }

  return NextResponse.json({
    createdMarkers: markersToCreate.map((m) => m.marker),
    appliedAssignments: pending.length,
  });
}

