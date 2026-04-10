"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";
import { cn } from "@/lib/cn";

type AdminRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  partner_id: string | null;
  status: "invited" | "active";
};

export function AdminInviteAdminSection({ currentUserId }: { currentUserId: string }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [full_name, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editRow, setEditRow] = useState<AdminRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const loadAdmins = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const res = await fetch("/api/admin/admins");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdmins([]);
        setListError(typeof data.error === "string" ? data.error : "Failed to load administrators.");
        return;
      }
      setAdmins(Array.isArray(data.users) ? data.users : []);
    } catch {
      setAdmins([]);
      setListError("Failed to load administrators.");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!expanded) return;
    void loadAdmins();
  }, [expanded, loadAdmins]);

  async function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const em = email.trim();
    if (!em) {
      setError("Email is required.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/invite-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: em,
          full_name: full_name.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(typeof data?.error === "string" ? data.error : "Invite failed.");
        setSubmitting(false);
        return;
      }
      setFullName("");
      setEmail("");
      setInviteOpen(false);
      setSubmitting(false);
      setExpanded(true);
      void loadAdmins();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invite failed.");
      setSubmitting(false);
    }
  }

  function openEdit(row: AdminRow) {
    setEditError(null);
    setEditRow(row);
    setEditName(row.full_name?.trim() || "");
    setEditEmail(row.email?.trim() || "");
    setEditOpen(true);
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow) return;
    const name = editName.trim();
    const em = editEmail.trim().toLowerCase();
    if (!name) {
      setEditError("Name is required.");
      return;
    }
    if (!em) {
      setEditError("Email is required.");
      return;
    }
    setEditSubmitting(true);
    setEditError(null);
    try {
      const payload: { full_name: string; email?: string } = { full_name: name };
      if (em !== (editRow.email ?? "").toLowerCase()) {
        payload.email = em;
      }
      const res = await fetch(`/api/admin/admins/${encodeURIComponent(editRow.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setEditError(typeof data.error === "string" ? data.error : "Update failed.");
        setEditSubmitting(false);
        return;
      }
      setEditOpen(false);
      setEditRow(null);
      setEditSubmitting(false);
      void loadAdmins();
      router.refresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Update failed.");
      setEditSubmitting(false);
    }
  }

  async function handleDelete(row: AdminRow) {
    const label = row.full_name?.trim() || row.email || "this administrator";
    if (
      !window.confirm(
        `Remove ${label} from the admin team? They will no longer be able to sign in. This cannot be undone.`
      )
    ) {
      return;
    }
    setDeleteId(row.id);
    setListError(null);
    try {
      const res = await fetch(`/api/admin/admins/${encodeURIComponent(row.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(typeof data.error === "string" ? data.error : "Could not remove administrator.");
        setDeleteId(null);
        return;
      }
      if (editOpen && editRow?.id === row.id) {
        setEditOpen(false);
        setEditRow(null);
      }
      setDeleteId(null);
      void loadAdmins();
      router.refresh();
    } catch {
      setListError("Could not remove administrator.");
      setDeleteId(null);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-stretch gap-2 border-b border-slate-100 p-4 sm:p-5">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none ring-brand focus-visible:ring-2 focus-visible:ring-offset-2"
          aria-expanded={expanded}
        >
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-900">Admin team</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {expanded
                ? "Click to collapse this section."
                : "View, invite, and manage administrators — click to expand."}
            </p>
          </div>
          <svg
            className={cn("h-5 w-5 shrink-0 text-slate-500 transition-transform", expanded && "rotate-180")}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            aria-hidden
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setInviteOpen(true);
          }}
          className="shrink-0 self-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Invite admin
        </button>
      </div>

      {expanded && (
        <div className="space-y-4 p-4 pt-2 sm:px-5 sm:pb-5">
          <p className="text-sm text-slate-600">
            Invite new admins with the same email link flow as providers. Edit or remove accounts below.
          </p>

          {listError && <p className="text-sm text-red-600">{listError}</p>}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            {listLoading ? (
              <div className="flex justify-center py-10">
                <Spinner />
              </div>
            ) : admins.length === 0 ? (
              <p className="p-4 text-sm text-slate-600">No administrators found.</p>
            ) : (
              <table className="w-full min-w-[32rem] text-left text-sm text-slate-800">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {admins.map((row) => (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-medium">{row.full_name || "—"}</td>
                      <td className="px-4 py-3 text-slate-600">
                        <span className="break-all">{row.email || "—"}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            row.status === "active"
                              ? "rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800"
                              : "rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800"
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="text-xs font-medium text-brand hover:underline"
                          >
                            Edit
                          </button>
                          {row.id !== currentUserId ? (
                            <button
                              type="button"
                              disabled={deleteId === row.id}
                              onClick={() => void handleDelete(row)}
                              className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                            >
                              {deleteId === row.id ? "Removing…" : "Remove"}
                            </button>
                          ) : (
                            <span
                              className="text-xs text-slate-400"
                              title="You cannot remove your own account here"
                            >
                              —
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => e.target === e.currentTarget && setInviteOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-admin-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="invite-admin-title" className="text-lg font-semibold text-slate-900">
              Invite admin
            </h2>
            <form onSubmit={handleInviteSubmit} className="mt-4 space-y-4">
              {error && <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{error}</p>}
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Full name (optional)</span>
                <input
                  type="text"
                  value={full_name}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting && <Spinner size="sm" className="border-white/30 border-t-white" />}
                  Send invite
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editOpen && editRow && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => e.target === e.currentTarget && setEditOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-admin-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="edit-admin-title" className="text-lg font-semibold text-slate-900">
              Edit administrator
            </h2>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              {editError && <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{editError}</p>}
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Full name</span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Email</span>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditOpen(false);
                    setEditRow(null);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {editSubmitting && <Spinner size="sm" className="border-white/30 border-t-white" />}
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
