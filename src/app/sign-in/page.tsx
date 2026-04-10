"use client";

import { useState, Suspense, useEffect, useLayoutEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/AuthShell";
import { useSearchParams } from "next/navigation";
import { Spinner, SpinnerScreen } from "@/components/Spinner";
import { capturePosthogEvent } from "@/lib/posthog/capture";
import { PosthogEvents } from "@/lib/posthog/events";

function SignInForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/app";
  const justSignedOut = searchParams.get("signedOut") === "1";
  /** Set by server when /app layout could not load the user — do not auto-redirect to /auth/next (prevents loops). */
  const authError = searchParams.get("error");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password reset / magic links: tokens in hash — redirect before session effect runs (otherwise an
  // existing provider session sends users to /auth/next → dashboard instead of /set-password).
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const h = window.location.hash;
    if (
      !h ||
      (!h.includes("access_token") &&
        !h.includes("type=recovery") &&
        !h.includes("type=invite"))
    )
      return;
    const q = new URLSearchParams(window.location.search);
    q.set("next", "/set-password");
    window.location.replace(`/auth/confirm?${q.toString()}${h}`);
  }, []);

  // Middleware no longer auto-redirects logged-in users from /sign-in (so sign-out can land here).
  // If a session still exists, continue to role-based routing — but not during recovery hash handling.
  useEffect(() => {
    if (justSignedOut) return;
    // Callback/auth failures: stay on sign-in so recovery hash or retry can run (don't jump to dashboard).
    if (authError === "auth") return;
    if (typeof window !== "undefined") {
      const h = window.location.hash;
      if (
        h &&
        (h.includes("access_token") || h.includes("type=recovery") || h.includes("type=invite"))
      )
        return;
    }
    let cancelled = false;
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled || !session) return;
      const path = next.startsWith("/") ? next : `/${next}`;
      const safeNext =
        path.startsWith("/app") || path.startsWith("/admin-portal") || path === "/set-password"
          ? path
          : "/app";
      const authNext = `/auth/next${safeNext !== "/app" ? `?next=${encodeURIComponent(safeNext)}` : ""}`;
      window.location.href = authNext;
    });
    return () => {
      cancelled = true;
    };
  }, [next, justSignedOut, authError]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (err) {
      capturePosthogEvent(PosthogEvents.SIGN_IN_FAILED, { reason: err.message });
      setError(err.message);
      return;
    }
    capturePosthogEvent(PosthogEvents.SIGNED_IN, { method: "password" });
    // Role-based redirect: /auth/next sends providers to dashboard, others to next or /app
    const path = next.startsWith("/") ? next : `/${next}`;
    const safeNext =
      path.startsWith("/app") || path.startsWith("/admin-portal") || path === "/set-password"
        ? path
        : "/app";
    const authNext = `/auth/next${safeNext !== "/app" ? `?next=${encodeURIComponent(safeNext)}` : ""}`;
    window.location.href = authNext;
  }

  return (
    <AuthShell>
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Sign in</h1>
        <p className="mt-1 text-sm text-slate-600">
          iXG BioSignals Companion
        </p>
        {authError === "session" ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-medium">Your session could not be loaded in the app.</p>
            <p className="mt-1 text-amber-900">
              This can happen after a bad deploy or env change. Try{" "}
              <a href="/auth/sign-out" className="font-medium underline">
                signing out completely
              </a>{" "}
              (server), then sign in again.
            </p>
          </div>
        ) : null}
        {authError === "auth" ? (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-950">
            <p className="font-medium">Invite or reset link didn&apos;t finish</p>
            <p className="mt-1 text-rose-900">
              The link may have expired, already been used, or didn&apos;t open in this browser. If another account is
              signed in here,{" "}
              <a href="/auth/sign-out" className="font-medium underline">
                sign out
              </a>{" "}
              first, then open the email link again.
            </p>
            <p className="mt-2">
              <Link href="/forgot-password" className="font-medium text-brand underline">
                Send a new password reset link
              </Link>
            </p>
            {next !== "/set-password" ? (
              <p className="mt-2 text-xs text-rose-800">
                If you were setting a password, try the reset link again — you should land on the set-password page, not
                sign-in.
              </p>
            ) : null}
          </div>
        ) : null}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>
          )}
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
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900"
            />
          </label>
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm text-brand hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-brand py-2.5 font-medium text-white disabled:opacity-50"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          Access is by invitation only. If you&apos;re an individual or provider, use the link shared with you.
        </p>
      </div>
    </AuthShell>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<SpinnerScreen message="Loading…" />}>
      <SignInForm />
    </Suspense>
  );
}
