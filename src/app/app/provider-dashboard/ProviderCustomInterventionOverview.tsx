import Link from "next/link";

export type ProviderCustomInterventionOverviewData = {
  modalities: { modality_key: string; label: string; is_enabled: boolean }[];
  offerings: { id: string; name: string; modality_key: string; visibility: string; status: string }[];
  ingredients: { id: string; name: string; ingredient_type: string | null; status: string }[];
  uploads: { id: string; file_name: string; document_type: string; visibility: string; status: string }[];
  /** When tables are missing or query failed, hide detail and show a short notice. */
  loadError: string | null;
};

function EmptyRow({ message }: { message: string }) {
  return <p className="py-2 text-xs text-slate-500">{message}</p>;
}

export function ProviderCustomInterventionOverview({ data }: { data: ProviderCustomInterventionOverviewData }) {
  const { modalities, offerings, ingredients, uploads, loadError } = data;

  return (
    <section className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm ring-1 ring-slate-900/[0.04]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Custom intervention library</p>
          <p className="mt-0.5 text-xs text-slate-600">
            Read-only snapshot of what your organization has configured for drafts and context (not patient catalog
            browsing).
          </p>
        </div>
        <Link
          href="/admin-portal/custom-intervention-information"
          className="shrink-0 text-xs font-medium text-slate-900 hover:underline"
        >
          Edit details →
        </Link>
      </div>

      {loadError ? (
        <p className="mt-3 rounded-lg border border-amber-100 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
          {loadError}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Modalities</h3>
          {modalities.length === 0 ? (
            <EmptyRow message="None yet." />
          ) : (
            <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-100 text-sm">
              {modalities.map((m) => (
                <li key={m.modality_key} className="flex items-center justify-between gap-2 px-2 py-1.5">
                  <span className="min-w-0 truncate text-slate-800">{m.label}</span>
                  <span className="shrink-0 text-[11px] text-slate-500">{m.is_enabled ? "On" : "Off"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Offerings</h3>
          {offerings.length === 0 ? (
            <EmptyRow message="None yet." />
          ) : (
            <ul className="mt-1.5 max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100 text-sm">
              {offerings.map((o) => (
                <li key={o.id} className="px-2 py-1.5">
                  <p className="truncate font-medium text-slate-800">{o.name}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {o.modality_key} · {o.status} · {o.visibility}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ingredients</h3>
          {ingredients.length === 0 ? (
            <EmptyRow message="None yet." />
          ) : (
            <ul className="mt-1.5 max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100 text-sm">
              {ingredients.map((i) => (
                <li key={i.id} className="px-2 py-1.5">
                  <p className="truncate font-medium text-slate-800">{i.name}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {i.ingredient_type ? `${i.ingredient_type} · ` : ""}
                    {i.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Uploads</h3>
          {uploads.length === 0 ? (
            <EmptyRow message="None yet." />
          ) : (
            <ul className="mt-1.5 max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-100 text-sm">
              {uploads.map((u) => (
                <li key={u.id} className="px-2 py-1.5">
                  <p className="truncate text-slate-800">{u.file_name}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {u.document_type} · {u.visibility} · {u.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
