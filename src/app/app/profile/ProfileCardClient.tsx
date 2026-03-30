"use client";

import { useState, useEffect, useCallback } from "react";
import { SignOutButton } from "./SignOutButton";
import { ChangePasswordForm } from "./change-password/ChangePasswordForm";

interface ProfileCardClientProps {
  fullName: string | null;
  email: string | undefined;
  partnerName: string;
}

export function ProfileCardClient({
  fullName,
  email,
  partnerName,
}: ProfileCardClientProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const closeModal = useCallback(() => setModalOpen(false), []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, closeModal]);

  return (
    <>
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <dl className="space-y-3">
          <div>
            <dt className="text-sm font-medium text-slate-500">Name</dt>
            <dd className="text-slate-900">{fullName || "—"}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-slate-500">Email</dt>
            <dd className="text-slate-900">{email || "—"}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-slate-500">Provider</dt>
            <dd className="text-slate-900">{partnerName}</dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="mt-6 w-full rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 sm:w-auto"
        >
          Change password
        </button>
        <SignOutButton className="mt-8" />
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
          onClick={closeModal}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="change-password-title" className="text-lg font-semibold text-slate-900">
              Change password
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Set a new password for your account.
            </p>
            <ChangePasswordForm
              className="mt-4 border-0 p-0 shadow-none"
              onSuccess={closeModal}
              onCancel={closeModal}
            />
          </div>
        </div>
      )}
    </>
  );
}
