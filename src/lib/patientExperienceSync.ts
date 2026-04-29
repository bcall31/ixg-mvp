/**
 * Persists patient-facing experience rows (docs/v3) after unified scoring.
 * Server-only; uses service role. Failures are non-fatal for ingest.
 */

import { createAdminClient } from "@/lib/supabase/admin";
import { UNIFIED_INFLAMMATION_SCHEMA } from "@/lib/unifiedInflammation";

const SCHEMA = UNIFIED_INFLAMMATION_SCHEMA;

type DomainRow = { domain_code: string; score: number; label: string | null };
type LensRow = { lens_code: string; score: number };
type MarkerRow = { marker_code: string; severity_points: number | null };

const PRIORITY_META: Record<
  string,
  { label: string; describeHigh: string; feelsHigh: string; feelsModerate: string }
> = {
  systemic_inflammation: {
    label: "Systemic Inflammation",
    describeHigh:
      "Several inflammatory pathways look elevated relative to calmer baseline patterns.",
    feelsHigh: "People often notice fatigue, slower recovery, or feeling ‘wired but tired.’",
    feelsModerate: "You may benefit from dialing down inflammatory load while supporting recovery.",
  },
  recovery_deficit: {
    label: "Recovery Deficit",
    describeHigh: "Tissue repair, energy efficiency, and stress recovery signals need attention together.",
    feelsHigh: "Stiffness, longer bounce-back after training, or low morning energy are common patterns.",
    feelsModerate: "This is a good window to protect sleep and avoid stacking stressors.",
  },
  neuroinflammatory_stress: {
    label: "Neuroinflammatory Stress",
    describeHigh: "Immune and stress-context signaling looks more active than ideal at rest.",
    feelsHigh: "Some people report brain fog, tension, or sleep that never quite feels restorative.",
    feelsModerate: "Gentle neuroimmune support and steady routines usually help this pattern.",
  },
};

function scoreBand(score: number): "high" | "moderate" | "lower" {
  if (score >= 67) return "high";
  if (score >= 40) return "moderate";
  return "lower";
}

function narrativeForOverall(score: number, severityLabel: string): { headline: string; means: string } {
  const band = scoreBand(score);
  if (band === "high") {
    return {
      headline: `Your inflammation signals read as elevated (${severityLabel.toLowerCase()}).`,
      means: "Your body is carrying a meaningful inflammatory load. This can affect energy, recovery, and how you handle training or stress day to day.",
    };
  }
  if (band === "moderate") {
    return {
      headline: `Your inflammation score is in a watch range (${severityLabel.toLowerCase()}).`,
      means: "There is some extra inflammatory activity to pay attention to—usually very responsive to sleep, fuel, and load management.",
    };
  }
  return {
    headline: `Your inflammation score looks relatively contained (${severityLabel.toLowerCase()}).`,
    means: "This pattern is often consistent with good recovery capacity, as long as life stress and training load stay in balance.",
  };
}

/**
 * Recompute and replace patient experience rows for a finalized test.
 */
