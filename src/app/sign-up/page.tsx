"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";
import { AuthShell } from "@/components/AuthShell";
import { publicAppOriginForClient } from "@/lib/auth/publicAppOrigin";
import { capturePosthogEvent } from "@/lib/posthog/capture";
import { PosthogEvents } from "@/lib/posthog/events";

export default function SignUpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setEmailSent(false);
    const supabase = createClient();
    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName || undefined, role: "patient" },
        emailRedirectTo: (() => {
          const o = publicAppOriginForClient();
          return o ? `${o}/auth/confirm?next=/app` : undefined;
        })(),
      },
    });
    setLoading(false);
    if (err) {
      capturePosthogEvent(PosthogEvents.SIGN_UP_FAILED, { reason: err.message });
      setError(err.message);
      return;
    }
    if (data.session) {
      capturePosthogEvent(PosthogEvents.SIGNED_UP, { flow: "immediate_session" });
      router.push("/app");
      router.refresh();
      return;
    }
    capturePosthogEvent(PosthogEvents.SIGNED_UP, { flow: "email_confirmation" });
    setEmailSent(true);
  }

  if (emailSent) {
    return (
      <AuthShell>
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">
          <h1 className="text-xl font-bold text-slate-900">Check your email</h1>
          <p className="mt-3 text-sm text-slate-600">
            We sent a confirmation link to <strong>{email}</strong>. Click the link to activate your account, then sign in.
          </p>
          <p className="mt-4 text-xs text-slate-500">
            Didn’t get it? Check spam or{" "}
            <button type="button" onClick={() => setEmailSent(false)} className="font-medium text-brand hover:underline">
              try again
            </button>
            .
          </p>
          <Link href="/sign-in" className="mt-6 inline-block text-sm font-medium text-brand hover:underline">
            ← Back to sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Create account</h1>
        <p className="mt-1 text-sm text-slate-600">
          iXG BioSignals Companion
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>
          )}
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Full name</span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand py-2.5 font-medium text-white disabled:opacity-50"
          >
            {loading ? (
              <>
                <Spinner size="sm" label="Creating account" className="border-white/30 border-t-white" />
                Creating account…
              </>
            ) : (
              "Sign up"
            )}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link href="/sign-in" className="font-medium text-brand hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
