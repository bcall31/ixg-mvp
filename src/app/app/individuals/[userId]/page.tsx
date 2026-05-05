import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAppUser, getProviderPanelResultsHistoryForIndividual } from "@/lib/data";
import {
  getActiveOptimizationPlanSummariesForPanelResults,
  getGuidanceFlagsForResults,
  getPlanRequestFlagsForResults,
} from "@/lib/optimizationPlans";
import {
  getUnifiedV2BridgeForPanelResults,
} from "@/lib/unifiedInflammation";
import { getPatientExperienceBundle } from "@/lib/patientExperience";
import {
  getInterventionsForCategoryIds,
  getInterventionsForResult,
} from "@/lib/interventions";
import { getSupplementationWirePayload } from "@/lib/supplementationInterventionsServer";
import {
  getPartnerPatientVisibleCategoryIds,
  orderedVisiblePrimaryCategoryIds,
} from "@/lib/partnerPatientInterventions";
import { ProviderIndividualPanelResult } from "./ProviderIndividualPanelResult";

export default async function PatientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ openResultId?: string }>;
}) {
  const { userId } = await params;
  const { openResultId } = await searchParams;
  const appUser = await getAppUser();
  if (!appUser || (appUser.profile.role !== "provider" && appUser.profile.role !== "admin")) return null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();

  const name = profile?.full_name ?? "Individual";
  const partnerId = appUser.profile.partner_id;

  const history = await getProviderPanelResultsHistoryForIndividual(userId, partnerId);
  const displayHistory = [...history].reverse();

  const resultIds = displayHistory.map((r) => r.id);
  const guidanceFlags = await getGuidanceFlagsForResults(resultIds);
  const planSummaries = await getActiveOptimizationPlanSummariesForPanelResults(resultIds);
  const planRequestFlags = await getPlanRequestFlagsForResults(userId, resultIds);

  const visibleCategoryIds = await getPartnerPatientVisibleCategoryIds(partnerId);
  const orderedPrimary = orderedVisiblePrimaryCategoryIds(visibleCategoryIds);

  const unifiedUiEnabled =
    Boolean(partnerId) && process.env.NEXT_PUBLIC_UNIFIED_INFLAMMATION_UI === "true";

  const unifiedByPanel =
    unifiedUiEnabled && displayHistory.length > 0 && partnerId
      ? await getUnifiedV2BridgeForPanelResults(
          userId,
          partnerId,
          displayHistory.map((r) => r.id)
        )
      : new Map();

  const experienceBundles =
    unifiedUiEnabled && displayHistory.length > 0 && partnerId
      ? await Promise.all(
          displayHistory.map((r) =>
            getPatientExperienceBundle(userId, partnerId, r.id)
          )
        )
      : [];

  const supplementationByResult =
    displayHistory.length > 0
      ? await Promise.all(displayHistory.map((r) => getSupplementationWirePayload(userId, r)))
      : [];

  const interventionsPerResult =
    displayHistory.length > 0
      ? await Promise.all(
          displayHistory.map((r) =>
            Promise.all([
              getInterventionsForResult(r, partnerId, { allowedCategoryIds: visibleCategoryIds }),
              orderedPrimary.length
                ? getInterventionsForCategoryIds(r, partnerId, orderedPrimary)
                : Promise.resolve({ items: [] }),
            ])
          )
        )
      : [];

  return (
    <div>
      <Link href="/app/individuals" className="text-sm font-medium text-brand hover:underline">
        ← Back to individuals
      </Link>
      <h1 className="page-title mt-4">{name}</h1>
      {history.length > 0 ? (
        <div className="mt-6 space-y-2">
          {displayHistory.map((result, idx) => {
            const [concernInterventions, specialInterventions] = interventionsPerResult[idx] ?? [
              { items: [] },
              { items: [] },
            ];
            const supplementation = supplementationByResult[idx]!;

            return (
              <ProviderIndividualPanelResult
                key={result.id}
                result={result}
                idx={idx}
                openResultId={openResultId}
                unifiedUiEnabled={unifiedUiEnabled}
                unifiedByPanel={unifiedByPanel}
                experienceBundles={experienceBundles}
                guidanceFlags={guidanceFlags}
                planSummaries={planSummaries}
                planRequestFlags={planRequestFlags}
                concernInterventions={concernInterventions}
                specialInterventions={specialInterventions}
                supplementation={supplementation}
                orderedPrimary={orderedPrimary}
              />
            );
          })}
        </div>
      ) : (
        <p className="mt-6 text-slate-600">No test results for this individual yet.</p>
      )}
    </div>
  );
}
