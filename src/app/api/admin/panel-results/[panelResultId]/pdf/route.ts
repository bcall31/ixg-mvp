import { NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

const PANEL_TYPES: Record<number, string> = { 1: "APX", 2: "TAI", 3: "WLR" };

function formTypeLabel(type: number) {
  return PANEL_TYPES[type] ?? `Type ${type}`;
}

function fmtDate(s: string | null | undefined) {
  if (!s) return "—";
  try {
    return new Date(s).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return s;
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ panelResultId: string }> }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { panelResultId } = await context.params;
  if (!panelResultId) {
    return NextResponse.json({ error: "Missing panel id" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: panel, error: pErr } = await admin
      .from("panel_results")
      .select("*")
      .eq("id", panelResultId)
      .maybeSingle();

    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });
    if (!panel) return NextResponse.json({ error: "Panel not found" }, { status: 404 });

    const { data: prmRows } = await admin
      .from("panel_result_markers")
      .select("report_form_id, marker_id, fold_value")
      .eq("panel_result_id", panelResultId);

    const formIds = Array.from(new Set((prmRows ?? []).map((r) => r.report_form_id)));
    const markerIds = Array.from(new Set((prmRows ?? []).map((r) => r.marker_id)));

    const { data: forms } =
      formIds.length > 0
        ? await admin.from("report_forms").select("id, name, type").in("id", formIds)
        : { data: [] as { id: string; name: string; type: number }[] };

    const { data: markers } =
      markerIds.length > 0
        ? await admin.from("markers").select("id, name, reference_range").in("id", markerIds)
        : { data: [] as { id: string; name: string; reference_range: string | null }[] };

    const formById = new Map((forms ?? []).map((f) => [f.id, f]));
    const markerById = new Map((markers ?? []).map((m) => [m.id, m]));

    let individual_name = "—";
    let partner_name = "—";
    if (panel.user_id) {
      const { data: prof } = await admin
        .from("profiles")
        .select("full_name, partner_id")
        .eq("id", panel.user_id)
        .maybeSingle();
      individual_name = prof?.full_name?.trim() || "—";
      if (prof?.partner_id) {
        const { data: part } = await admin
          .from("partners")
          .select("name")
          .eq("id", prof.partner_id)
          .maybeSingle();
        partner_name = part?.name?.trim() || "—";
      }
    }

    const tableRows = (prmRows ?? [])
      .map((r) => {
        const f = formById.get(r.report_form_id);
        const m = markerById.get(r.marker_id);
        return {
          panel: f ? `${f.name} (${formTypeLabel(f.type)})` : "—",
          marker: m?.name ?? "—",
          ref: m?.reference_range ?? "—",
          fold:
            r.fold_value != null && Number.isFinite(Number(r.fold_value)) ? String(r.fold_value) : "—",
        };
      })
      .sort((a, b) => {
        const c = a.panel.localeCompare(b.panel);
        return c !== 0 ? c : a.marker.localeCompare(b.marker);
      });

    const doc = new jsPDF({ unit: "pt", format: "letter" });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 48;
    let y = margin;

    doc.setFontSize(16);
    doc.text("Panel report export", margin, y);
    y += 28;

    doc.setFontSize(10);
    const metaLines = [
      `Individual: ${individual_name}`,
      `Partner: ${partner_name}`,
      `Report date: ${fmtDate(panel.report_date)}`,
      `Accession: ${panel.accession_number?.trim() || "—"}`,
      `Sample type: ${panel.sample_type?.trim() || "—"}`,
      `Test performed: ${panel.test_performed?.trim() || "—"}`,
      `Provider: ${panel.provider_name?.trim() || "—"}`,
      `Created: ${fmtDate(panel.created_at)}`,
      `Panel result ID: ${panelResultId}`,
    ];
    for (const line of metaLines) {
      const wrapped = doc.splitTextToSize(line, pageW - margin * 2);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 14 + 4;
    }

    y += 12;
    doc.setFontSize(12);
    doc.text("Markers", margin, y);
    y += 18;
    doc.setFontSize(9);

    const colX = [margin, margin + 130, margin + 300, margin + 420];
    const header = ["Panel", "Biomarker", "Reference", "Fold"];
    doc.setFont("helvetica", "bold");
    doc.text(header[0], colX[0], y);
    doc.text(header[1], colX[1], y);
    doc.text(header[2], colX[2], y);
    doc.text(header[3], colX[3], y);
    doc.setFont("helvetica", "normal");
    y += 16;

    const pageH = doc.internal.pageSize.getHeight();
    const rowH = 14;
    const trunc = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

    for (const row of tableRows) {
      if (y > pageH - margin - 24) {
        doc.addPage();
        y = margin;
      }
      doc.text(trunc(row.panel, 42), colX[0], y);
      doc.text(trunc(row.marker, 48), colX[1], y);
      doc.text(trunc(row.ref, 28), colX[2], y);
      doc.text(row.fold, colX[3], y);
      y += rowH;
    }

    if (panel.comments?.trim()) {
      y += 10;
      if (y > pageH - margin - 60) {
        doc.addPage();
        y = margin;
      }
      doc.setFont("helvetica", "bold");
      doc.text("Comments", margin, y);
      y += 14;
      doc.setFont("helvetica", "normal");
      const cLines = doc.splitTextToSize(panel.comments.trim(), pageW - margin * 2);
      doc.text(cLines, margin, y);
    }

    const buf = doc.output("arraybuffer");
    const filename = `panel-${(panel.accession_number?.trim() || panelResultId.slice(0, 8)).replace(/[^\w.-]+/g, "_")}.pdf`;

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
