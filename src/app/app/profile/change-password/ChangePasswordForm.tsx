"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/Spinner";

export function ChangePasswordForm({
  className,
  onSuccess,
  onCancel,
}: {
  className?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const [passwordForm, setPasswordForm] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [message, setMessage] = useState<"ok" | "error" | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      passwordForm.newPassword !== passwordForm.confirmPassword ||
      passwordForm.newPassword.length < 6
    ) {
      setMessage("error");
      return;
    }
    setLoading(true);
    setMessage(null);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: passwordForm.newPassword,
    });
    setLoading(false);
    setMessage(error ? "error" : "ok");
    if (!error) {
      setPasswordForm({ newPassword: "", confirmPassword: "" });
      onSuccess?.();
    }
  }

  return (
    <section
      className={
        "rounded-xl border border-slate-200 bg-white p-6 shadow-sm " + (className ?? "")
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-slate-700">New password</span>
          <input
            type="password"
            value={passwordForm.newPassword}
            onChange={(e) =>
              setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
            }
            minLength={6}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">
            Confirm new password
          </span>
          <input
            type="password"
            value={passwordForm.confirmPassword}
            onChange={(e) =>
              setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
            }
            minLength={6}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-neutral-950 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {loading ? (
              <Spinner size="sm" className="border-white/30 border-t-white" />
            ) : null}
            Update password
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          )}
          {message === "ok" && (
            <span className="text-sm text-green-600">Password updated.</span>
          )}
          {message === "error" && (
            <span className="text-sm text-red-600">
              Failed or passwords don&apos;t match.
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
