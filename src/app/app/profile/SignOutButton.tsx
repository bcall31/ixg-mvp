"use client";

import { signOutAndRedirect } from "@/lib/auth/signOutAndRedirect";

export function SignOutButton({ className = "" }: { className?: string }) {
  function handleSignOut() {
    signOutAndRedirect();
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      className={`rounded-lg border border-red-200 bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 ${className}`}
    >
      Sign out
    </button>
  );
}
