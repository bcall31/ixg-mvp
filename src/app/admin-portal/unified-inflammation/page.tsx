import Link from "next/link";
import { redirect } from "next/navigation";
import { getAppUser } from "@/lib/data";
import {
  DEFAULT_UNIFIED_TENANT_ID,
  getUnifiedInflammationAdminSnapshot,
  resolveUnifiedTenantIdForPartner,
} from "@/lib/unifiedInflammation";

export default async function AdminUnifiedInflammationPage() {
  const appUser = await getAppUser();
  if (!appUser) redirect("/sign-in?next=/admin-portal/unified-inflammation");
  if (appUser.profile.role === "provider") redirect("/admin-portal/dashboard");
  if (appUser.profile.role !== "admin") redirect("/app");

  const { tenantId, source: tenantSource } = await resolveUnifiedTenantIdForPartner(appUser.profile.partner_id);
  const snapshot = await getUnifiedInflammationAdminSnapshot(tenantId, { tenantSource });

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin-portal/dashboard" className="text-sm font-medium text-brand hover:underline">
          ← Admin dashboard
        </Link>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Unified Inflammation (v2)</h1>
        <p className="mt-1 text-sm text-slate-600">
          Read-only view of the <code className="rounded bg-slate-100 px-1">unified_inflammation</code> schema
          after migrations 004–005. Tenant is resolved from{" "}
          <code className="rounded bg-slate-100 px-1">partner_tenant_map</code> when present (migration 006), else{" "}
          <code className="rounded bg-slate-100 px-1">{DEFAULT_UNIFIED_TENANT_ID}</code>.
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Active tenant: <span className="font-mono text-slate-700">{tenantId}</span>
          <span className="mx-2 text-slate-300">·</span>
          Source:{" "}
          <span className="font-medium text-slate-700">
            {tenantSource === "partner_tenant_map" ? "partner_tenant_map" : "default (no map row)"}
          </span>
        </p>
      </div>

      {!snapshot.schemaReachable ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Schema not reachable</p>
          {snapshot.connectionHint && (
            <p className="mt-1 text-xs text-amber-900/80">
              Connection: <span className="font-mono">{snapshot.connectionHint}</span>
              {snapshot.connectionHint === "missing_service_role" && (
                <>
                  {" "}
                  — Add <code className="rounded bg-amber-100/80 px-1">SUPABASE_SERVICE_ROLE_KEY</code> to{" "}
                  <code className="rounded bg-amber-100/80 px-1">.env.local</code> (Project Settings → API →
                  service_role secret), then restart <code className="rounded bg-amber-100/80 px-1">npm run dev</code>.
                </>
              )}
            </p>
          )}
          {snapshot.errorCode && (
            <p className="mt-2 font-mono text-xs text-amber-900">
              Code: {snapshot.errorCode}
            </p>
          )}
          <p className="mt-2">
            <strong>Error:</strong> {snapshot.errorMessage ?? "Unknown error"}
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-amber-900/95">
            <li>
              Confirm <code className="rounded bg-amber-100/80 px-1">NEXT_PUBLIC_SUPABASE_URL</code> is the same
              project where you ran SQL.
            </li>
            <li>
              Run migration{" "}
              <code className="rounded bg-amber-100/80 px-1">004_unified_inflammation_v2.sql</code> in the SQL
              Editor (schema + seed + grants in one file).
            </li>
            <li>
              Run <code className="rounded bg-amber-100/80 px-1">supabase/scripts/expose-unified-inflammation-api.sql</code>{" "}
              (exposes schema + reloads PostgREST). Then wait ~1 minute or use{" "}
              <strong>Settings → General → Restart project</strong>.
            </li>
            <li>
              If the error mentions <code className="rounded bg-amber-100/80 px-1">PGRST106</code> or &quot;schema must be
              one of…&quot;, PostgREST still does not see <code className="rounded bg-amber-100/80 px-1">unified_inflammation</code>{" "}
              — the expose script above fixes that.
            </li>
          </ul>
          <p className="mt-3 text-xs text-amber-900/90">
            See <span className="font-mono">docs/v2/README.md</span>.
          </p>
        </div>
      ) : (
        <>
          {snapshot.errorMessage && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              Partial load: {snapshot.errorMessage}
            </div>
          )}

          {snapshot.connectionHint === "service_role" && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-800">v2 subjects & partner map</h2>
              <p className="mt-1 text-xs text-slate-500">
                Phase A: patients are upserted into <code className="rounded bg-slate-100 px-1">subjects</code> with{" "}
                <code className="rounded bg-slate-100 px-1">external_subject_ref</code> = auth user id (requires
                migration 007 + service role).
              </p>
              <dl className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Subjects (this tenant)</dt>
                  <dd className="font-mono text-lg">
                    {snapshot.subjectsCountForTenant !== undefined
                      ? snapshot.subjectsCountForTenant
                      : "—"}
                  </dd>
                </div>
              </dl>
              {snapshot.partnerTenantMapRows && snapshot.partnerTenantMapRows.length > 0 ? (
                <div className="mt-4">
                  <p className="text-xs font-medium uppercase text-slate-500">partner_tenant_map</p>
                  <ul className="mt-2 max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100 text-xs">
                    {snapshot.partnerTenantMapRows.map((row) => (
                      <li key={row.partner_id} className="flex justify-between gap-2 px-2 py-1.5 font-mono">
                        <span className="truncate text-slate-600" title={row.partner_id}>
                          {row.partner_id.slice(0, 8)}…
                        </span>
                        <span className="shrink-0 text-slate-800">{row.tenant_id}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  No rows in <code className="rounded bg-slate-100 px-1">partner_tenant_map</code> — v2 tenant
                  defaults to <code className="rounded bg-slate-100 px-1">{DEFAULT_UNIFIED_TENANT_ID}</code>. Seed
                  with SQL from migration 006 comments.
                </p>
              )}
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-800">Tenant</h2>
            {snapshot.tenant ? (
              <p className="mt-2 text-sm text-slate-700">
                <span className="font-mono">{snapshot.tenant.id}</span>
                <span className="text-slate-500"> — </span>
                {snapshot.tenant.name}
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-600">
                No row for <code className="rounded bg-slate-100 px-1">{DEFAULT_UNIFIED_TENANT_ID}</code>. Run
                seed migration 005.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-800">Active scoring config</h2>
            {snapshot.activeConfig ? (
              <dl className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Version</dt>
                  <dd className="font-mono">{snapshot.activeConfig.config_version}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase text-slate-500">Interpretation tier</dt>
                  <dd>{snapshot.activeConfig.interpretation_tier}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-slate-600">No active scoring config for this tenant.</p>
            )}

            {snapshot.activeConfig?.config_json && (
              <details className="mt-4">
                <summary className="accordion-dropdown-header cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-brand">
                  config_json (full)
                </summary>
                <pre className="mt-3 max-h-[min(480px,50vh)] overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">
                  {JSON.stringify(snapshot.activeConfig.config_json, null, 2)}
                </pre>
              </details>
            )}
          </section>

          {snapshot.domainsPreview && snapshot.domainsPreview.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-800">Domains (preview)</h2>
              <ul className="mt-3 divide-y divide-slate-100 text-sm text-slate-700">
                {snapshot.domainsPreview.map((d) => (
                  <li key={d.domain_code} className="flex justify-between gap-4 py-2">
                    <span className="font-mono text-xs text-slate-600">{d.domain_code}</span>
                    <span className="text-right">{d.label}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {snapshot.lensesPreview && snapshot.lensesPreview.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-800">Lenses (preview)</h2>
              <p className="mt-1 text-xs text-slate-500">
                Interpretation lenses for the unified test (v2); ordered by UI priority.
              </p>
              <ul className="mt-3 divide-y divide-slate-100 text-sm text-slate-700">
                {snapshot.lensesPreview.map((l) => (
                  <li key={l.lens_code} className="flex justify-between gap-4 py-2">
                    <span>
                      <span className="font-mono text-xs text-slate-600">{l.lens_code}</span>
                      <span className="ml-2">{l.label}</span>
                    </span>
                    <span className="shrink-0 text-xs text-slate-500">priority {l.ui_priority}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {snapshot.counts && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-800">Library counts (active config version)</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                  <p className="text-2xl font-bold text-slate-900">{snapshot.counts.biomarkers}</p>
                  <p className="text-xs text-slate-600">Biomarkers</p>
                </li>
                <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                  <p className="text-2xl font-bold text-slate-900">{snapshot.counts.domains}</p>
                  <p className="text-xs text-slate-600">Domains</p>
                </li>
                <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                  <p className="text-2xl font-bold text-slate-900">{snapshot.counts.lenses}</p>
                  <p className="text-xs text-slate-600">Lenses</p>
                </li>
                <li className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                  <p className="text-2xl font-bold text-slate-900">{snapshot.counts.signalPatterns}</p>
                  <p className="text-xs text-slate-600">Signal patterns</p>
                </li>
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
