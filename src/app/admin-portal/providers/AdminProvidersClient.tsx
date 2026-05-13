"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";

type ProviderUserRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  partner_id: string | null;
  status: "invited" | "active";
};

type PartnerRow = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  primary_color: string;
  accent_color: string | null;
  cta_consult_url: string | null;
  cta_retest_url: string | null;
  enabled_modules: string[] | null;
  provider_type_key?: string | null;
};

type ProviderTypeRow = {
  key: string;
  label: string;
  sort_order: number;
  is_active: boolean;
};

export function AdminProvidersClient({
  partners,
  providerTypes,
  schemaWarning,
}: {
  partners: PartnerRow[];
  providerTypes: ProviderTypeRow[];
  /** Shown when DB schema lags (e.g. migration 031 not applied on prod). */
  schemaWarning?: string | null;
}) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [form, setForm] = useState({
    partner_name: "",
    partner_slug: "",
    email: "",
    provider_type_key: "",
  });
  const [userForm, setUserForm] = useState({
    full_name: "",
    email: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userError, setUserError] = useState<string | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editPartner, setEditPartner] = useState<PartnerRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    slug: "",
    provider_type_key: "",
    logo_url: "",
    primary_color: "#ffffff",
    accent_color: "",
    cta_consult_url: "",
    cta_retest_url: "",
    enabled_modules: "",
  });
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [manageUsersOpen, setManageUsersOpen] = useState(false);
  const [manageUsersPartnerId, setManageUsersPartnerId] = useState<string | null>(null);
  const [manageUsersPartnerName, setManageUsersPartnerName] = useState("");
  const [providerUsers, setProviderUsers] = useState<ProviderUserRow[]>([]);
  const [providerUsersLoading, setProviderUsersLoading] = useState(false);
  const [providerUsersError, setProviderUsersError] = useState<string | null>(null);
  const [editProvUserOpen, setEditProvUserOpen] = useState(false);
  const [activeProvUser, setActiveProvUser] = useState<ProviderUserRow | null>(null);
  const [editProvName, setEditProvName] = useState("");
  const [editProvEmail, setEditProvEmail] = useState("");
  const [editProvPartnerId, setEditProvPartnerId] = useState("");
  const [editProvSubmitting, setEditProvSubmitting] = useState(false);
  const [editProvError, setEditProvError] = useState<string | null>(null);
  const [deleteProvUserId, setDeleteProvUserId] = useState<string | null>(null);
  const [deleteOrgSlugConfirm, setDeleteOrgSlugConfirm] = useState("");
  const [deleteOrgSubmitting, setDeleteOrgSubmitting] = useState(false);
  const [deleteOrgError, setDeleteOrgError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<"name" | "created">("name");

  const partnerById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const loadProviderUsers = useCallback(async (partnerId: string) => {
    setProviderUsersLoading(true);
    setProviderUsersError(null);
    try {
      const res = await fetch(
        `/api/admin/provider-users?partner_id=${encodeURIComponent(partnerId)}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProviderUsers([]);
        setProviderUsersError(
          typeof data.error === "string" ? data.error : "Failed to load provider users."
        );
        return;
      }
      setProviderUsers(Array.isArray(data.users) ? data.users : []);
    } catch {
      setProviderUsers([]);
      setProviderUsersError("Failed to load provider users.");
    } finally {
      setProviderUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (manageUsersOpen && manageUsersPartnerId) {
      void loadProviderUsers(manageUsersPartnerId);
    }
  }, [manageUsersOpen, manageUsersPartnerId, loadProviderUsers]);

  function openManageUsers(p: PartnerRow) {
    setProviderUsersError(null);
    setManageUsersPartnerId(p.id);
    setManageUsersPartnerName(p.name);
    setManageUsersOpen(true);
  }

  async function handleEditProvUser(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProvUser) return;
    setEditProvError(null);
    const name = editProvName.trim();
    const email = editProvEmail.trim().toLowerCase();
    if (!name) {
      setEditProvError("Name is required.");
      return;
    }
    if (!editProvPartnerId) {
      setEditProvError("Select a provider organization.");
      return;
    }
    if (!email) {
      setEditProvError("Email is required.");
      return;
    }
    setEditProvSubmitting(true);
    try {
      const payload: { full_name: string; email?: string; partner_id?: string } = { full_name: name };
      if (email !== (activeProvUser.email ?? "").toLowerCase()) {
        payload.email = email;
      }
      if (editProvPartnerId !== activeProvUser.partner_id) {
        payload.partner_id = editProvPartnerId;
      }
      const res = await fetch(`/api/admin/provider-users/${activeProvUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setEditProvError(typeof data.error === "string" ? data.error : "Failed to update.");
        setEditProvSubmitting(false);
        return;
      }
      setEditProvUserOpen(false);
      setActiveProvUser(null);
      setEditProvSubmitting(false);
      if (manageUsersPartnerId) void loadProviderUsers(manageUsersPartnerId);
      router.refresh();
    } catch (err) {
      setEditProvError(err instanceof Error ? err.message : "Failed to update.");
      setEditProvSubmitting(false);
    }
  }

  async function handleDeleteProviderUser(u: ProviderUserRow) {
    const label = u.full_name?.trim() || u.email?.trim() || "this provider";
    if (
      !window.confirm(
        `Remove ${label} from this organization? They will no longer be able to sign in. This cannot be undone.`
      )
    ) {
      return;
    }
    setDeleteProvUserId(u.id);
    setProviderUsersError(null);
    try {
      const res = await fetch(`/api/admin/provider-users/${encodeURIComponent(u.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProviderUsersError(typeof data.error === "string" ? data.error : "Could not remove user.");
        setDeleteProvUserId(null);
        return;
      }
      if (editProvUserOpen && activeProvUser?.id === u.id) {
        setEditProvUserOpen(false);
        setActiveProvUser(null);
      }
      setDeleteProvUserId(null);
      if (manageUsersPartnerId) void loadProviderUsers(manageUsersPartnerId);
      router.refresh();
    } catch {
      setProviderUsersError("Could not remove user.");
      setDeleteProvUserId(null);
    }
  }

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
    const providerTypeKey = form.provider_type_key.trim();
    if (!name) {
      setError("Provider / clinic name is required.");
      return;
    }
    if (!providerTypeKey) {
      setError("Provider type is required.");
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
          provider_type_key: providerTypeKey,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(typeof data?.error === "string" ? data.error : "Failed to create provider organization.");
        setSubmitting(false);
        return;
      }
      setForm({ partner_name: "", partner_slug: "", email: "", provider_type_key: "" });
      setModalOpen(false);
      setSubmitting(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create provider.");
      setSubmitting(false);
    }
  }

  function openEditPartner(p: PartnerRow) {
    setEditError(null);
    setDeleteOrgError(null);
    setDeleteOrgSlugConfirm("");
    setEditPartner(p);
    setEditForm({
      name: p.name,
      slug: p.slug,
      provider_type_key: p.provider_type_key ?? "",
      logo_url: p.logo_url ?? "",
      primary_color: p.primary_color || "#ffffff",
      accent_color: p.accent_color ?? "",
      cta_consult_url: p.cta_consult_url ?? "",
      cta_retest_url: p.cta_retest_url ?? "",
      enabled_modules: (p.enabled_modules ?? []).join(", "),
    });
    setEditModalOpen(true);
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editPartner) return;
    setEditError(null);
    const name = editForm.name.trim();
    const slug = editForm.slug.trim();
    if (!name) {
      setEditError("Name is required.");
      return;
    }
    if (!slug) {
      setEditError("Slug is required.");
      return;
    }
    const providerTypeKey = editForm.provider_type_key.trim();
    if (!providerTypeKey) {
      setEditError("Provider type is required.");
      return;
    }
    setEditSubmitting(true);
    try {
      const modules = editForm.enabled_modules
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/admin/partners/${editPartner.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          provider_type_key: providerTypeKey,
          logo_url: editForm.logo_url.trim() || null,
          primary_color: editForm.primary_color.trim() || "#ffffff",
          accent_color: editForm.accent_color.trim() || null,
          cta_consult_url: editForm.cta_consult_url.trim() || null,
          cta_retest_url: editForm.cta_retest_url.trim() || null,
          enabled_modules: modules.length ? modules : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setEditError(typeof data?.error === "string" ? data.error : "Failed to update provider.");
        setEditSubmitting(false);
        return;
      }
      setEditModalOpen(false);
      setEditPartner(null);
      setEditSubmitting(false);
      router.refresh();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Failed to update provider.");
      setEditSubmitting(false);
    }
  }

  async function handleDeleteOrganization() {
    if (!editPartner) return;
    setDeleteOrgError(null);
    const partnerId = editPartner.id;
    const partnerSlug = editPartner.slug;
    const partnerName = editPartner.name;
    const typed = deleteOrgSlugConfirm.trim();
    if (typed !== partnerSlug) {
      setDeleteOrgError(`Slug must exactly match "${partnerSlug}".`);
      return;
    }
    if (
      !window.confirm(
        `Permanently delete organization "${partnerName}"?\n\n` +
          "This will remove all provider accounts for this org and delete tests, consents, and optimization plans tied to this partner. Patients will be unlinked from the organization (their logins remain). This cannot be undone."
      )
    ) {
      return;
    }
    setDeleteOrgSubmitting(true);
    try {
      const res = await fetch(`/api/admin/partners/${encodeURIComponent(partnerId)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmSlug: typed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setDeleteOrgError(typeof data.error === "string" ? data.error : "Delete failed.");
        setDeleteOrgSubmitting(false);
        return;
      }
      setEditModalOpen(false);
      setEditPartner(null);
      setDeleteOrgSlugConfirm("");
      setDeleteOrgSubmitting(false);
      if (manageUsersOpen && manageUsersPartnerId === partnerId) {
        setManageUsersOpen(false);
        setManageUsersPartnerId(null);
      }
      router.refresh();
    } catch (err) {
      setDeleteOrgError(err instanceof Error ? err.message : "Delete failed.");
      setDeleteOrgSubmitting(false);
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
      setUserForm({ full_name: "", email: "" });
      setUserModalOpen(false);
      const invitedFor = activePartnerId;
      setActivePartnerId(null);
      setUserSubmitting(false);
      if (invitedFor && manageUsersOpen && manageUsersPartnerId === invitedFor) {
        void loadProviderUsers(invitedFor);
      }
      router.refresh();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Failed to create provider user.");
      setUserSubmitting(false);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {schemaWarning ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p className="font-medium">Database / setup notice</p>
          <p className="mt-1 text-amber-900/90">{schemaWarning}</p>
        </div>
      ) : null}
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
                    onClick={() => openEditPartner(p)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => openManageUsers(p)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    View users
                  </button>
                  <Link
                    href={`/admin-portal/custom-intervention-information?partner_id=${encodeURIComponent(p.id)}`}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Custom interventions
                  </Link>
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
              Creates the organization and sends an invite email so the primary provider can set a password and sign in.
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
                <span className="text-sm font-medium text-slate-700">Provider type</span>
                <select
                  value={form.provider_type_key}
                  onChange={(e) => setForm((p) => ({ ...p, provider_type_key: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="" disabled>
                    Select provider type…
                  </option>
                  {providerTypes.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-slate-500">
                  Used to tailor custom intervention information and optimization plan drafts for this organization.
                </span>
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

      {editModalOpen && editPartner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditModalOpen(false);
              setEditPartner(null);
              setDeleteOrgSlugConfirm("");
              setDeleteOrgError(null);
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-provider-title"
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="edit-provider-title" className="text-lg font-semibold text-slate-900">
              Edit provider organization
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Update branding fields and URLs. Slug must stay unique across organizations.
            </p>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3">
              {editError && (
                <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{editError}</p>
              )}
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Name</span>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Slug</span>
                <input
                  type="text"
                  value={editForm.slug}
                  onChange={(e) => setEditForm((f) => ({ ...f, slug: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Provider type</span>
                <select
                  value={editForm.provider_type_key}
                  onChange={(e) => setEditForm((f) => ({ ...f, provider_type_key: e.target.value }))}
                  required
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="" disabled>
                    Select provider type…
                  </option>
                  {providerTypes.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                  {editPartner.provider_type_key &&
                  !providerTypes.some((t) => t.key === editPartner.provider_type_key) ? (
                    <option value={editPartner.provider_type_key}>
                      {editPartner.provider_type_key} (current; not in active catalog — pick an active type to update)
                    </option>
                  ) : null}
                </select>
                <span className="mt-1 block text-xs text-slate-500">
                  Used for custom intervention information and optimization plan drafts.
                </span>
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Logo URL</span>
                <input
                  type="url"
                  value={editForm.logo_url}
                  onChange={(e) => setEditForm((f) => ({ ...f, logo_url: e.target.value }))}
                  placeholder="https://..."
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">Primary color</span>
                  <input
                    type="text"
                    value={editForm.primary_color}
                    onChange={(e) => setEditForm((f) => ({ ...f, primary_color: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">Accent color</span>
                  <input
                    type="text"
                    value={editForm.accent_color}
                    onChange={(e) => setEditForm((f) => ({ ...f, accent_color: e.target.value }))}
                    placeholder="#1d4ed8"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Consult CTA URL</span>
                <input
                  type="url"
                  value={editForm.cta_consult_url}
                  onChange={(e) => setEditForm((f) => ({ ...f, cta_consult_url: e.target.value }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Retest CTA URL</span>
                <input
                  type="url"
                  value={editForm.cta_retest_url}
                  onChange={(e) => setEditForm((f) => ({ ...f, cta_retest_url: e.target.value }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Enabled modules (comma-separated)</span>
                <input
                  type="text"
                  value={editForm.enabled_modules}
                  onChange={(e) => setEditForm((f) => ({ ...f, enabled_modules: e.target.value }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditPartner(null);
                    setDeleteOrgSlugConfirm("");
                    setDeleteOrgError(null);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {editSubmitting && (
                    <Spinner size="sm" className="border-white/30 border-t-white" />
                  )}
                  Save
                </button>
              </div>
            </form>

            <div className="mt-8 border-t border-red-200 pt-5">
              <h3 className="text-sm font-semibold text-red-900">Danger zone</h3>
              <p className="mt-1 text-xs leading-relaxed text-red-800/90">
                Deletes this provider organization and every provider account under it. Patient accounts stay, but
                their <span className="font-medium">partner_id</span> is cleared. Any tests, results, consents, and
                optimization plans scoped to this partner are removed by the database (cascade). Type the organization
                slug <span className="font-mono font-medium">{editPartner.slug}</span> to enable delete.
              </p>
              {deleteOrgError ? (
                <p className="mt-2 rounded-md bg-red-50 p-2 text-xs text-red-700">{deleteOrgError}</p>
              ) : null}
              <label className="mt-3 block">
                <span className="text-xs font-medium text-red-900">Confirm slug</span>
                <input
                  type="text"
                  value={deleteOrgSlugConfirm}
                  onChange={(e) => setDeleteOrgSlugConfirm(e.target.value)}
                  autoComplete="off"
                  className="mt-1 block w-full rounded-lg border border-red-200 bg-white px-3 py-2 font-mono text-sm text-slate-900"
                  placeholder={editPartner.slug}
                />
              </label>
              <button
                type="button"
                disabled={
                  deleteOrgSubmitting ||
                  deleteOrgSlugConfirm.trim() !== editPartner.slug ||
                  editSubmitting
                }
                onClick={() => void handleDeleteOrganization()}
                className="mt-3 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleteOrgSubmitting ? "Deleting…" : "Delete organization"}
              </button>
            </div>
          </div>
        </div>
      )}

      {manageUsersOpen && manageUsersPartnerId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => e.target === e.currentTarget && setManageUsersOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="provider-users-title"
        >
          <div
            className="flex max-h-[min(90vh,900px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 border-b border-slate-100 px-6 py-5">
              <h2 id="provider-users-title" className="text-lg font-semibold text-slate-900">
                Provider users — {manageUsersPartnerName}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Accounts that can sign in to the provider portal for this organization. You can change name, email, or
                move a user to another organization.
              </p>
              {providerUsersError && (
                <p className="mt-3 text-sm text-red-600">{providerUsersError}</p>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                {providerUsersLoading ? (
                  <div className="flex justify-center py-12">
                    <Spinner />
                  </div>
                ) : providerUsers.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">
                    No provider users yet. Use &ldquo;Add provider user&rdquo;.
                  </p>
                ) : (
                  <table className="w-full min-w-[36rem] table-fixed text-left text-sm text-slate-800">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                      <tr>
                        <th className="min-w-0 w-[26%] px-4 py-3">Name</th>
                        <th className="min-w-0 w-[38%] px-4 py-3">Email</th>
                        <th className="min-w-0 w-[16%] px-4 py-3">Status</th>
                        <th className="min-w-0 w-[20%] px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {providerUsers.map((u) => (
                        <tr key={u.id} className="border-t border-slate-100">
                          <td className="min-w-0 overflow-hidden px-4 py-3 font-medium align-top">
                            <span
                              className="block truncate"
                              title={u.full_name || undefined}
                            >
                              {u.full_name || "—"}
                            </span>
                          </td>
                          <td className="min-w-0 px-4 py-3 align-top text-slate-600">
                            <span className="block break-all">{u.email || "—"}</span>
                          </td>
                          <td className="min-w-0 px-4 py-3 align-top">
                            <span
                              className={
                                u.status === "active"
                                  ? "rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800"
                                  : "rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800"
                              }
                            >
                              {u.status}
                            </span>
                          </td>
                          <td className="min-w-0 px-4 py-3 text-right align-top">
                            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditProvError(null);
                                  setActiveProvUser(u);
                                  setEditProvName(u.full_name || "");
                                  setEditProvEmail(u.email ?? "");
                                  setEditProvPartnerId(u.partner_id ?? manageUsersPartnerId);
                                  setEditProvUserOpen(true);
                                }}
                                className="text-xs font-medium text-brand hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={deleteProvUserId === u.id}
                                onClick={() => void handleDeleteProviderUser(u)}
                                className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                              >
                                {deleteProvUserId === u.id ? "Removing…" : "Remove"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-100 px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setManageUsersOpen(false);
                  setManageUsersPartnerId(null);
                }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setUserError(null);
                  setActivePartnerId(manageUsersPartnerId);
                  setUserModalOpen(true);
                }}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Add provider user
              </button>
            </div>
          </div>
        </div>
      )}

      {editProvUserOpen && activeProvUser && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => e.target === e.currentTarget && setEditProvUserOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-provider-user-title"
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="edit-provider-user-title" className="text-lg font-semibold text-slate-900">
              Edit provider user
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Organization: {partnerById.get(editProvPartnerId)?.name ?? editProvPartnerId}
            </p>
            <form onSubmit={handleEditProvUser} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Provider organization</label>
                <select
                  required
                  value={editProvPartnerId}
                  onChange={(e) => setEditProvPartnerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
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
                  value={editProvName}
                  onChange={(e) => setEditProvName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Email</label>
                <input
                  required
                  type="email"
                  value={editProvEmail}
                  onChange={(e) => setEditProvEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {editProvError && <p className="text-sm text-red-600">{editProvError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditProvUserOpen(false);
                    setActiveProvUser(null);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editProvSubmitting}
                  className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {editProvSubmitting ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {userModalOpen && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center bg-black/40 p-4"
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
              Sends an invite email so they can set a password and access the provider portal.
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

