/**
 * Provider dashboard: short read-only line for the signed-in provider’s organization
 * and its provider type (from partners / provider_types).
 */

export type ProviderOrganizationProfilePanelProps = {
  partnerName: string;
  providerTypeLabel: string;
  providerTypeKey: string | null;
  providerTypeDescription: string | null;
  profileAvailable: boolean;
  allowCustomInterventionContext: boolean | null;
  requireProviderApproval: boolean | null;
  patientDisplayMode: string | null;
  summaryMd: string | null;
};

export function ProviderOrganizationProfilePanel({
  partnerName,
  providerTypeLabel,
}: ProviderOrganizationProfilePanelProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm ring-1 ring-slate-900/[0.04]">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Organization</p>
      <p className="mt-1 text-sm font-medium text-slate-900">{partnerName}</p>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Provider type</p>
      <p className="mt-1 text-base font-semibold text-slate-900">{providerTypeLabel}</p>
    </section>
  );
}
