"use client";

import { useLayoutEffect, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner, SpinnerScreen } from "@/components/Spinner";

/** Prevents duplicate PKCE code exchange (e.g. React Strict Mode double mount) which invalidates the code. */
let pkceExchangeInFlight: string | null = null;

/**
 * Supabase often redirects to `/auth/confirm?code=...` without preserving `?next=` from redirect_to.
 * Invite + password-reset flows must still land on set-password, not default `/app`.
 */
function safeNextFromSearch(
  nextRaw: string | null,
  opts?: { pkceCodePresent?: boolean }
): string {
  const trimmed = typeof nextRaw === "string" ? nextRaw.trim() : "";
  if (trimmed === "/set-password") return "/set-password";
  if (trimmed.startsWith("/app") || trimmed.startsWith("/admin-portal")) {
    return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  }
  if (opts?.pkceCodePresent && !trimmed) {
    return "/set-password";
  }
  return "/app";
}

function AuthConfirmInner() {
  const router = useRouter();
  const [status, setStatus] = useState<"confirming" | "done" | "error">("confirming");
  const [doneMessage, setDoneMessage] = useState("Redirecting…");

  // useLayoutEffect + window.location.search: useSearchParams() can be empty on the first client
  // paint, which incorrectly hit getSession() → redirectToError() while ?code= is in the URL.
  useLayoutEffect(() => {
    const supabase = createClient();

    const redirectAfterSession = (nextParam: string) => {
      setStatus("done");
      setDoneMessage(
        nextParam === "/set-password"
          ? "Redirecting to set your password…"
          : "Redirecting to your dashboard…"
      );
      const href =
        nextParam === "/app" ? "/auth/next" : `/auth/next?next=${encodeURIComponent(nextParam)}`;
      window.location.href = href;
    };

    const redirectToApp = () => {
      redirectAfterSession("/app");
    };

    const redirectToSignInAuthError = () => {
      setStatus("error");
      router.replace("/sign-in?error=auth&next=/set-password");
    };

    /** Second PKCE exchange with the same code fails after the first succeeded — session may still exist. */
    const recoverSessionOrSignInError = (nextDestination: string) => {
      void supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) redirectAfterSession(nextDestination);
        else redirectToSignInAuthError();
      });
    };

    const hashStr = typeof window !== "undefined" ? window.location.hash : "";
    const hashParamsEarly = hashStr ? new URLSearchParams(hashStr.replace(/^#/, "")) : null;

    const qs = new URLSearchParams(window.location.search);
    const code = qs.get("code");
    const nextRaw = qs.get("next");
    let nextParam = safeNextFromSearch(nextRaw, { pkceCodePresent: !!code });
    // Implicit tokens: recovery / invite sessions must land on set-password even if ?next= is missing.
    const hashTypeEarly = hashParamsEarly?.get("type");
    if (hashTypeEarly === "recovery" || hashTypeEarly === "invite") {
      nextParam = "/set-password";
    }

    // 0) PKCE: exchange in the browser so session cookies are set reliably (server callback can race or miss cookies).
    if (code) {
      if (pkceExchangeInFlight === code) {
        return;
      }
      pkceExchangeInFlight = code;
      supabase.auth
        .exchangeCodeForSession(code)
        .then(({ error }) => {
          pkceExchangeInFlight = null;
          if (error) recoverSessionOrSignInError(nextParam);
          else redirectAfterSession(nextParam);
        })
        .catch(() => {
          pkceExchangeInFlight = null;
          recoverSessionOrSignInError(nextParam);
        });
      return;
    }

    // 1) Query params from email link: token_hash & type (invite, email, recovery)
    const token_hash = qs.get("token_hash");
    const type = qs.get("type");
    if (token_hash && type) {
      supabase.auth
        .verifyOtp({ token_hash, type: type as "email" | "recovery" | "invite" })
        .then(({ error }) => {
          if (error) recoverSessionOrSignInError(nextParam);
          else if (type === "recovery" || type === "invite") redirectAfterSession("/set-password");
          else redirectToApp();
        })
        .catch(() => recoverSessionOrSignInError(nextParam));
      return;
    }

    // 2) Hash fragment (#access_token=...) — only available on the client; do not use /auth/callback as redirect_to alone.
    const hash = hashStr;
    if (hash) {
      const params = new URLSearchParams(hash.replace(/^#/, ""));
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      if (access_token && refresh_token) {
        supabase.auth
          .setSession({ access_token, refresh_token })
          .then(() => {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
            redirectAfterSession(nextParam);
          })
          .catch(() => recoverSessionOrSignInError(nextParam));
        return;
      }
    }

    // No token: maybe already confirmed, check session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) redirectAfterSession(nextParam);
      else redirectToSignInAuthError();
    });
    // Intentionally omit useSearchParams: when it hydrates, a second run would call
    // exchangeCodeForSession again with the same code (already consumed) and falsely error.
  }, [router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="text-center">
        {status === "confirming" && (
          <>
            <Spinner size="lg" label="Confirming" className="mx-auto" />
            <p className="mt-4 text-lg font-medium text-slate-800">Confirming your email…</p>
            <p className="mt-2 text-sm text-slate-500">You’ll be redirected in a moment.</p>
          </>
        )}
        {status === "done" && <p className="text-slate-600">{doneMessage}</p>}
        {status === "error" && (
          <p className="text-slate-600">Something went wrong. Taking you to sign in…</p>
        )}
      </div>
    </main>
  );
}

export default function AuthConfirmPage() {
  return (
    <Suspense fallback={
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-slate-600">Loading…</p>
      </main>
    }>
      <AuthConfirmInner />
    </Suspense>
  );
}
