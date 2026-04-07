"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Spinner, SpinnerScreen } from "@/components/Spinner";

function AuthConfirmInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"confirming" | "done" | "error">("confirming");

  useEffect(() => {
    const supabase = createClient();

    const redirectToApp = () => {
      setStatus("done");
      window.location.href = "/app";
    };

    const redirectToSetPassword = () => {
      setStatus("done");
      window.location.href = "/set-password";
    };

    const redirectToError = () => {
      setStatus("error");
      router.replace("/sign-in?error=auth");
    };

    // 0) PKCE: if Supabase sent ?code=..., the server must exchange it. Send to callback.
    const code = searchParams.get("code");
    if (code) {
      const nextRaw = searchParams.get("next");
      const next =
        nextRaw === "/set-password" ||
        (typeof nextRaw === "string" && (nextRaw.startsWith("/app") || nextRaw.startsWith("/admin-portal")))
          ? nextRaw
          : "/app";
      window.location.href = `/auth/callback?code=${encodeURIComponent(code)}&next=${encodeURIComponent(next)}`;
      return;
    }

    // 1) Query params from email link: token_hash & type (invite, email, recovery)
    const token_hash = searchParams.get("token_hash");
    const type = searchParams.get("type");
    if (token_hash && type) {
      supabase.auth
        .verifyOtp({ token_hash, type: type as "email" | "recovery" | "invite" })
        .then(({ error }) => {
          if (error) redirectToError();
          else type === "recovery" || type === "invite" ? redirectToSetPassword() : redirectToApp();
        })
        .catch(redirectToError);
      return;
    }

    // 2) Hash fragment (e.g. from redirect with #access_token=...)
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (hash) {
      const params = new URLSearchParams(hash.replace(/^#/, ""));
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      if (access_token && refresh_token) {
        supabase.auth
          .setSession({ access_token, refresh_token })
          .then(() => {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
            redirectToApp();
          })
          .catch(redirectToError);
        return;
      }
    }

    // No token: maybe already confirmed, check session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) redirectToApp();
      else redirectToError();
    });
  }, [router, searchParams]);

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
        {status === "done" && (
          <p className="text-slate-600">Redirecting to your dashboard…</p>
        )}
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