export async function syncPatientExperienceForTest(testId: string): Promise<{ ok: boolean; error?: string }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: "missing service role" };
  }
  const admin = createAdminClient();

  try {
    const { data: test, error: tErr } = await admin
      .schema(SCHEMA)
      .from("tests")
      .select("id, metadata")
      .eq("id", testId)
      .maybeSingle();
    if (tErr || !test) return { ok: false, error: tErr?.message ?? "test not found" };

    const meta = (test.metadata ?? {}) as Record<string, unknown>;
    const panelResultId = typeof meta.v1_panel_result_id === "string" ? meta.v1_panel_result_id : null;

    const [{ data: domainRows }, { data: lensRows }, { data: markerRows }] = await Promise.all([
      admin.schema(SCHEMA).from("test_domain_results").select("domain_code, score, label").eq("test_id", testId),
      admin.schema(SCHEMA).from("test_lens_results").select("lens_code, score").eq("test_id", testId),
      admin
        .schema(SCHEMA)
        .from("test_marker_results")
        .select("marker_code, severity_points")
        .eq("test_id", testId),
    ]);

    const domains = (domainRows ?? []) as DomainRow[];
    const lenses = (lensRows ?? []) as LensRow[];
    const markers = (markerRows ?? []) as MarkerRow[];

    const dScore = (code: string) => domains.find((d) => d.domain_code === code)?.score ?? 0;
    const lScore = (code: string) => lenses.find((l) => l.lens_code === code)?.score ?? 0;

    const systemic = Math.round((dScore("systemic_inflammation") + dScore("inflammation_core")) / 2);
    const recovery = Math.round(
      (dScore("tissue_remodeling") + dScore("mitochondrial_efficiency") + dScore("oxidative_metabolic_stress")) / 3
    );
    const neuro = Math.round((dScore("neuroimmune_stress_context") + lScore("chronic_stress_unresolved_trauma")) / 2);

    const candidates = [
      {
        code: "systemic_inflammation",
        score: systemic,
        ...PRIORITY_META.systemic_inflammation,
      },
      {
        code: "recovery_deficit",
        score: recovery,
        ...PRIORITY_META.recovery_deficit,
      },
      {
        code: "neuroinflammatory_stress",
        score: neuro,
        ...PRIORITY_META.neuroinflammatory_stress,
      },
    ]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    await admin.schema(SCHEMA).from("test_priorities").delete().eq("test_id", testId);
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const band = scoreBand(c.score);
      const feels = band === "high" ? c.feelsHigh : band === "moderate" ? c.feelsModerate : c.feelsModerate;
      const description =
        band === "lower" ? `Lower priority right now relative to your other signals (${c.label}).` : c.describeHigh;
      await admin.schema(SCHEMA).from("test_priorities").insert({
        test_id: testId,
        priority_rank: i + 1,
        priority_code: c.code,
        label: c.label,
        description,
        feels_like: feels,
        score: c.score,
        band_id: band,
      });
    }

    const elevatedMarkers = new Set(
      markers.filter((m) => (m.severity_points ?? 0) > 0).map((m) => m.marker_code)
    );

    await admin.schema(SCHEMA).from("test_action_guidance").delete().eq("test_id", testId);

    const startRows = [
      {
        section: "start_here" as const,
        action_label: "Improve sleep consistency",
        action_type: "lifestyle" as const,
        rank: 1,
        education_only: true,
      },
      {
        section: "start_here" as const,
        action_label: "Mediterranean-style eating pattern",
        action_type: "diet" as const,
        rank: 2,
        education_only: true,
      },
      {
        section: "start_here" as const,
        action_label: "Moderate daily movement",
        action_type: "movement" as const,
        rank: 3,
        education_only: true,
      },
    ];
    const nextRows = [
      {
        section: "next" as const,
        action_label: "Stress reduction practices",
        action_type: "lifestyle" as const,
        rank: 1,
        education_only: true,
      },
      {
        section: "next" as const,
        action_label: "Hydration & electrolyte balance",
        action_type: "wellness" as const,
        rank: 2,
        education_only: true,
      },
    ];
    const providerRows = [
      {
        section: "discuss_with_provider" as const,
        action_label: "Omega-3 strategy",
        action_type: "supplement" as const,
        rank: 1,
        requires_provider_discussion: true,
        education_only: true,
      },
      {
        section: "discuss_with_provider" as const,
        action_label: "Curcumin / turmeric support",
        action_type: "supplement" as const,
        rank: 2,
        requires_provider_discussion: true,
        education_only: true,
      },
      {
        section: "discuss_with_provider" as const,
        action_label: "IV nutrient therapy",
        action_type: "iv_therapy" as const,
        rank: 3,
        requires_provider_discussion: true,
        education_only: true,
      },
    ];
    for (const r of [...startRows, ...nextRows, ...providerRows]) {
      await admin.schema(SCHEMA).from("test_action_guidance").insert({
        test_id: testId,
        section: r.section,
        action_label: r.action_label,
        action_type: r.action_type,
        rank: r.rank,
        requires_provider_discussion: r.section === "discuss_with_provider",
        education_only: r.education_only,
      });
    }

    await admin.schema(SCHEMA).from("test_top_interventions").delete().eq("test_id", testId);

    type TopAgg = {
      code: string;
      label: string;
      impact: number;
      markerCount: number;
      interventionType: string;
    };
    const topList: TopAgg[] = [];

    if (panelResultId) {
      const { data: recs } = await admin
        .from("panel_result_compound_recommendations")
        .select("compound_code, aggregate_score, source_marker_codes, modality")
        .eq("panel_result_id", panelResultId)
        .in("display_context", ["top5", "marker_card"]);

      const byCode = new Map<string, { score: number; markers: Set<string> }>();
      for (const row of recs ?? []) {
        const code = row.compound_code as string;
        const raw = row.source_marker_codes as unknown;
        const arr = Array.isArray(raw) ? raw : [];
        const markerList = arr.filter((x): x is string => typeof x === "string");
        const prev = byCode.get(code) ?? { score: 0, markers: new Set<string>() };
        const agg = Number(row.aggregate_score ?? 0);
        prev.score = Math.max(prev.score, agg);
        for (const m of markerList) prev.markers.add(m);
        byCode.set(code, prev);
      }

      const codes = [...byCode.keys()];
      if (codes.length > 0) {
        const { data: compounds } = await admin
          .from("intervention_compounds")
          .select("compound_code, label, modality")
          .in("compound_code", codes);
        const meta = new Map(
          (compounds ?? []).map((c) => [
            c.compound_code as string,
            { label: c.label as string, modality: c.modality as string },
          ])
        );
        for (const [code, v] of byCode) {
          const m = meta.get(code);
          topList.push({
            code,
            label: m?.label ?? code,
            impact: v.score,
            markerCount: Math.max(v.markers.size, 1),
            interventionType: m?.modality === "iv" ? "iv_therapy" : "supplement",
          });
        }
      }
    }

    if (topList.length === 0 && elevatedMarkers.size > 0) {
      const { data: mappings } = await admin
        .from("compound_marker_mappings")
        .select("compound_code, marker_code")
        .in("marker_code", [...elevatedMarkers]);

      const byCompound = new Map<string, Set<string>>();
      for (const m of mappings ?? []) {
        const cc = m.compound_code as string;
        const mk = m.marker_code as string;
        if (!elevatedMarkers.has(mk)) continue;
        const set = byCompound.get(cc) ?? new Set<string>();
        set.add(mk);
        byCompound.set(cc, set);
      }

      const codes = [...byCompound.keys()];
      if (codes.length > 0) {
        const { data: compounds } = await admin
          .from("intervention_compounds")
          .select("compound_code, label, modality")
          .in("compound_code", codes);
        const meta = new Map(
          (compounds ?? []).map((c) => [
            c.compound_code as string,
            { label: c.label as string, modality: c.modality as string },
          ])
        );
        for (const [code, set] of byCompound) {
          const m = meta.get(code);
          topList.push({
            code,
            label: m?.label ?? code,
            impact: set.size * 10,
            markerCount: set.size,
            interventionType: m?.modality === "iv" ? "iv_therapy" : "supplement",
          });
        }
      }
    }

    topList.sort((a, b) => b.impact - a.impact || b.markerCount - a.markerCount);
    const uniqueTop = topList.filter((t, i, arr) => arr.findIndex((x) => x.code === t.code) === i).slice(0, 5);

    for (let i = 0; i < uniqueTop.length; i++) {
      const t = uniqueTop[i];
      await admin.schema(SCHEMA).from("test_top_interventions").insert({
        test_id: testId,
        intervention_code: t.code,
        label: t.label,
        intervention_type: t.interventionType,
        impact_score: t.impact,
        marker_count: t.markerCount,
        rank: i + 1,
        education_only: true,
        requires_provider_discussion: t.interventionType === "iv_therapy" || t.interventionType === "supplement",
      });
    }

    await admin.schema(SCHEMA).from("test_retest_guidance").delete().eq("test_id", testId);
    await admin.schema(SCHEMA).from("test_retest_guidance").insert({
      test_id: testId,
      recommended_weeks: 7,
      recommended_min_weeks: 6,
      recommended_max_weeks: 8,
      message:
        "Plan to retest in about 6–8 weeks after you begin meaningful lifestyle changes so you can see trend—not noise.",
      cta_label: "Schedule retest",
    });

    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.warn("[patientExperienceSync]", msg);
    return { ok: false, error: msg };
  }
}

/** Plain-English headline for dashboard (uses domain blend score ~ GIS). */
export function patientScoreNarrative(overallScore: number, severityLabel: string) {
  return narrativeForOverall(overallScore, severityLabel);
}
