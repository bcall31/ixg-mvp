"use client";

import { useState, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";

type PartnerRow = {
  id: string;
  name: string | null;
  logo_url: string | null;
  primary_color: string | null;
  accent_color: string | null;
  cta_consult_url: string | null;
  cta_retest_url: string | null;
  enabled_modules: string[] | null;
} | null;

export function ProviderDashboardClient({ partner }: { partner: PartnerRow }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<"ok" | "error" | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [partnerForm, setPartnerForm] = useState({
    name: partner?.name ?? "",
    logo_url: partner?.logo_url ?? "",
    primary_color: partner?.primary_color ?? "#2563eb",
    accent_color: partner?.accent_color ?? "",
    cta_consult_url: partner?.cta_consult_url ?? "",
    cta_retest_url: partner?.cta_retest_url ?? "",
    enabled_modules: (partner?.enabled_modules ?? []).join(", "),
  });
  const [passwordForm, setPasswordForm] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordMessage, setPasswordMessage] = useState<"ok" | "error" | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

  useEffect(() => {
    if (!partner) return;
    setPartnerForm({
      name: partner.name ?? "",
      logo_url: partner.logo_url ?? "",
      primary_color: partner.primary_color ?? "#2563eb",
      accent_color: partner.accent_color ?? "#1d4ed8",
      cta_consult_url: partner.cta_consult_url ?? "",
      cta_retest_url: partner.cta_retest_url ?? "",
      enabled_modules: (partner.enabled_modules ?? []).join(", "),
    });
  }, [partner]);

  function extractStoragePathFromUrl(url: string | null): string | null {
    if (!url) return null;
    try {
      const u = new URL(url);
      const idx = u.pathname.indexOf("/object/public/");
      if (idx === -1) return null;
      const after = u.pathname.slice(idx + "/object/public/".length);
      const parts = after.split("/");
      const bucketId = parts.shift();
      if (bucketId !== "provider-assets") return null;
      return parts.join("/");
    } catch {
      return null;
    }
  }

  async function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !partner) return;
    setUploadingLogo(true);
    setLogoError(null);
    const supabase = createClient();
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `logos/${partner.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("provider-assets")
        .upload(path, file, {
          cacheControl: "3600",
          upsert: true,
        });
      if (uploadError) {
        setLogoError(uploadError.message || "Logo upload failed. Check your storage bucket.");
        setUploadingLogo(false);
        return;
      }
      // If there was a previous logo in this bucket, remove it so we only keep one per provider
      const previousPath = extractStoragePathFromUrl(partnerForm.logo_url);
      if (previousPath) {
        await supabase.storage.from("provider-assets").remove([previousPath]);
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("provider-assets").getPublicUrl(path);
      setPartnerForm((p) => ({ ...p, logo_url: publicUrl }));
      setUploadingLogo(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Logo upload failed";
      setLogoError(message);
      setUploadingLogo(false);
    }
  }

  async function handlePartnerSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!partner) return;
    setSaving(true);
    setSaveMessage(null);
    const supabase = createClient();
    const modules = partnerForm.enabled_modules
      ? partnerForm.enabled_modules.split(",").map((s) => s.trim()).filter(Boolean)
      : null;
    const { error } = await supabase
      .from("partners")
      .update({
        name: partnerForm.name || null,
        logo_url: partnerForm.logo_url || null,
        primary_color: partnerForm.primary_color || "#2563eb",
        accent_color: partnerForm.accent_color || null,
        cta_consult_url: partnerForm.cta_consult_url || null,
        cta_retest_url: partnerForm.cta_retest_url || null,
        enabled_modules: modules,
        updated_at: new Date().toISOString(),
      })
      .eq("id", partner.id);
    setSaving(false);
    setSaveMessage(error ? "error" : "ok");
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordMessage("error");
      return;
    }
    if (passwordForm.newPassword.length < 6) {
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
    router.push("/provider-portal");
    router.refresh();
  }

  return (
    <div className="mt-8 space-y-8">
      {partner && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-slate-800">Company & branding</h2>
          <p className="mt-1 text-sm text-slate-600">
            Logo, app name, colors, and CTA links for your branded app.
          </p>
          <form onSubmit={handlePartnerSubmit} className="mt-4 space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Company / app name</span>
              <input
                type="text"
                value={partnerForm.name}
                onChange={(e) => setPartnerForm((p) => ({ ...p, name: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Logo</span>
              {partnerForm.logo_url && (
                <div className="mt-2 flex items-center gap-3">
                  <img
                    src={partnerForm.logo_url}
                    alt="Provider logo"
                    className="h-10 w-10 rounded-md border border-slate-200 object-contain bg-white"
                  />
                  <span className="text-xs text-slate-500 break-all">{partnerForm.logo_url}</span>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  className="text-sm"
                />
                <span className="text-xs text-slate-500">
                  PNG or JPG, ideally square. Uploaded to secure storage and used as your favicon and in-app logo.
                </span>
              </div>
              <input
                type="url"
                value={partnerForm.logo_url}
                onChange={(e) => setPartnerForm((p) => ({ ...p, logo_url: e.target.value }))}
                placeholder="https://..."
                className="mt-3 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
              {partnerForm.logo_url && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!partnerForm.logo_url || !partner) return;
                    setUploadingLogo(true);
                    setLogoError(null);
                    const supabase = createClient();
                    try {
                      const path = extractStoragePathFromUrl(partnerForm.logo_url);
                      if (path) {
                        await supabase.storage.from("provider-assets").remove([path]);
                      }
                      setPartnerForm((p) => ({ ...p, logo_url: "" }));
                    } catch (err) {
                      const message = err instanceof Error ? err.message : "Failed to delete logo";
                      setLogoError(message);
                    } finally {
                      setUploadingLogo(false);
                    }
                  }}
                  className="mt-3 inline-flex items-center rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  Remove logo
                </button>
              )}
              {uploadingLogo && (
                <p className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                  <Spinner size="sm" /> Uploading logo…
                </p>
              )}
              {logoError && (
                <p className="mt-2 text-xs text-red-600">{logoError}</p>
              )}
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Primary color</span>
                <div className="mt-1 flex items-center gap-3">
                  <input
                    type="color"
                    value={partnerForm.primary_color}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, primary_color: e.target.value }))}
                    className="h-9 w-10 cursor-pointer rounded-md border border-slate-300 bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={partnerForm.primary_color}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, primary_color: e.target.value }))}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                  />
                </div>
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Accent color</span>
                <div className="mt-1 flex items-center gap-3">
                  <input
                    type="color"
                    value={partnerForm.accent_color}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, accent_color: e.target.value }))}
                    className="h-9 w-10 cursor-pointer rounded-md border border-slate-300 bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={partnerForm.accent_color}
                    onChange={(e) => setPartnerForm((p) => ({ ...p, accent_color: e.target.value }))}
                    placeholder="#1d4ed8"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                  />
                </div>
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Consult / book CTA URL</span>
              <input
                type="url"
                value={partnerForm.cta_consult_url}
                onChange={(e) => setPartnerForm((p) => ({ ...p, cta_consult_url: e.target.value }))}
                placeholder="https://..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Retest / order CTA URL</span>
              <input
                type="url"
                value={partnerForm.cta_retest_url}
                onChange={(e) => setPartnerForm((p) => ({ ...p, cta_retest_url: e.target.value }))}
                placeholder="https://..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Enabled modules (comma-separated)</span>
              <input
                type="text"
                value={partnerForm.enabled_modules}
                onChange={(e) => setPartnerForm((p) => ({ ...p, enabled_modules: e.target.value }))}
                placeholder="wlr_metabolic_flexibility, wlr_systemic_inflammation"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 font-medium text-white disabled:opacity-50"
              >
                {saving ? <Spinner size="sm" className="border-white/30 border-t-white" /> : null}
                Save branding
              </button>
              {saveMessage === "ok" && (
                <span className="text-sm text-green-600">Saved.</span>
              )}
              {saveMessage === "error" && (
                <span className="text-sm text-red-600">Failed to save.</span>
              )}
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold text-slate-800">Change password</h2>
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
