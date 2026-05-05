/**
 * Patient dashboard bundle (v3): priorities, 30-day guidance, interventions, retest.
 * Read via service role (same pattern as unified lens report).
 */

import { createAdminClient } from "@/lib/supabase/admin";
import {
  UNIFIED_INFLAMMATION_SCHEMA,
  resolveUnifiedTenantIdForPartner,
} from "@/lib/unifiedInflammation";
import { patientScoreNarrative } from "@/lib/patientExperienceSync";

export { patientScoreNarrative };

export type ProviderExperienceConfig = {
  show_supplements: boolean;
  show_iv_therapy: boolean;
  show_diet: boolean;
  show_exercise: boolean;
  show_wellness: boolean;
  show_emerging_evidence: boolean;
};

const DEFAULT_PROVIDER_CONFIG: ProviderExperienceConfig = {
  show_supplements: true,
  show_iv_therapy: false,
  show_diet: true,
  show_exercise: true,
  show_wellness: true,
  show_emerging_evidence: false,
};

export type PatientPriority = {
  priority_rank: number;
  priority_code: string;
  label: string;
  description: string | null;
  feels_like: string | null;
};

export type PatientActionGuidance = {
  section: "start_here" | "next" | "discuss_with_provider";
  action_label: string;
  action_type: string;
  rank: number;
};

export type PatientTopIntervention = {
  rank: number;
  intervention_code: string;
  label: string;
  impact_score: number | null;
  marker_count: number;
};

export type PatientRetestGuidance = {
  recommended_weeks: number;
  message: string;
};

export type PatientExperienceBundle = {
  testId: string;
  priorities: PatientPriority[];
  actionGuidance: PatientActionGuidance[];
  topInterventions: PatientTopIntervention[];
  retest: PatientRetestGuidance | null;
  providerConfig: ProviderExperienceConfig;
};

function mergeProviderConfig(
  row: {
    show_supplements?: boolean;
    show_iv_therapy?: boolean;
    show_diet?: boolean;
    show_exercise?: boolean;
    show_wellness?: boolean;
    show_emerging_evidence?: boolean;
  } | null
): ProviderExperienceConfig {
  if (!row) return { ...DEFAULT_PROVIDER_CONFIG };
  return {
    show_supplements: row.show_supplements ?? DEFAULT_PROVIDER_CONFIG.show_supplements,
    show_iv_therapy: row.show_iv_therapy ?? DEFAULT_PROVIDER_CONFIG.show_iv_therapy,
    show_diet: row.show_diet ?? DEFAULT_PROVIDER_CONFIG.show_diet,
    show_exercise: row.show_exercise ?? DEFAULT_PROVIDER_CONFIG.show_exercise,
    show_wellness: row.show_wellness ?? DEFAULT_PROVIDER_CONFIG.show_wellness,
    show_emerging_evidence:
      row.show_emerging_evidence ?? DEFAULT_PROVIDER_CONFIG.show_emerging_evidence,
  };
}

/**
 * Load persisted patient experience rows for a panel result + narrative for the overall score.
 */
export async function getPatientExperienceBundle(
  individualUserId: string,
  partnerId: string | null,
  panelResultId: string
): Promise<PatientExperienceBundle | null> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }

  const admin = createAdminClient();
  const { tenantId } = await resolveUnifiedTenantIdForPartner(partnerId);

  const { data: subject } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("subjects")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("external_subject_ref", individualUserId)
    .maybeSingle();

  if (!subject?.id) return null;

  const { data: test } = await admin
    .schema(UNIFIED_INFLAMMATION_SCHEMA)
    .from("tests")
    .select("id")
    .eq("subject_id", subject.id)
    .eq("status", "final")
    .eq("metadata->>v1_panel_result_id", panelResultId)
    .maybeSingle();

  if (!test?.id) return null;

  const testId = test.id as string;

  const [{ data: pcRow }, { data: pri }, { data: act }, { data: top }, { data: ret }] =
    await Promise.all([
      partnerId
        ? admin.from("provider_configurations").select("*").eq("partner_id", partnerId).maybeSingle()
        : Promise.resolve({ data: null }),
      admin
        .schema(UNIFIED_INFLAMMATION_SCHEMA)
        .from("test_priorities")
        .select("priority_rank, priority_code, label, description, feels_like")
        .eq("test_id", testId)
        .order("priority_rank", { ascending: true }),
      admin
        .schema(UNIFIED_INFLAMMATION_SCHEMA)
        .from("test_action_guidance")
        .select("section, action_label, action_type, rank")
        .eq("test_id", testId),
      admin
        .schema(UNIFIED_INFLAMMATION_SCHEMA)
        .from("test_top_interventions")
        .select("rank, intervention_code, label, impact_score, marker_count")
        .eq("test_id", testId)
        .order("rank", { ascending: true }),
      admin
        .schema(UNIFIED_INFLAMMATION_SCHEMA)
        .from("test_retest_guidance")
        .select("recommended_weeks, message")
        .eq("test_id", testId)
        .maybeSingle(),
    ]);

  const providerConfig = mergeProviderConfig(pcRow as Record<string, boolean> | null);

  const sectionOrder: Record<string, number> = {
    start_here: 0,
    next: 1,
    discuss_with_provider: 2,
  };
  const actionSorted = ((act ?? []) as PatientActionGuidance[]).sort((a, b) => {
    const oa = sectionOrder[a.section] ?? 9;
    const ob = sectionOrder[b.section] ?? 9;
    if (oa !== ob) return oa - ob;
    return a.rank - b.rank;
  });

  return {
    testId,
    priorities: (pri ?? []) as PatientPriority[],
    actionGuidance: actionSorted,
    topInterventions: (top ?? []) as PatientTopIntervention[],
    retest: ret
      ? {
          recommended_weeks: (ret as { recommended_weeks: number }).recommended_weeks,
          message: (ret as { message: string }).message,
        }
      : null,
    providerConfig,
  };
}
