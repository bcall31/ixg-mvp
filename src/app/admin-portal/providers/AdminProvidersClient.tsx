"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";

type PartnerRow = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  primary_color: string;
  accent_color: string | null;
};

export function AdminProvidersClient({
  partners,
}: {
  partners: PartnerRow[];
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [form, setForm] = useState({
    partner_name: "",
    partner_slug: "",
    email: "",
    password: "",
  });
  const [userForm, setUserForm] = useState({
    full_name: "",
    email: "",
    password: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userError, setUserError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<"name" | "created">("name");

  const filteredAndSortedPartners = useMemo(() => {
    const term = search.trim().toLowerCase();
    let rows = partners;
    if (term) {
      rows = rows.filter((p) => {
        const name = p.name.toLowerCase();
        const slug = p.slug.toLowerCase();
        return name.includes(term) || slug.includes(term);
      });
    }
    const sorted = [...rows];
    if (sortKey === "name") {
      sorted.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    }
    // sortKey === "created": keep original order from server (newest first)
    return sorted;
  }, [partners, search, sortKey]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const name = form.partner_name.trim();
    const slug = form.partner_slug.trim();
    if (!name) {
      setError("Provider / clinic name is required.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/create-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partner_name: name,
          partner_slug: slug || undefined,
          email: form.email.trim(),
          password: form.password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(typeof data?.error === "string" ? data.error : "Failed to create provider organization.");
        setSubmitting(false);
        return;
      }
      setForm({ partner_name: "", partner_slug: "", email: "", password: "" });
      setModalOpen(false);
      setSubmitting(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create provider.");
      setSubmitting(false);
    }
  }

  async function handleUserSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUserError(null);
    if (!activePartnerId) {
      setUserError("No provider organization selected.");
      return;
    }
    const fullName = userForm.full_name.trim();
    if (!fullName) {
      setUserError("Full name is required.");
      return;
    }
    setUserSubmitting(true);
    try {
      const res = await fetch("/api/admin/create-partner-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partner_id: activePartnerId,
          full_name: fullName,
          email: userForm.email.trim(),
          password: userForm.password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setUserError(
          typeof data?.error === "string" ? data.error : "Failed to create provider user."
        );
        setUserSubmitting(false);
        return;
      }
      setUserForm({ full_name: "", email: "", password: "" });
      setUserModalOpen(false);
      setActivePartnerId(null);
      setUserSubmitting(false);
      router.refresh();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Failed to create provider user.");
      setUserSubmitting(false);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Provider organizations</h2>
              <p className="mt-1 text-sm text-slate-600">
                Each provider organization has its own branding and primary provider. Creating a new provider also creates its primary provider account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setModalOpen(true);
              }}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Add provider organization
            </button>
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or slug…"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 sm:w-56"
              />
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as "name" | "created")}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
              >
                <option value="name">Sort: Name</option>
                <option value="created">Sort: Newest first</option>
              </select>
            </div>
          </div>
        </div>
        {filteredAndSortedPartners.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No providers yet. Use &ldquo;Add provider organization&rdquo; to create your first provider.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50">
            {filteredAndSortedPartners.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-slate-800"
              >
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-xs text-slate-500">Slug: {p.slug}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUserError(null);
                      setActivePartnerId(p.id);
                      setUserModalOpen(true);
                    }}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Add provider user
                  </button>
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    provider org
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-provider-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="add-provider-title" className="text-lg font-semibold text-slate-900">
              Add provider organization and user
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Create a provider organization and its primary provider account. Share the sign-in URL and temporary password with them.
            </p>
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {error && (
                <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</p>
              )}
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Provider / clinic name</span>
                <input
                  type="text"
                  value={form.partner_name}
                  onChange={(e) => setForm((p) => ({ ...p, partner_name: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  placeholder="e.g. Summit Health Clinic"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Provider slug (optional)</span>
                <input
                  type="text"
                  value={form.partner_slug}
                  onChange={(e) => setForm((p) => ({ ...p, partner_slug: e.target.value }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  placeholder="e.g. summit-health"
                />
                <span className="mt-1 block text-xs text-slate-500">
                  Used in internal URLs. Leave blank to auto-generate from the name.
                </span>
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  placeholder="name@example.com"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Temporary password</span>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  required
                  minLength={6}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
                <span className="mt-1 block text-xs text-slate-500">
                  Minimum 6 characters. Providers can change this after signing in.
                </span>
              </label>
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {submitting && (
                    <Spinner size="sm" className="border-white/30 border-t-white" />
                  )}
                  Add provider
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => e.target === e.currentTarget && setUserModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-provider-user-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="add-provider-user-title" className="text-lg font-semibold text-slate-900">
              Add provider user
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Create an additional provider user for this organization. Share the sign-in URL and
              temporary password with them.
            </p>
            <form onSubmit={handleUserSubmit} className="mt-4 space-y-4">
              {userError && (
                <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{userError}</p>
              )}
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Full name</span>
                <input
                  type="text"
                  value={userForm.full_name}
                  onChange={(e) => setUserForm((p) => ({ ...p, full_name: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  placeholder="e.g. Dr. Jane Doe"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Email</span>
                <input
                  type="email"
                  value={userForm.email}
                  onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  placeholder="name@example.com"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Temporary password</span>
                <input
                  type="password"
                  value={userForm.password}
                  onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
                  required
                  minLength={6}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
                <span className="mt-1 block text-xs text-slate-500">
                  Minimum 6 characters. Providers can change this after signing in.
                </span>
              </label>
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={userSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {userSubmitting && (
                    <Spinner size="sm" className="border-white/30 border-t-white" />
                  )}
                  Add provider user
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

