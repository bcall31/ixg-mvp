import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CustomInterventionWorkspace } from "@/components/custom-intervention/CustomInterventionWorkspace";

type PartnerPick = { id: string; name: string };

function providerTypeDisplayLabel(
  providerTypes: { key: string; label: string }[] | null | undefined,
  key: string | null | undefined
): string {
  if (!key) return "Not set";
  return providerTypes?.find((t) => t.key === key)?.label ?? key;
}

export default async function CustomInterventionInformationPage({
  searchParams,
}: {
  searchParams: Promise<{ partner_id?: string | string[] }>;
}) {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role !== "admin" && appUser.profile.role !== "provider") redirect("/app");

  const sp = await searchParams;
  const rawPartnerParam = sp.partner_id;
  const partnerIdFromUrl =
    typeof rawPartnerParam === "string"
      ? rawPartnerParam.trim()
      : Array.isArray(rawPartnerParam)
        ? rawPartnerParam[0]?.trim() ?? ""
        : "";

  const admin = createAdminClient();
  const { data: allPartners } = await admin.from("partners").select("id, name").order("name", { ascending: true });
  const partnerChoices: PartnerPick[] = (allPartners ?? []) as PartnerPick[];

  let resolvedPartnerId: string | null = null;

  if (appUser.profile.role === "provider") {
    resolvedPartnerId = appUser.profile.partner_id;
    if (!resolvedPartnerId) {
      return (
        <div className="mx-auto max-w-6xl px-4 py-8">
          <h1 className="page-title">Custom intervention information</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your provider account is not linked to an organization. Ask an administrator to assign you to a partner
            organization in <span className="font-medium">Providers</span>.
          </p>
        </div>
      );
    }
  } else {
    if (partnerIdFromUrl && partnerChoices.some((p) => p.id === partnerIdFromUrl)) {
      resolvedPartnerId = partnerIdFromUrl;
    } else if (partnerChoices.length === 1) {
      resolvedPartnerId = partnerChoices[0]!.id;
    } else if (partnerChoices.length === 0) {
      return (
        <div className="mx-auto max-w-6xl px-4 py-8">
          <h1 className="page-title">Custom intervention information</h1>
          <p className="mt-2 text-sm text-slate-600">
            There are no provider organizations yet. Create one under{" "}
            <Link className="font-medium text-brand hover:underline" href="/admin-portal/providers">
              Providers
            </Link>
            , then return here.
          </p>
        </div>
      );
    } else {
      return (
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
          <p>
            <Link
              href="/admin-portal/providers"
              className="text-sm font-medium text-brand hover:underline"
            >
              ← Back to Providers
            </Link>
          </p>
          <div>
            <h1 className="page-title">Custom intervention information</h1>
            <p className="mt-1 text-sm text-slate-600">
              Choose which provider organization to inspect. (Admins are not tied to a single organization.)
            </p>
          </div>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {partnerChoices.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/admin-portal/custom-intervention-information?partner_id=${encodeURIComponent(p.id)}`}
                  className="block px-4 py-3 text-sm font-medium text-slate-900 hover:bg-slate-50"
                >
                  {p.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      );
    }
  }

  const partnerId = resolvedPartnerId!;

  if (appUser.profile.role === "admin") {
    const [{ data: partner }, { data: profileRow }, { data: providerTypes }] = await Promise.all([
      admin.from("partners").select("id, name, provider_type_key").eq("id", partnerId).maybeSingle(),
      admin
        .from("partner_intervention_profiles")
        .select(
          "id, allow_custom_intervention_context, require_provider_approval, patient_display_mode, summary_md, updated_at"
        )
        .eq("partner_id", partnerId)
        .maybeSingle(),
      admin.from("provider_types").select("key, label, sort_order").eq("is_active", true).order("sort_order", { ascending: true }),
    ]);

    const providerTypeLabel = providerTypeDisplayLabel(providerTypes, partner?.provider_type_key ?? null);

    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <p>
          <Link
            href="/admin-portal/providers"
            className="text-sm font-medium text-brand hover:underline"
          >
            ← Back to Providers
          </Link>
        </p>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="page-title">Custom intervention information</h1>
            <p className="mt-1 text-sm text-slate-600">
              Partner-scoped offerings, ingredients, uploads, and rules that can inform optimization plan drafts (overlay
              only).
            </p>
          </div>
          {partnerChoices.length > 1 ? (
            <Link
              href="/admin-portal/custom-intervention-information"
              className="shrink-0 text-sm font-medium text-brand hover:underline"
            >
              Change organization
            </Link>
          ) : null}
        </div>

        <CustomInterventionWorkspace
          mode="admin"
          partnerId={partnerId}
          overview={{
            partnerName: partner?.name ?? "—",
            providerTypeLabel,
            allowCustom: profileRow?.allow_custom_intervention_context !== false,
            requireApproval: profileRow?.require_provider_approval !== false,
            overviewFootnote:
              "Provider type is edited only under Providers → Edit. Use the Rules tab for draft settings and notes.",
          }}
          organizationProviderTypeLabel={providerTypeLabel}
          profileFormKey={`${partnerId}-${profileRow?.updated_at ?? "new"}`}
          profileInitial={{
            summary_md: profileRow?.summary_md != null ? String(profileRow.summary_md) : "",
            allow_custom_intervention_context: profileRow?.allow_custom_intervention_context !== false,
            require_provider_approval: profileRow?.require_provider_approval !== false,
            patient_display_mode:
              profileRow?.patient_display_mode != null && String(profileRow.patient_display_mode).trim()
                ? String(profileRow.patient_display_mode)
                : "provider_aligned_options",
          }}
        />
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: partner }, { data: profileRow }, { data: providerTypes }] = await Promise.all([
    supabase.from("partners").select("id, name, provider_type_key").eq("id", partnerId).maybeSingle(),
    supabase
      .from("partner_intervention_profiles")
      .select(
        "id, allow_custom_intervention_context, require_provider_approval, patient_display_mode, summary_md, updated_at"
      )
      .eq("partner_id", partnerId)
      .maybeSingle(),
    supabase.from("provider_types").select("key, label, sort_order").eq("is_active", true).order("sort_order", { ascending: true }),
  ]);

  const providerTypeLabel = providerTypeDisplayLabel(providerTypes, partner?.provider_type_key ?? null);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div>
        <h1 className="page-title">Custom intervention information</h1>
        <p className="mt-1 text-sm text-slate-600">
          Partner-scoped offerings, ingredients, uploads, and rules that can inform optimization plan drafts (overlay only).
        </p>
      </div>

      <CustomInterventionWorkspace
        mode="provider"
        partnerId={partnerId}
        overview={{
          partnerName: partner?.name ?? "—",
          providerTypeLabel,
          allowCustom: profileRow?.allow_custom_intervention_context !== false,
          requireApproval: profileRow?.require_provider_approval !== false,
          overviewFootnote:
            "Your organization's provider type is set by your administrator under Providers → Edit organization.",
        }}
        organizationProviderTypeLabel={providerTypeLabel}
        profileFormKey={`${partnerId}-${profileRow?.updated_at ?? "new"}`}
        profileInitial={{
          summary_md: profileRow?.summary_md != null ? String(profileRow.summary_md) : "",
          allow_custom_intervention_context: profileRow?.allow_custom_intervention_context !== false,
          require_provider_approval: profileRow?.require_provider_approval !== false,
          patient_display_mode:
            profileRow?.patient_display_mode != null && String(profileRow.patient_display_mode).trim()
              ? String(profileRow.patient_display_mode)
              : "provider_aligned_options",
        }}
      />
    </div>
  );
}
