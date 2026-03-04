"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/Spinner";

export function ChangePasswordClient() {
  const [passwordForm, setPasswordForm] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordMessage, setPasswordMessage] = useState<"ok" | "error" | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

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

  return (
    <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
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
            className="flex items-center gap-2 rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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
  );
}

