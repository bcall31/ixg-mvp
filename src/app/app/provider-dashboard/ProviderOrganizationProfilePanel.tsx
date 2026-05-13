/**
 * Read-only summary of the signed-in provider’s organization type (from partners)
 * and custom-intervention program settings (partner_intervention_profiles).
 */

export type ProviderOrganizationProfilePanelProps = {
  partnerName: string;
  providerTypeLabel: string;
  providerTypeKey: string | null;
  providerTypeDescription: string | null;
  /** When the profile row is missing (e.g. migration not applied), hide program rows. */
  profileAvailable: boolean;
  allowCustomInterventionContext: boolean | null;
  requireProviderApproval: boolean | null;
  patientDisplayMode: string | null;
  /** Optional org narrative from DB (plain text / markdown stored as text). */
  summaryMd: string | null;
};

const PATIENT_DISPLAY_LABELS: Record<string, string> = {
  provider_aligned_options: "Provider-aligned options",
};

function patientDisplayLabel(mode: string | null): string {
  if (!mode) return "—";
  return PATIENT_DISPLAY_LABELS[mode] ?? mode.replace(/_/g, " ");
}

function boolLabel(v: boolean | null, yes: string, no: string): string {
  if (v === null) return "—";
  return v ? yes : no;
}

export function ProviderOrganizationProfilePanel({
  partnerName,
  providerTypeLabel,
  providerTypeKey,
  providerTypeDescription,
  profileAvailable,
  allowCustomInterventionContext,
  requireProviderApproval,
  patientDisplayMode,
  summaryMd,
}: ProviderOrganizationProfilePanelProps) {
  const summaryBlocks =
    summaryMd?.trim().split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) ?? [];

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-emerald-50/30 shadow-sm ring-1 ring-slate-900/[0.04]">
      <div className="border-b border-slate-200/80 bg-white/80 px-5 py-4 backdrop-blur-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Organization profile</p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight text-slate-900">{partnerName}</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">
          Your <span className="font-medium text-slate-800">provider type</span> and program settings describe how
          BioSignals Companion layers optional, education-first context on top of the shared intervention framework—not a
          separate clinical taxonomy.
        </p>
      </div>

      <div className="grid gap-0 sm:grid-cols-2 sm:divide-x sm:divide-slate-100">
        <div className="space-y-4 p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider type</p>
            <p className="mt-1.5 text-base font-semibold text-slate-900">{providerTypeLabel}</p>
            {providerTypeKey ? (
              <p className="mt-1 font-mono text-[11px] text-slate-500">Key: {providerTypeKey}</p>
            ) : null}
            <p className="mt-2 text-xs text-slate-500">
              Your administrator sets provider type under Admin → Providers → Edit organization.
            </p>
            {providerTypeDescription ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{providerTypeDescription}</p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                This label groups your organization with similar care models so patient-facing education and optional
                draft context stay appropriate to your setting.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">How this is used</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600">
              <li>
                <span className="font-medium text-slate-700">Overlay only:</span> modalities, offerings, and uploads
                map to BioSignals intervention categories—they refine tone and examples, not replace scoring or medical
                judgment.
              </li>
              <li>
                <span className="font-medium text-slate-700">Optimization drafts:</span> when custom context is allowed,
                optional provider-aligned items may appear in AI-assisted drafts as topics to discuss—never dosing,
                pricing, or guarantees.
              </li>
              <li>
                <span className="font-medium text-slate-700">Patient app:</span> education remains non-diagnostic;
                patients still see the standard intervention library and your team&apos;s published plans where
                applicable.
              </li>
            </ul>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {profileAvailable ? (
            <>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Program settings</p>
                <dl className="mt-3 space-y-3 text-sm text-slate-700">
                  <div className="flex flex-col gap-0.5 rounded-lg border border-slate-100 bg-white px-3 py-2.5">
                    <dt className="text-xs font-medium text-slate-500">Custom context in drafts</dt>
                    <dd className="font-medium text-slate-900">
                      {boolLabel(
                        allowCustomInterventionContext,
                        "Enabled — offerings may inform draft language",
                        "Disabled",
                      )}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 rounded-lg border border-slate-100 bg-white px-3 py-2.5">
                    <dt className="text-xs font-medium text-slate-500">Provider approval before patient-facing use</dt>
                    <dd className="font-medium text-slate-900">
                      {boolLabel(requireProviderApproval, "Yes", "No")}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 rounded-lg border border-slate-100 bg-white px-3 py-2.5">
                    <dt className="text-xs font-medium text-slate-500">Patient display mode</dt>
                    <dd className="font-medium text-slate-900">{patientDisplayLabel(patientDisplayMode)}</dd>
                  </div>
                </dl>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-amber-100 bg-amber-50/90 px-3 py-3 text-sm text-amber-950">
              <p className="font-medium">Program profile not loaded</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                Once the database includes the partner intervention profile table, your draft and display preferences
                will appear here. Core dashboard metrics are unchanged.
              </p>
            </div>
          )}

          {summaryBlocks.length > 0 ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Organization notes</p>
              <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-600">
                {summaryBlocks.map((block, i) => (
                  <p key={i} className="whitespace-pre-wrap rounded-lg border border-slate-100 bg-white px-3 py-2">
                    {block}
                  </p>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
