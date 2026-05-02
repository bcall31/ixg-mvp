import { redirect, notFound } from "next/navigation";
import { getAppUser, getPanelResultByIdForUser } from "@/lib/data";
import {
  IndividualHistoryReportView,
  type HistoryReportMarkerRow,
} from "@/components/IndividualHistoryReportView";

/** Patient-facing focus labels (no acronym branding in UI). */
const FOCUS_LABEL_BY_FORM_TYPE: Record<number, string> = {
  1: "Stress & oxidative balance",
  2: "Inflammatory activity",
  3: "Metabolic resilience",
};

function focusLabelForPanel(formType: number, formName: string) {
  return FOCUS_LABEL_BY_FORM_TYPE[formType] ?? formName;
}

export default async function HistoryReportPage({
  params,
}: {
  params: Promise<{ testId: string }>;
}) {
  const { testId: resultId } = await params;
  const appUser = await getAppUser();
  if (!appUser) redirect(`/sign-in?next=/app/history/${resultId}`);
  if (appUser.profile.role !== "patient") redirect("/app");

  const result = await getPanelResultByIdForUser(appUser.id, resultId);
  if (!result) notFound();

  const markerRows: HistoryReportMarkerRow[] = result.panels.flatMap((p) => {
    const label = focusLabelForPanel(p.formType, p.formName);
    return p.markers.map((m) => ({
      name: m.name,
      foldValue: m.foldValue,
      referenceRange: m.referenceRange,
      focusLabel: label,
      description: m.description ?? null,
    }));
  });

  const hasLegacyMarkers = true;

  return (
    <IndividualHistoryReportView
      layout="markersOnly"
      hasLegacyMarkers={hasLegacyMarkers}
      markerRows={markerRows}
    />
  );
}
