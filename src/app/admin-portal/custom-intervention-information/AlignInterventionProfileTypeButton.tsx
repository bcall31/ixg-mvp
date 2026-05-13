"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Sets partner_intervention_profiles.provider_type_key to the organization's canonical type (matches Providers → Edit). */
export function AlignInterventionProfileTypeButton({
  partnerId,
  organizationTypeKey,
  organizationLabel,
  profileLabel,
}: {
  partnerId: string;
  organizationTypeKey: string;
  organizationLabel: string;
  profileLabel: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950">
      <p className="font-medium">Intervention profile type does not match the organization</p>
      <p className="mt-1 text-xs leading-relaxed text-amber-900/95">
        Organization is set to <span className="font-semibold">{organizationLabel}</span>, but the intervention profile
        still has <span className="font-semibold">{profileLabel}</span> (often left over from an older copy). Drafts use
        the profile value first. Update the profile to use the same type as the organization.
      </p>
      {error ? (
        <p className="mt-2 text-xs font-medium text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const res = await fetch(`/api/admin/partners/${encodeURIComponent(partnerId)}/intervention-profile`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ provider_type_key: organizationTypeKey }),
            });
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) {
              setError(data.error ?? `Request failed (${res.status})`);
              return;
            }
            router.refresh();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Request failed");
          } finally {
            setBusy(false);
          }
        }}
        className="mt-3 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-amber-50 hover:bg-amber-950 disabled:opacity-60"
      >
        {busy ? "Aligning…" : "Align profile with organization"}
      </button>
    </div>
  );
}
