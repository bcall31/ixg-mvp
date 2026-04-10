"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";

type PartnerRow = { id: string; name: string; slug: string };

type IndividualRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  partner_id: string | null;
  status: "invited" | "active";
};

export function AdminIndividualsClient({ partners }: { partners: PartnerRow[] }) {
  const router = useRouter();
  const [filterPartnerId, setFilterPartnerId] = useState<string>("");
  const [individuals, setIndividuals] = useState<IndividualRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [activeIndividual, setActiveIndividual] = useState<IndividualRow | null>(null);
  const [form, setForm] = useState({
    partner_id: "",
    full_name: "",
    email: "",
  });
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPartnerId, setEditPartnerId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const partnerById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const loadIndividuals = useCallback(async () => {
    setLoading(true);
    try {
      const q = filterPartnerId ? `?partner_id=${encodeURIComponent(filterPartnerId)}` : "";
      const res = await fetch(`/api/admin/individuals${q}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIndividuals([]);
        setError(typeof data.error === "string" ? data.error : "Failed to load individuals.");
        return;
      }
      setIndividuals(Array.isArray(data.individuals) ? data.individuals : []);
      setError(null);
    } catch {
      setIndividuals([]);
      setError("Failed to load individuals.");
    } finally {
      setLoading(false);
    }
  }, [filterPartnerId]);

  useEffect(() => {
    void loadIndividuals();
  }, [loadIndividuals]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.partner_id) {
      setError("Select a provider organization.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/individuals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partner_id: form.partner_id,
          email: form.email.trim(),
          full_name: form.full_name.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(typeof data.error === "string" ? data.error : "Failed to create individual.");
        setSubmitting(false);
        return;
      }
      setForm({ partner_id: "", full_name: "", email: "" });
      setCreateOpen(false);
      setSubmitting(false);
      router.refresh();
      void loadIndividuals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create individual.");
      setSubmitting(false);
    }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeIndividual) return;
    setError(null);
    const name = editName.trim();
    const email = editEmail.trim().toLowerCase();
    if (!name) {
      setError("Name is required.");
      return;
    }
    if (!editPartnerId) {
      setError("Select a provider organization.");
      return;
    }
    if (!email) {
      setError("Email is required.");
      return;
    }
    setSubmitting(true);
    try {
      const payload: { full_name: string; email?: string; partner_id?: string } = { full_name: name };
      if (email !== (activeIndividual.email ?? "").toLowerCase()) {
        payload.email = email;
      }
      if (editPartnerId !== activeIndividual.partner_id) {
        payload.partner_id = editPartnerId;
      }
      const res = await fetch(`/api/admin/individuals/${activeIndividual.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(typeof data.error === "string" ? data.error : "Failed to update.");
        setSubmitting(false);
        return;
      }
      setEditOpen(false);
      setActiveIndividual(null);
      setSubmitting(false);
      router.refresh();
      void loadIndividuals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update.");
      setSubmitting(false);
    }
  }

  async function handleDelete(p: IndividualRow) {
    if (!window.confirm(`Remove ${p.full_name || p.email || p.id}? This cannot be undone.`)) return;
    setError(null);
    try {
      const res = await fetch(`/api/admin/individuals/${p.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(typeof data.error === "string" ? data.error : "Failed to delete.");
        return;
      }
      router.refresh();
      void loadIndividuals();
    } catch {
      setError("Failed to delete.");
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600">Filter by provider</label>
          <select
            value={filterPartnerId}
            onChange={(e) => setFilterPartnerId(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">All organizations</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setForm((f) => ({ ...f, partner_id: filterPartnerId || f.partner_id }));
            setCreateOpen(true);
          }}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white"
        >
          Add individual
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm text-slate-800">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Organization</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  <Spinner className="mx-auto" />
                </td>
              </tr>
            ) : individuals.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No individuals found for this filter.
                </td>
              </tr>
            ) : (
              individuals.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{p.full_name || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{p.email || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {p.partner_id ? partnerById.get(p.partner_id)?.name ?? p.partner_id : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        p.status === "active"
                          ? "rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800"
                          : "rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800"
                      }
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setActiveIndividual(p);
                        setEditName(p.full_name || "");
                        setEditEmail(p.email ?? "");
                        setEditPartnerId(p.partner_id ?? "");
                        setEditOpen(true);
                      }}
                      className="mr-2 text-brand hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Add individual</h2>
            <p className="mt-1 text-sm text-slate-600">
              Sends an invite email so they can set a password and use the patient portal under the selected organization.
            </p>
            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Provider organization</label>
                <select
                  required
                  value={form.partner_id}
                  onChange={(e) => setForm((f) => ({ ...f, partner_id: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select…</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Full name</label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(false);
                    setError(null);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {submitting ? "Sending…" : "Send invite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editOpen && activeIndividual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Edit individual</h2>
            <p className="mt-1 text-sm text-slate-600">Update name, email, or organization.</p>
            <form onSubmit={handleEdit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Provider organization</label>
                <select
                  required
                  value={editPartnerId}
                  onChange={(e) => setEditPartnerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select…</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Full name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Email</label>
                <input
                  required
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditOpen(false);
                    setActiveIndividual(null);
                    setError(null);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {submitting ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
