import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { parsePanelPdfText } from "@/lib/panelPdfParser";

export const runtime = "nodejs";

/**
 * POST /api/admin/parse-panel-pdf (multipart/form-data, field "file")
 * Extracts text from the PDF and returns parsed demographics + fold map keyed by marker name.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const file = form.get("file");
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "Missing file field." }, { status: 400 });
  }

  const mime = (file as File).type || "";
  if (mime && mime !== "application/pdf" && !mime.includes("pdf")) {
    return NextResponse.json({ error: "File must be a PDF." }, { status: 400 });
  }

  try {
    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "PDF must be 25MB or smaller." }, { status: 400 });
    }

    // Import the parser implementation directly. The package `index.js` runs a debug
    // `readFileSync('./test/data/05-versions-space.pdf')` when `!module.parent`, which is true
    // under the Next/Webpack bundle — that causes ENOENT on upload.
    const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default as (
      b: Buffer
    ) => Promise<{ text?: string }>;
    const result = await pdfParse(buf);
    const text = result.text ?? "";

    const admin = createAdminClient();
    const { data: markers, error: mErr } = await admin.from("markers").select("name");
    if (mErr) {
      return NextResponse.json({ error: mErr.message }, { status: 400 });
    }

    const markerNames = (markers ?? []).map((m) => m.name).filter(Boolean);
    const parsed = parsePanelPdfText(text, markerNames);

    return NextResponse.json({
      ok: true,
      parsed,
      textLength: text.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to parse PDF.";
    console.warn("[parse-panel-pdf]", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
