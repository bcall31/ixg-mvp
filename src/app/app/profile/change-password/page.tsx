import Link from "next/link";
import { ChangePasswordForm } from "./ChangePasswordForm";

export default function ChangePasswordPage() {
  return (
    <div>
      <Link
        href="/app/profile"
        className="text-sm font-medium text-brand hover:underline"
      >
        ← Back to profile
      </Link>
      <h1 className="mt-4 text-xl font-bold text-slate-900">Change password</h1>
      <p className="mt-1 text-sm text-slate-600">
        Set a new password for your account.
      </p>
      <ChangePasswordForm className="mt-6" />
    </div>
  );
}
