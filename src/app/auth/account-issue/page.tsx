"use client";

import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { signOutAndRedirect } from "@/lib/auth/signOutAndRedirect";

/**
 * Shown when a session exists but a profile row could not be loaded or created.
 * Avoids redirecting to /sign-in (which middleware would bounce back to /auth/next).
 */
export default function AccountIssuePage() {
  function handleSignOut() {
    signOutAndRedirect();
  }

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-8 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Account setup incomplete</h1>
        <p className="mt-2 text-sm text-slate-700">
          You are signed in, but the app could not read or create your row in the{" "}
          <code className="rounded bg-amber-100 px-1">profiles</code> table. That usually means a
          database policy error (for example PostgreSQL{" "}
          <code className="rounded bg-amber-100 px-1">42P17</code> infinite recursion on{" "}
          <code className="rounded bg-amber-100 px-1">profiles</code>), not a missing account in the
          Supabase Auth UI.
        </p>
        <p className="mt-3 text-sm text-slate-700">
          <strong className="font-medium text-slate-900">For administrators:</strong> ensure migration{" "}
          <code className="rounded bg-amber-100 px-1">005_provider_portal_rls_and_notifications.sql</code>{" "}
          is applied to your Supabase project (SQL Editor or{" "}
          <code className="rounded bg-amber-100 px-1">supabase db push</code>). It includes the non-recursive{" "}
          <code className="rounded bg-amber-100 px-1">profiles</code> policies. After it runs, sign out and sign in again.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Sign out
          </button>
          <Link
            href="/auth/next"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Try again
          </Link>
        </div>
        <p className="mt-4 text-xs text-slate-600">
          No UI loading? Open{" "}
          <a href="/auth/sign-out" className="font-medium text-brand underline">
            /auth/sign-out
          </a>{" "}
          in your browser (server sign-out, no JavaScript required).
        </p>
      </div>
    </AuthShell>
  );
}
