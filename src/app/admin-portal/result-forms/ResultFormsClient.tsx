"use client";

import Link from "next/link";

type ReportFormRow = {
  id: string;
  name: string;
  type: number;
};

const FORM_TYPE_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: "APX" },
  { value: 2, label: "TAI" },
  { value: 3, label: "WLR" },
];

function typeLabel(type: number) {
  return FORM_TYPE_OPTIONS.find((t) => t.value === type)?.label ?? `Type ${type}`;
}

export function ResultFormsClient({
  initialForms,
}: {
  initialForms: ReportFormRow[];
}) {
  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Result forms</h1>
        <p className="mt-1 text-sm text-slate-600">
          These are the canonical report forms configured for each panel type (APX, TAI, WLR).
          Use <strong>Markers</strong> to define global markers, then edit each form to map and order markers.
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">Forms</h2>
        {initialForms.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No forms found. After running migrations, there should be one form for each panel type (APX, TAI, WLR).
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {initialForms.map((form) => (
              <li key={form.id} className="py-2">
                <Link
                  href={`/admin-portal/result-forms/${form.id}/edit`}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 hover:border-brand/40 hover:bg-slate-50"
                >
                  <div>
                    <p className="font-medium text-slate-800">{form.name}</p>
                    <p className="text-xs text-slate-500">Type: {typeLabel(form.type)}</p>
                  </div>
                  <span className="text-xs font-semibold text-brand">Edit</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

