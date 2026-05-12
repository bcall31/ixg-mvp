import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function CustomInterventionInformationPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/app");
  if (appUser.profile.role !== "admin" && appUser.profile.role !== "provider") redirect("/app");

  const partnerId = appUser.profile.partner_id;
  if (!partnerId) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="page-title">Custom intervention information</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account is not linked to a provider organization. Contact your administrator.
        </p>
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: partner }, { data: profileRow }, { data: providerTypes }] = await Promise.all([
    supabase
      .from("partners")
      .select("id, name, provider_type_key")
      .eq("id", partnerId)
      .maybeSingle(),
    supabase
      .from("partner_intervention_profiles")
      .select("id, provider_type_key, allow_custom_intervention_context, require_provider_approval, patient_display_mode, updated_at")
      .eq("partner_id", partnerId)
      .maybeSingle(),
    supabase
      .from("provider_types")
      .select("key, label, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
  ]);

  const providerTypeKey = profileRow?.provider_type_key ?? partner?.provider_type_key ?? null;
  const providerTypeLabel =
    providerTypes?.find((t) => t.key === providerTypeKey)?.label ??
    (providerTypeKey ? providerTypeKey : "Not set");

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div>
        <h1 className="page-title">Custom intervention information</h1>
        <p className="mt-1 text-sm text-slate-600">
          Partner-scoped offerings, ingredients, uploads, and rules that can inform optimization plan drafts (overlay only).
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="section-heading text-lg">Overview</h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 text-sm text-slate-700">
          <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Organization</dt>
            <dd className="mt-1 font-medium text-slate-900">{partner?.name ?? "—"}</dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider type</dt>
            <dd className="mt-1 font-medium text-slate-900">{providerTypeLabel}</dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Custom context in drafts</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {profileRow?.allow_custom_intervention_context === false ? "Disabled" : "Enabled"}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Provider approval required</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {profileRow?.require_provider_approval === false ? "No" : "Yes"}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">
          Next: we’ll add tabbed management (Modalities, Offerings, Ingredients, Uploads, Rules) and wire these into
          optimization plan drafts.
        </p>
      </section>
    </div>
  );
}

