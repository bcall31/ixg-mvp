import { NextResponse } from "next/server";
import { getAppUser, getPanelResultByIdForUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  parseAthleticContext,
  type AthleticAthleteType,
  type AthleticContext,
  type AthleticInjury,
  type AthleticPhase,
  type AthleticTiming,
} from "@/lib/athleticPerformanceLens";
import { recalculateAthleticLensForTestId } from "@/lib/unifiedInflammationPipeline";
import { UNIFIED_INFLAMMATION_SCHEMA } from "@/lib/unifiedInflammation";

function isTiming(v: unknown): v is AthleticTiming {
  return v === "under24" || v === "24-48" || v === "over48";
}
function isAthlete(v: unknown): v is AthleticAthleteType {
  return v === "endurance" || v === "strength" || v === "crossfit" || v === "masters" || v === "contact";
}
function isPhase(v: unknown): v is AthleticPhase {
  return v === "base" || v === "build" || v === "peak" || v === "taper" || v === "competition";
}
function isInjury(v: unknown): v is AthleticInjury {
  return v === "healthy" || v === "injured" || v === "rts";
}

/**
 * POST: patient updates athletic lens context → unified `tests.metadata.athletic_context` + lens recalc.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "patient") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const panelResultId = body.panel_result_id;
  if (typeof panelResultId !== "string" || !panelResultId) {
    return NextResponse.json({ error: "panel_result_id is required" }, { status: 400 });
  }

  const pr = await getPanelResultByIdForUser(appUser.id, panelResultId);
  if (!pr) {
    return NextResponse.json({ error: "Panel result not found" }, { status: 404 });
  }

  const ctx: AthleticContext = {
    timing: isTiming(body.timing) ? body.timing : parseAthleticContext(null).timing,
    athlete: isAthlete(body.athlete) ? body.athlete : parseAthleticContext(null).athlete,
    phase: isPhase(body.phase) ? body.phase : parseAthleticContext(null).phase,
    injury: isInjury(body.injury) ? body.injury : parseAthleticContext(null).injury,
  };

  const admin = createAdminClient();
  const { data: test, error: tErr } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("tests")
    .select("id, metadata")
    .eq("metadata->>v1_panel_result_id", panelResultId)
    .eq("status", "final")
    .maybeSingle();

  if (tErr || !test?.id) {
    return NextResponse.json(
      { error: "Unified test not found for this panel. Re-save data entry or run ingest." },
      { status: 404 }
    );
  }

  const meta = { ...((test.metadata as Record<string, unknown> | null) ?? {}) };
  meta.athletic_context = ctx;

  const { error: uErr } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("tests")
    .update({ metadata: meta })
    .eq("id", test.id as string);

  if (uErr) {
    return NextResponse.json({ error: uErr.message }, { status: 400 });
  }

  const rec = await recalculateAthleticLensForTestId(test.id as string);
  if (!rec.ok) {
    return NextResponse.json({ error: rec.error ?? "Recalculation failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
