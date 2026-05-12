import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type PartnerPick = { id: string; name: string };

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
        <div className="mx-auto max-w-4xl px-4 py-8">
          <h1 className="page-title">Custom intervention information</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your provider account is not linked to an organization. Ask an administrator to assign you to a partner
            organization in <span className="font-medium">Providers</span>.
          </p>
        </div>
      );
    }
  } else {
    // Admin: pick org from URL or single-org default; never require profiles.partner_id.
    if (partnerIdFromUrl && partnerChoices.some((p) => p.id === partnerIdFromUrl)) {
      resolvedPartnerId = partnerIdFromUrl;
    } else if (partnerChoices.length === 1) {
      resolvedPartnerId = partnerChoices[0]!.id;
    } else if (partnerChoices.length === 0) {
      return (
        <div className="mx-auto max-w-4xl px-4 py-8">
          <h1 className="page-title">Custom intervention information</h1>
          <p className="mt-2 text-sm text-slate-600">
            There are no provider organizations yet. Create one under <Link className="font-medium text-brand hover:underline" href="/admin-portal/providers">Providers</Link>, then return here.
          </p>
        </div>
      );
    } else {
      return (
        <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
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

  // Providers use the session client (RLS: partner_id must match). Admins use service role so rows are visible
  // even when profiles.partner_id is null (RLS on these tables still checks partner_id on the row).
  if (appUser.profile.role === "admin") {
    const [{ data: partner }, { data: profileRow }, { data: providerTypes }] = await Promise.all([
      admin.from("partners").select("id, name, provider_type_key").eq("id", partnerId).maybeSingle(),
      admin
        .from("partner_intervention_profiles")
        .select(
          "id, provider_type_key, allow_custom_intervention_context, require_provider_approval, patient_display_mode, updated_at"
        )
        .eq("partner_id", partnerId)
        .maybeSingle(),
      admin.from("provider_types").select("key, label, sort_order").eq("is_active", true).order("sort_order", { ascending: true }),
    ]);

    const providerTypeKey = profileRow?.provider_type_key ?? partner?.provider_type_key ?? null;
    const providerTypeLabel =
      providerTypes?.find((t) => t.key === providerTypeKey)?.label ??
      (providerTypeKey ? providerTypeKey : "Not set");

    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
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

        <OverviewSection
          partnerName={partner?.name ?? "—"}
          providerTypeLabel={providerTypeLabel}
          allowCustom={profileRow?.allow_custom_intervention_context !== false}
          requireApproval={profileRow?.require_provider_approval !== false}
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
        "id, provider_type_key, allow_custom_intervention_context, require_provider_approval, patient_display_mode, updated_at"
      )
      .eq("partner_id", partnerId)
      .maybeSingle(),
    supabase.from("provider_types").select("key, label, sort_order").eq("is_active", true).order("sort_order", { ascending: true }),
  ]);

  const providerTypeKey = profileRow?.provider_type_key ?? partner?.provider_type_key ?? null;
  const providerTypeLabel =
    providerTypes?.find((t) => t.key === providerTypeKey)?.label ??
    (providerTypeKey ? providerTypeKey : "Not set");

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="page-title">Custom intervention information</h1>
        <p className="mt-1 text-sm text-slate-600">
          Partner-scoped offerings, ingredients, uploads, and rules that can inform optimization plan drafts (overlay only).
        </p>
      </div>

      <OverviewSection
        partnerName={partner?.name ?? "—"}
        providerTypeLabel={providerTypeLabel}
        allowCustom={profileRow?.allow_custom_intervention_context !== false}
        requireApproval={profileRow?.require_provider_approval !== false}
      />
    </div>
  );
}

function OverviewSection({
  partnerName,
  providerTypeLabel,
  allowCustom,
  requireApproval,
}: {
  partnerName: string;
  providerTypeLabel: string;
  allowCustom: boolean;
  requireApproval: boolean;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="section-heading text-lg">Overview</h2>
      <dl className="mt-3 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Organization</dt>
          <dd className="mt-1 font-medium text-slate-900">{partnerName}</dd>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider type</dt>
          <dd className="mt-1 font-medium text-slate-900">{providerTypeLabel}</dd>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Custom context in drafts</dt>
          <dd className="mt-1 font-medium text-slate-900">{allowCustom ? "Enabled" : "Disabled"}</dd>
        </div>
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider approval required</dt>
          <dd className="mt-1 font-medium text-slate-900">{requireApproval ? "Yes" : "No"}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-slate-500">
        Next: tabbed management (Modalities, Offerings, Ingredients, Uploads, Rules) and deeper wiring into optimization
        plan drafts.
      </p>
    </section>
  );
}
