"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/Spinner";

type ProviderRow = { id: string; full_name: string | null; role: string };

export function AdminDashboardClient({
  partnerName,
  providers,
}: {
  partnerName: string;
  providers: ProviderRow[];
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    partner_name: "",
    partner_slug: "",
    email: "",
    password: "",
    full_name: "",
  });
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState<"ok" | "error" | null>(null);
  const [createErrorText, setCreateErrorText] = useState<string | null>(null);
  const [passwordForm, setPasswordForm] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordMessage, setPasswordMessage] = useState<"ok" | "error" | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

  async function handleCreateProvider(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateMessage(null);
    setCreateErrorText(null);
    const res = await fetch("/api/admin/create-provider", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        partner_name: form.partner_name.trim(),
        partner_slug: form.partner_slug.trim() || undefined,
        email: form.email.trim(),
        password: form.password,
        full_name: form.full_name.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setCreating(false);
    if (res.ok && data.ok) {
      setCreateMessage("ok");
      setForm({
        partner_name: "",
        partner_slug: "",
        email: "",
        password: "",
        full_name: "",
      });
      router.refresh();
    } else {
      setCreateMessage("error");
      setCreateErrorText(typeof data?.error === "string" ? data.error : "Create failed");
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword || passwordForm.newPassword.length < 6) {
      setPasswordMessage("error");
      return;
    }
    setPasswordLoading(true);
    setPasswordMessage(null);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword });
    setPasswordLoading(false);
    setPasswordMessage(error ? "error" : "ok");
    if (!error) setPasswordForm({ newPassword: "", confirmPassword: "" });
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/admin-portal";
  }

  return (
    <div className="mt-8 space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold text-slate-800">Create partner & primary provider</h2>
        <p className="mt-1 text-sm text-slate-600">
          Create a new partner organization and its first provider account. The provider will sign in at the provider portal and can manage branding later.
        </p>
        <form onSubmit={handleCreateProvider} className="mt-4 space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Partner / clinic name</span>
            <input
              type="text"
              value={form.partner_name}
              onChange={(e) => setForm((p) => ({ ...p, partner_name: e.target.value }))}
              required
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Partner slug (optional)</span>
            <input
              type="text"
              value={form.partner_slug}
              onChange={(e) => setForm((p) => ({ ...p, partner_slug: e.target.value }))}
              placeholder="e.g. demo-clinic"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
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
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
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
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
            <span className="mt-1 block text-xs text-slate-500">Share with the provider; they can change it in the provider portal.</span>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Full name (optional)</span>
            <input
              type="text"
              value={form.full_name}
              onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={creating}
              className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 font-medium text-white disabled:opacity-50"
            >
              {creating ? <Spinner size="sm" className="border-white/30 border-t-white" /> : null}
              Create provider
            </button>
            {createMessage === "ok" && (
              <span className="text-sm text-green-600">Provider created.</span>
            )}
            {createMessage === "error" && createErrorText && (
              <span className="text-sm text-red-600">{createErrorText}</span>
            )}
          </div>
        </form>
        <p className="mt-3 text-xs text-slate-500">
          Share with new providers: they sign in at <strong>/provider-portal</strong> (your domain + this path).
        </p>
      </section>

      {providers.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-slate-800">Providers</h2>
          <ul className="mt-3 space-y-2">
            {providers.map((p) => (
              <li key={p.id} className="flex items-center justify-between text-sm">
                <span className="text-slate-700">{p.full_name || p.id}</span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">provider</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold text-slate-800">Change your password</h2>
        <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">New password</span>
            <input
              type="password"
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
              minLength={6}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Confirm new password</span>
            <input
              type="password"
              value={passwordForm.confirmPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              minLength={6}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={passwordLoading}
              className="flex items-center gap-2 rounded-lg bg-slate-700 px-4 py-2 font-medium text-white disabled:opacity-50"
            >
              {passwordLoading ? <Spinner size="sm" className="border-white/30 border-t-white" /> : null}
              Update password
            </button>
            {passwordMessage === "ok" && (
              <span className="text-sm text-green-600">Password updated.</span>
            )}
            {passwordMessage === "error" && (
              <span className="text-sm text-red-600">Failed or passwords don&apos;t match.</span>
            )}
          </div>
        </form>
      </section>

      <div className="flex justify-between border-t border-slate-200 pt-6">
        <a href="/app" className="text-sm font-medium text-brand hover:underline">
          ← Back to app
        </a>
        <button
          type="button"
          onClick={handleSignOut}
          className="text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
